import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import bolt from "@slack/bolt";
import { WebClient } from "@slack/web-api";
import { createAgentRunner } from "./agent.js";
import { APPROVE_ACTION, Approvals, DECLINE_ACTION } from "./approvals.js";
import { Budget } from "./budget.js";
import { loadConfig, loadDotEnv, loadEnv } from "./config.js";
import { Memory, type Note } from "./memory.js";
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
    budget: new Budget(
      new JsonStore<Record<string, number>>(path.join(env.dataDir, "budget.json"), () => ({})),
      config.budget.dailyUsd,
      config.budget.addressedOnlyAt,
    ),
    approvals,
    threads: new JsonStore<string[]>(path.join(env.dataDir, "threads.json"), () => []),
    // Credentials come from the environment: ANTHROPIC_API_KEY, or an `ant auth login` profile.
    runAgent: createAgentRunner(new Anthropic()),
    dataDir: env.dataDir,
    logContent: env.logContent,
  });

  // A mention in a channel arrives twice (app_mention and message): the pipeline dedupes.
  app.event("app_mention", async ({ event }) => {
    const msg = toIncoming(event as unknown as Record<string, unknown>);
    if (msg) await teammate.handle(msg);
  });
  app.event("message", async ({ event }) => {
    const msg = toIncoming(event as unknown as Record<string, unknown>);
    if (msg) await teammate.handle(msg);
  });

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
  console.log(
    JSON.stringify({
      at: new Date().toISOString(),
      event: "started",
      agent: config.agent.name,
      mode: config.behavior.mode,
      model: config.model.id,
      search: Boolean(userSlack),
    }),
  );

  const stop = async (): Promise<void> => {
    await app.stop();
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
