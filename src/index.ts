/*
 * la.vie
 * C'est la.vie.
 *
 *   J'ai fait quelque chose de tellement intelligent
 *   Même moi je ne le comprendrai pas
 *
 * En hommage à G., Mishenka, Nietzsche et La Vie.
 */
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import bolt from "@slack/bolt";
import { WebClient } from "@slack/web-api";
import { createAgentRunner } from "./agent.js";
import { APPROVE_ACTION, Approvals, DECLINE_ACTION } from "./approvals.js";
import { Budget } from "./budget.js";
import { loadConfig, loadDotEnv, loadEnv } from "./config.js";
import { Courrier, emptyBook, type CourrierBook } from "./courrier.js";
import { claimed, Debate, type Debater } from "./debate.js";
import { buildPersonaIdentity, enforceOpinionOnly, isCalledByName, PersonaAgent, sharesFounderName } from "./founder.js";
import { DailyCap } from "./humanize.js";
import { Memory, type Note } from "./memory.js";
import { loadPersona } from "./persona.js";
import { loadGuests, SalonDesk } from "./salon.js";
import { YearlyPost } from "./yearly.js";
import { loadFantomes, FantomeDesk, type HandoverItem } from "./fantome.js";
import { buildIdentity } from "./prompt.js";
import type { IncomingMessage, SlackFileRef } from "./router.js";
import { SlackDirectory, Visibility } from "./slack.js";
import { JsonStore } from "./store.js";
import { Teammate } from "./teammate.js";

const { App, LogLevel } = bolt;

/** Read the fields we need from a Slack event, whatever its exact subtype. */
function toIncoming(event: Record<string, unknown>): IncomingMessage | undefined {
  const str = (key: string): string | undefined =>
    typeof event[key] === "string" ? (event[key] as string) : undefined;
  const channel = str("channel");
  const ts = str("ts");
  if (!channel || !ts) return undefined;
  const files = Array.isArray(event.files)
    ? (event.files as Record<string, unknown>[])
        .filter((f) => typeof f.id === "string")
        .map(
          (f): SlackFileRef => ({
            id: f.id as string,
            name: typeof f.name === "string" ? f.name : undefined,
            mimetype: typeof f.mimetype === "string" ? f.mimetype : undefined,
            size: typeof f.size === "number" ? f.size : undefined,
            urlPrivate: typeof f.url_private === "string" ? f.url_private : undefined,
          }),
        )
    : undefined;
  return {
    channel,
    channelType: str("channel_type"),
    user: str("user"),
    text: str("text") ?? "",
    ts,
    threadTs: str("thread_ts"),
    subtype: str("subtype"),
    botId: str("bot_id"),
    files,
  };
}

async function main(): Promise<void> {
  loadDotEnv();
  const env = loadEnv();
  const config = loadConfig(env.configFile);

  const app = new App({
    token: env.slackBotToken,
    appToken: env.slackAppToken,
    socketMode: true,
    logLevel: LogLevel.WARN,
  });

  const identity = await app.client.auth.test();
  if (!identity.user_id || !identity.url) throw new Error("Slack auth.test returned no bot identity.");
  const botUserId = identity.user_id;

  // Optional: a user token, to search the workspace as that person.
  let userSlack: WebClient | undefined;
  let userTokenOwner: string | undefined;
  if (env.slackUserToken) {
    userSlack = new WebClient(env.slackUserToken);
    userTokenOwner = (await userSlack.auth.test()).user_id;
  }

  const dir = new SlackDirectory(app.client, identity.url);
  const approvals = new Approvals(app.client, config.messages);
  // One budget and one model client for every agent of the process.
  const budget = new Budget(
    new JsonStore<Record<string, number>>(path.join(env.dataDir, "budget.json"), () => ({})),
    config.budget.dailyUsd,
    config.budget.addressedOnlyAt,
  );
  // Credentials come from the environment: ANTHROPIC_API_KEY, or an `ant auth login` profile.
  const runAgent = createAgentRunner(new Anthropic());
  const daily = new DailyCap(
    new JsonStore<Record<string, Record<string, number>>>(path.join(env.dataDir, "daily.json"), () => ({})),
  );

  // Optional: the founder persona, a second Slack app in the same process. The two agents
  // run side by side so that their turns in a debate are queued by this code, never by Slack.
  let personaApp: InstanceType<typeof App> | undefined;
  let persona: PersonaAgent | undefined;
  let debate: Debate | undefined;
  let personaBotId: string | undefined;
  let personaNames: string[] = [];
  // The agent may bear the founder's own first name: then only its exact spelling calls it.
  let personaExact = false;
  const hold: { debate?: Debate } = {};
  if (config.persona) {
    if (!env.persona) {
      throw new Error("The config has a `persona` section: set PERSONA_SLACK_BOT_TOKEN and PERSONA_SLACK_APP_TOKEN.");
    }
    const card = loadPersona(path.resolve(config.persona.file));
    personaApp = new App({
      token: env.persona.slackBotToken,
      appToken: env.persona.slackAppToken,
      socketMode: true,
      logLevel: LogLevel.WARN,
    });
    const personaIdentity = await personaApp.client.auth.test();
    if (!personaIdentity.user_id || !personaIdentity.url) throw new Error("Slack auth.test returned no identity for the persona.");
    personaBotId = personaIdentity.user_id;
    if (personaBotId === botUserId) throw new Error("The persona needs its own Slack app: both tokens belong to the same bot.");
    const mainNames = [config.agent.name];
    personaExact = sharesFounderName(config, card);
    persona = new PersonaAgent({
      config,
      card,
      slack: personaApp.client,
      botUserId: personaBotId,
      dir: new SlackDirectory(personaApp.client, personaIdentity.url),
      budget,
      threads: new JsonStore<string[]>(path.join(env.dataDir, "persona-threads.json"), () => []),
      daily,
      runAgent,
      dataDir: env.dataDir,
      logContent: env.logContent,
      siblings: [botUserId],
      calledElsewhere: (msg) => msg.text.includes(`<@${botUserId}>`) || isCalledByName(msg.text, mainNames),
      onReply: (reply) => void hold.debate?.afterReply(reply),
    });
    personaNames = [persona.name, ...config.persona.aliases];

    if (config.debate.enabled) {
      const debaters: Debater[] = [
        { name: config.agent.name, botUserId, identity: buildIdentity(config), slack: app.client },
        {
          name: persona.name,
          botUserId: personaBotId,
          identity: buildPersonaIdentity(config, card),
          slack: personaApp.client,
          // A view, never a decision: the rule holds in a debate too.
          guard: (text) => enforceOpinionOnly(text).text,
        },
      ];
      debate = new Debate({
        config,
        debaters,
        runAgent,
        budget,
        salons: new JsonStore<Record<string, Record<string, number>>>(path.join(env.dataDir, "salons.json"), () => ({})),
        daily,
        dir,
        dataDir: env.dataDir,
        logContent: env.logContent,
      });
      hold.debate = debate;
    }
  }

  // Optional: le courrier, the agent's private letters to the people who asked for them.
  const courrierBook = config.behavior.courrier ? new JsonStore<CourrierBook>(path.join(env.dataDir, "courrier.json"), emptyBook) : undefined;

  const teammate = new Teammate({
    config,
    slack: app.client,
    botToken: env.slackBotToken,
    botUserId,
    userSlack,
    userTokenOwner,
    dir,
    visibility: new Visibility(dir, {
      denyChannels: config.access.denyChannels,
      allowSharedChannels: config.behavior.allowSharedChannels,
    }),
    memory: new Memory(new JsonStore<Note[]>(path.join(env.dataDir, "notes.json"), () => [])),
    courrier: courrierBook,
    budget,
    approvals,
    threads: new JsonStore<string[]>(path.join(env.dataDir, "threads.json"), () => []),
    runAgent,
    dataDir: env.dataDir,
    logContent: env.logContent,
    siblings: personaBotId ? [personaBotId] : [],
    calledElsewhere: personaBotId
      ? (msg) => msg.text.includes(`<@${personaBotId}>`) || isCalledByName(msg.text, personaNames, { exactCase: personaExact })
      : undefined,
    onReply: (reply) => void hold.debate?.afterReply(reply),
  });

  // Optional: les Fantôme IA, the stand-ins of the members who agreed to one. They post through
  // the main app, under their own first name; the config says when each of them may speak.
  const fantomeDesk =
    config.fantomes && config.fantomes.members.length > 0
      ? new FantomeDesk({
          config,
          fantomes: loadFantomes(config, { taken: personaNames }),
          slack: app.client,
          botUserId,
          dir,
          budget,
          daily,
          runAgent,
          handover: new JsonStore<Record<string, HandoverItem[]>>(path.join(env.dataDir, "fantome-handover.json"), () => ({})),
          dataDir: env.dataDir,
          logContent: env.logContent,
          siblings: personaBotId ? [personaBotId] : [],
        })
      : undefined;

  // Optional: le salon, the guests a team invites for one subject ("invite Nietzsche"). They post
  // through the main app, under their own name followed by "IA", and read only the thread.
  const guests = loadGuests(config);
  const salonDesk =
    guests.length > 0
      ? new SalonDesk({
          config,
          guests,
          slack: app.client,
          botUserId,
          dir,
          budget,
          daily,
          runAgent,
          dataDir: env.dataDir,
          logContent: env.logContent,
          siblings: personaBotId ? [personaBotId] : [],
        })
      : undefined;

  const courrier = courrierBook
    ? new Courrier({
        config,
        runAgent,
        budget,
        daily,
        book: courrierBook,
        dm: async (user, text) => {
          const opened = await app.client.conversations.open({ users: user });
          if (opened.channel?.id) await app.client.chat.postMessage({ channel: opened.channel.id, text, unfurl_links: false, unfurl_media: false });
        },
        post: async (channel, text) => {
          await app.client.chat.postMessage({ channel, text, unfurl_links: false, unfurl_media: false });
        },
        userName: async (user) => (await dir.user(user)).name,
      })
    : undefined;

  // A request for a debate ("débattez-en") is taken by the debate; an invitation is taken by the
  // guest; a message for a fantôme is taken by the fantôme; everything else goes to the agent.
  // Messages written by bots, the other agent included, start nothing in any of them.
  const dispatch = async (
    event: unknown,
    agent: { handle: (msg: IncomingMessage) => Promise<unknown> },
    desk?: FantomeDesk,
    salon?: SalonDesk,
  ): Promise<void> => {
    const msg = toIncoming(event as Record<string, unknown>);
    if (!msg) return;
    if (debate && claimed(await debate.onMessage(msg))) return;
    if (salon && (await salon.handle(msg)).claimed) return;
    if (desk && (await desk.handle(msg)).claimed) return;
    // "stop", from someone who receives the agent's letters, is obeyed by the code before any model reads it.
    if (courrier && agent === teammate && (await courrier.handle(msg)).claimed) return;
    await agent.handle(msg);
  };

  // A mention in a channel arrives twice (app_mention and message): the pipeline dedupes.
  // The fantômes and the guests listen on the main app only, so that a message reaches them once.
  app.event("app_mention", ({ event }) => dispatch(event, teammate, fantomeDesk, salonDesk));
  app.event("message", ({ event }) => dispatch(event, teammate, fantomeDesk, salonDesk));

  if (personaApp && persona && personaBotId) {
    const self = persona;
    const selfId = personaBotId;
    personaApp.event("app_mention", ({ event }) => dispatch(event, self));
    personaApp.event("message", ({ event }) => dispatch(event, self));
    personaApp.event("member_joined_channel", async ({ event, client }) => {
      if (event.user !== selfId) return;
      if (config.behavior.mode !== "on" || !config.behavior.introduceOnJoin) return;
      if (config.access.denyChannels.includes(event.channel)) return;
      await client.chat.postMessage({ channel: event.channel, text: self.introduction() });
    });
    personaApp.event("app_home_opened", async ({ event, client }) => {
      if (event.tab !== "home") return;
      await client.views.publish({
        user_id: event.user,
        view: {
          type: "home",
          blocks: [
            { type: "header", text: { type: "plain_text", text: self.name } },
            { type: "section", text: { type: "mrkdwn", text: self.introduction() } },
            { type: "context", elements: [{ type: "mrkdwn", text: config.messages.disclosure.replace("{name}", self.name) }] },
          ],
        },
      });
    });
  }

  // Introduce itself once when it is added to a channel.
  app.event("member_joined_channel", async ({ event, client }) => {
    if (event.user !== botUserId) return;
    if (config.behavior.mode !== "on" || !config.behavior.introduceOnJoin) return;
    if (config.access.denyChannels.includes(event.channel)) return;
    await client.chat.postMessage({ channel: event.channel, text: teammate.introduction() });
  });

  // The Home tab shows the agent's card, and says plainly what it is.
  app.event("app_home_opened", async ({ event, client }) => {
    if (event.tab !== "home") return;
    const disclosure = config.messages.disclosure.replace("{name}", config.agent.name);
    await client.views.publish({
      user_id: event.user,
      view: {
        type: "home",
        blocks: [
          { type: "header", text: { type: "plain_text", text: config.agent.name } },
          { type: "section", text: { type: "mrkdwn", text: teammate.introduction() } },
          { type: "context", elements: [{ type: "mrkdwn", text: disclosure }] },
        ],
      },
    });
  });

  // Approval buttons.
  for (const actionId of [APPROVE_ACTION, DECLINE_ACTION]) {
    app.action(actionId, async ({ ack, body, action, client }) => {
      await ack();
      if (body.type !== "block_actions" || action.type !== "button") return;
      const decision = actionId === APPROVE_ACTION ? "approve" : "decline";
      const { notice } = await approvals.resolve(action.value ?? "", decision, body.user.id);
      if (notice && body.channel?.id) {
        await client.chat.postEphemeral({
          channel: body.channel.id,
          user: body.user.id,
          text: notice,
          thread_ts: body.message?.thread_ts,
        });
      }
    });
  }

  await app.start();
  await personaApp?.start();

  if (config.behavior.yearly) {
    const yearly = new YearlyPost({
      config,
      runAgent,
      budget,
      done: new JsonStore<Record<string, string>>(path.join(env.dataDir, "yearly.json"), () => ({})),
      post: async ({ channel, text }) => {
        await app.client.chat.postMessage({ channel, text, unfurl_links: false, unfurl_media: false });
      },
    });
    const tick = (): void => void yearly.tick().catch((error: unknown) => console.error(error instanceof Error ? error.message : error));
    tick();
    setInterval(tick, 60 * 60_000).unref();
  }
  if (courrier) {
    const tick = (): void => void courrier.tick().catch((error: unknown) => console.error(error instanceof Error ? error.message : error));
    tick();
    setInterval(tick, 60 * 60_000).unref();
  }
  console.log(
    JSON.stringify({
      at: new Date().toISOString(),
      event: "started",
      agent: config.agent.name,
      ...(persona ? { persona: persona.name } : {}),
      debate: Boolean(debate),
      mode: config.behavior.mode,
      model: config.model.id,
      search: Boolean(userSlack),
    }),
  );

  const stop = async (): Promise<void> => {
    await app.stop();
    await personaApp?.stop();
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
}

main().catch((error: unknown) => {
  if (error instanceof Anthropic.AuthenticationError) {
    console.error("Anthropic credentials were rejected. Set ANTHROPIC_API_KEY, or run `ant auth login`.");
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exit(1);
});
