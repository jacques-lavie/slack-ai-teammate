import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { Budget, emptyUsage } from "../src/budget.js";
import type { Config } from "../src/config.js";
import type { PostedReply } from "../src/debate.js";
import {
  buildPersonaSystemPrompt,
  enforceOpinionOnly,
  isCalledByName,
  looksLikeIdea,
  PersonaAgent,
  routePersona,
  sharesFounderName,
  type PersonaRouteContext,
} from "../src/founder.js";
import { DailyCap } from "../src/humanize.js";
import { loadPersona } from "../src/persona.js";
import type { IncomingMessage } from "../src/router.js";
import { SlackDirectory } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { fakeSlack, fakeToken, makeConfig, type FakeSlackOptions } from "./helpers.js";

const card = loadPersona(path.join(import.meta.dirname, "..", "examples", "persona.example.json"));

const BOT = "UBOTPERS001";
const OTHER_AGENT = "UBOTMAIN001";
const PERSON = "UHUMAN00001";
const PUBLIC = "CPUBLIC0001";
const PRIVATE = "GPRIVATE001";
const SHARED = "CSHARED0001";
const IDEA = "What if we offered free delivery on every order above a basket threshold?";

// ---------------------------------------------------------------- called by its name

test("the agent hears its first name when someone calls it", () => {
  const names = ["FlorIAn"];
  for (const text of [
    "FlorIAn, what do you think?",
    "@FlorIAn any view on this?",
    "Hey FlorIAn, a second opinion?",
    "What do you think, FlorIAn?",
    "Your view FlorIAn?",
    "FlorIAn what do you make of this",
    "Dis FlorIAn, tu en penses quoi ?",
    "Bonjour FlorIAn ! Un avis sur le devis ?",
    "LucIA and FlorIAn, where do you two disagree?",
    "Une question pour FlorIAn : on garde les deux offres ?",
    "Tu en dis quoi, FlorIAn",
  ]) {
    assert.ok(isCalledByName(text, names), text);
  }
});

test("talking about the agent is not calling it", () => {
  const names = ["FlorIAn"];
  for (const text of [
    "I asked FlorIAn yesterday and it was useful.",
    "FlorIAn's answer was the better one.",
    "FlorIAn is right about the packing bench.",
    "FlorIAn a dit que le seuil suffisait.",
    "Did you see the answer of FlorIAn?",
    "Tu as vu la réponse de FlorIAn ?",
    "Comme FlorIAne le disait hier.",
    "Nothing to do with it at all.",
  ]) {
    assert.ok(!isCalledByName(text, names), text);
  }
});

test("when the agent bears the founder's first name, only the exact spelling calls it", () => {
  const exact = { exactCase: true };
  assert.ok(isCalledByName("FlorIAn, ton avis ?", ["FlorIAn"], exact));
  assert.ok(!isCalledByName("Florian, ton avis ?", ["FlorIAn"], exact), "that is the person");
  assert.ok(!isCalledByName("florian tu es là ?", ["FlorIAn"], exact));
  // Without a namesake, any spelling will do.
  assert.ok(isCalledByName("celia, tu en penses quoi ?", ["CélIA"]));
  assert.ok(isCalledByName("Célia ?", ["CélIA"]));
});

test("the config says whether the agent shares the founder's name", () => {
  assert.ok(sharesFounderName(makeConfig({ persona: { founder: "Florian" } }), card));
  assert.ok(!sharesFounderName(makeConfig({ persona: { founder: "Marc" } }), card));
  assert.ok(!sharesFounderName(makeConfig({ persona: {} }), card));
  assert.ok(!sharesFounderName(makeConfig({ persona: { founder: "Florian", name: "CélIA" } }), card));
});

// ---------------------------------------------------------------- looks like an idea

test("a proposal or a decision to make looks like an idea", () => {
  for (const text of [
    IDEA,
    "I propose we move the weekly review to Monday morning for everyone.",
    "We should stop the newsletter and put that time into the product pages.",
    "Idea: one single offer on the home page instead of the three we have.",
    "We need to decide between the two suppliers before the end of the month.",
    "Et si on ouvrait le dimanche pour le brunch, au moins pendant l'été ?",
    "Je propose qu'on arrête la livraison le samedi, vu le peu de commandes.",
    "Il faut trancher entre les deux devis avant la fin de la semaine.",
    "Pourquoi ne pas regrouper les deux réunions du lundi en une seule ?",
    "Why don’t we give every new customer a call after the first order?",
  ]) {
    assert.ok(looksLikeIdea(text).match, text);
  }
  assert.deepEqual(looksLikeIdea(IDEA).cues, ["proposal"]);
  assert.deepEqual(looksLikeIdea("We need to decide between the two suppliers before the end of the month.").cues, ["decision"]);
});

test("small talk, incidents, code and messages for someone else do not", () => {
  for (const text of [
    "ok thanks",
    "What if we tried?",
    "Lunch is at noon, see you all at the usual place downstairs.",
    "The site is down, what if we restart the server right now to see?",
    "Urgent: we should call the customer back before noon, she is waiting.",
    "C'est en panne depuis ce matin, on pourrait relancer le serveur tout de suite ?",
    "<@UHUMAN00002> what if we offered free delivery on every order above a threshold?",
    "what if we ran ```rm -rf build && npm run build``` before every single deploy",
    "The report is ready and the figures are in the shared folder since this morning.",
  ]) {
    assert.ok(!looksLikeIdea(text).match, text);
  }
});

// ---------------------------------------------------------------- a view, never a decision

test("a verdict is taken out of what the agent wrote, in both languages", () => {
  assert.equal(enforceOpinionOnly("I would keep the threshold. It's approved.").text, "I would keep the threshold.");
  assert.equal(enforceOpinionOnly("C'est validé, on fait comme ça.").text, "");
  assert.equal(enforceOpinionOnly("On fait comme ça. Le seuil reste à fixer.").text, "Le seuil reste à fixer.");
  assert.equal(enforceOpinionOnly("Je valide.\nReste le seuil.").text, "Reste le seuil.");
  assert.equal(enforceOpinionOnly("*C’est validé.* Reste le seuil.").text, "Reste le seuil.");
  for (const verdict of [
    "It is decided.",
    "Consider it approved.",
    "We go with this.",
    "Let's go with option B.",
    "You have my green light.",
    "I approve.",
    "Approved.",
    "C'est acté.",
    "C'est tranché.",
    "On part là-dessus.",
    "Feu vert pour lundi.",
    "Je donne mon accord.",
  ]) {
    assert.deepEqual(enforceOpinionOnly(verdict), { text: "", removed: [verdict] }, verdict);
  }
});

test("a view stays as it was written", () => {
  for (const view of [
    "I would pick the threshold; the call is yours.",
    "We could go with this if the bench agrees.",
    "My view: the simpler version holds. To decide: the cut-off hour.",
    "That is for Sam to give the green light.",
    "À mon avis, le seuil suffit. À vous de trancher.",
    "Rien n'est validé tant que l'atelier n'a pas donné son avis.",
  ]) {
    assert.deepEqual(enforceOpinionOnly(view), { text: view, removed: [] }, view);
  }
});

// ---------------------------------------------------------------- routing

const ctx = (overrides: Partial<PersonaRouteContext> = {}): PersonaRouteContext => ({
  botUserId: BOT,
  names: ["FlorIAn"],
  exactName: true,
  denyChannels: [],
  followThreads: true,
  hasSpokenIn: () => false,
  spontaneousChannels: [],
  ignoreUsers: [OTHER_AGENT],
  ...overrides,
});

const msg = (overrides: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: PUBLIC,
  channelType: "channel",
  user: PERSON,
  text: "any news?",
  ts: "1700000000.000100",
  ...overrides,
});

test("three ways in: by name or mention, in a thread it spoke in, or on its own", () => {
  assert.deepEqual(routePersona(msg({ text: `<@${BOT}> a view?` }), ctx()), { kind: "mention" });
  assert.deepEqual(routePersona(msg({ text: "FlorIAn, a view?" }), ctx()), { kind: "name" });
  assert.deepEqual(routePersona(msg({ channelType: "im" }), ctx()), { kind: "dm" });
  assert.deepEqual(routePersona(msg({ threadTs: "1700000000.000001" }), ctx({ hasSpokenIn: () => true })), { kind: "thread_follow" });
  assert.deepEqual(routePersona(msg({ text: IDEA }), ctx({ spontaneousChannels: [PUBLIC] })), { kind: "spontaneous" });
  assert.deepEqual(routePersona(msg({ text: IDEA }), ctx({ spontaneousChannels: ["*"] })), { kind: "spontaneous" });
});

test("everything else is ignored without a model call", () => {
  const ignored = (m: IncomingMessage, c = ctx()): string => {
    const route = routePersona(m, c);
    assert.equal(route.kind, "ignore");
    return route.kind === "ignore" ? route.reason : "";
  };
  assert.equal(ignored(msg()), "not addressed");
  assert.equal(ignored(msg({ text: IDEA })), "not addressed", "on its own only where it was opted in");
  assert.equal(ignored(msg({ text: "any news?" }), ctx({ spontaneousChannels: ["*"] })), "not addressed", "not an idea");
  assert.equal(ignored(msg({ text: IDEA, channelType: "group", channel: PRIVATE }), ctx({ spontaneousChannels: ["*"] })), "not addressed", "never on its own in a private channel");
  assert.equal(ignored(msg({ text: IDEA, channelType: "mpim" }), ctx({ spontaneousChannels: ["*"] })), "not addressed");
  assert.equal(ignored(msg({ text: "Florian, a view?" })), "not addressed", "the person's name is not the agent's");
  assert.equal(ignored(msg({ text: "FlorIAn, a view?", botId: "B1" })), "bot message");
  assert.equal(ignored(msg({ text: "FlorIAn, a view?", subtype: "bot_message", user: undefined })), "bot message");
  assert.equal(ignored(msg({ text: "FlorIAn, a view?", user: OTHER_AGENT })), "another agent");
  assert.equal(ignored(msg({ text: "FlorIAn, a view?", user: BOT })), "own message");
  assert.equal(ignored(msg({ text: "FlorIAn, a view?" }), ctx({ denyChannels: [PUBLIC] })), "denied channel");
  assert.equal(ignored(msg({ text: "FlorIAn, a view?", subtype: "message_changed" })), "subtype message_changed");
});

// ---------------------------------------------------------------- the pipeline

interface SetupOptions {
  config?: Config;
  reply?: string | string[];
  spent?: number;
  slack?: FakeSlackOptions;
  stopReason?: string;
  calledElsewhere?: (msg: IncomingMessage) => boolean;
}

function setup(options: SetupOptions = {}) {
  const config = options.config ?? makeConfig({ persona: { founder: "Florian", spontaneous: { channels: [PUBLIC, PRIVATE, SHARED] } } });
  const { client, calls } = fakeSlack({
    conversations: {
      [PRIVATE]: { id: PRIVATE, name: "board", is_group: true, is_private: true },
      [SHARED]: { id: SHARED, name: "partners", is_channel: true, is_ext_shared: true },
      DPERSON0001: { id: "DPERSON0001", is_im: true, user: PERSON },
    },
    ...options.slack,
  });
  const inputs: AgentInput[] = [];
  const replies: PostedReply[] = [];
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  if (options.spent) budget.record(options.spent);
  const dataDir = mkdtempSync(path.join(tmpdir(), "persona-agent-"));
  const scripted = Array.isArray(options.reply) ? [...options.reply] : undefined;
  const agent = new PersonaAgent({
    config,
    card,
    slack: client,
    botUserId: BOT,
    dir: new SlackDirectory(client, "https://example.slack.com/"),
    budget,
    threads: new MemoryStore<string[]>(() => []),
    daily: new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({}))),
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      const text = scripted ? (scripted.shift() ?? "[[silent]]") : ((options.reply as string | undefined) ?? "I would start with the threshold.");
      return { text, usage: { ...emptyUsage(), input: 1000, output: 100 }, stopReason: options.stopReason ?? "end_turn", iterations: 1 };
    },
    dataDir,
    logContent: false,
    siblings: [OTHER_AGENT],
    calledElsewhere: options.calledElsewhere,
    onReply: (reply) => replies.push(reply),
    log: () => undefined,
  });
  const posts = () => calls.filter((c) => c.method === "chat.postMessage");
  return { agent, calls, inputs, posts, replies, budget, dataDir, config };
}

const turnOf = (input: AgentInput): string => (input.content.at(-1) as { text: string }).text;
const called = (overrides: Partial<IncomingMessage> = {}) => msg({ text: "FlorIAn, what do you think of the new offer?", ...overrides });
const idea = (overrides: Partial<IncomingMessage> = {}) => msg({ text: IDEA, ...overrides });

test("called by its name, it always answers, in the thread", async () => {
  const { agent, posts, inputs, replies } = setup();
  assert.deepEqual(await agent.handle(called()), { action: "replied", text: "I would start with the threshold." });
  assert.equal(posts().length, 1);
  assert.equal(posts()[0]!.args.thread_ts, "1700000000.000100");
  assert.match(turnOf(inputs[0]!), /<how_it_reached_you>name<\/how_it_reached_you>/);
  assert.equal(replies.length, 1);
  assert.equal(replies[0]!.addressed, true);
});

test("a mention and a direct message are answered too", async () => {
  const mention = setup();
  assert.equal((await mention.agent.handle(msg({ text: `<@${BOT}> a view?` }))).action, "replied");
  assert.match(turnOf(mention.inputs[0]!), /@FlorIAn a view\?/);

  const dm = setup();
  assert.equal((await dm.agent.handle(msg({ channel: "DPERSON0001", channelType: "im", text: "a view on this?" }))).action, "replied");
  assert.equal(dm.posts()[0]!.args.thread_ts, undefined);
});

test("it runs with no tool at all, and never looks at an attached file", async () => {
  const { agent, inputs, calls } = setup();
  await agent.handle(called({ files: [{ id: "F1", name: "plan.png", mimetype: "image/png", urlPrivate: "https://files.slack.com/x" }] }));
  const input = inputs[0]!;
  assert.deepEqual(input.toolbox.tools, []);
  assert.deepEqual(input.toolbox.mcpServers, []);
  assert.deepEqual(input.toolbox.names, []);
  assert.deepEqual(input.content.map((block) => block.type), ["text"], "no image block");
  assert.ok(!turnOf(input).includes("plan.png"));
  assert.equal(calls.filter((c) => c.method.startsWith("files.") || c.method.startsWith("search.")).length, 0);
});

test("it reads the thread it is called in, and nothing around it", async () => {
  const thread = [
    { ts: "1700000000.000001", user: PERSON, text: "We should double the delivery fee.", files: [{ id: "F9", name: "secret-plan.pdf" }] },
    { ts: "1700000000.000100", user: PERSON, text: "FlorIAn, what do you think of the new offer?" },
  ];
  const inThread = setup({ slack: { replies: { [`${PUBLIC}:1700000000.000001`]: thread } } });
  await inThread.agent.handle(called({ threadTs: "1700000000.000001" }));
  const turn = turnOf(inThread.inputs[0]!);
  assert.match(turn, /<thread>\n\[[^\]]+\] Person UHUMAN00001: We should double the delivery fee\.\n<\/thread>/);
  assert.ok(!turn.includes("secret-plan.pdf"), "file names are left out");
  assert.equal(inThread.calls.filter((c) => c.method === "conversations.history").length, 0);

  // Outside a thread, in a channel: the message alone. The channel's history is not read.
  const alone = setup();
  await alone.agent.handle(called());
  assert.ok(!turnOf(alone.inputs[0]!).includes("<thread>"));
  assert.equal(alone.calls.filter((c) => c.method === "conversations.history" || c.method === "conversations.replies").length, 0);
});

test("the founder's own first name does not wake it", async () => {
  const { agent, inputs } = setup();
  assert.deepEqual(await agent.handle(msg({ text: "Florian, what do you think of the new offer?" })), { action: "ignored", reason: "not addressed" });
  assert.equal(inputs.length, 0);
});

test("bots and the other agent never start a turn", async () => {
  const { agent, inputs, calls } = setup();
  assert.equal((await agent.handle(called({ botId: "B1" }))).action, "ignored");
  assert.deepEqual(await agent.handle(called({ user: OTHER_AGENT })), { action: "ignored", reason: "another agent" });
  assert.deepEqual(await agent.handle(idea({ user: OTHER_AGENT })), { action: "ignored", reason: "another agent" });
  assert.equal(inputs.length + calls.length, 0);
});

test("a follow-up in a thread where it spoke needs enough confidence", async () => {
  const { agent, posts } = setup({ reply: ["First view.", "[[confidence:60]] Maybe.", "[[confidence:90]] The cut-off matters more than the threshold.", "No marker."] });
  await agent.handle(called());
  const follow = (ts: string) => msg({ text: "and what about the cut-off hour then", ts, threadTs: "1700000000.000100" });
  assert.deepEqual(await agent.handle(follow("1700000000.000200")), { action: "silent", reason: "confidence 60 below threshold" });
  assert.deepEqual(await agent.handle(follow("1700000000.000300")), { action: "replied", text: "The cut-off matters more than the threshold." });
  assert.deepEqual(await agent.handle(follow("1700000000.000400")), { action: "silent", reason: "confidence missing below threshold" });
  assert.equal(posts().length, 2);
});

test("on its own: silence by default, a threshold, and a reply only when it clears both", async () => {
  const silent = setup({ reply: "[[silent]]" });
  assert.deepEqual(await silent.agent.handle(idea()), { action: "silent", reason: "the agent chose to stay silent" });
  assert.match(turnOf(silent.inputs[0]!), /<how_it_reached_you>spontaneous<\/how_it_reached_you>/);

  const low = setup({ reply: "[[confidence:80]] Nice idea, worth a try." });
  assert.deepEqual(await low.agent.handle(idea()), { action: "silent", reason: "confidence 80 below threshold" });

  const missing = setup({ reply: "Worth a try." });
  assert.equal((await missing.agent.handle(idea())).action, "silent");

  const refusal = setup({ reply: "[[confidence:99]] I cannot help.", stopReason: "refusal" });
  assert.equal((await refusal.agent.handle(idea())).action, "silent");

  for (const s of [silent, low, missing, refusal]) assert.equal(s.posts().length, 0);

  const high = setup({ reply: "[[confidence:90]] Free above a threshold only holds if the bench sets the cut-off." });
  assert.deepEqual(await high.agent.handle(idea()), { action: "replied", text: "Free above a threshold only holds if the bench sets the cut-off." });
  assert.equal(high.replies[0]!.addressed, false);
  // No "working on it" reaction when nobody asked.
  assert.equal(high.calls.filter((c) => c.method.startsWith("reactions")).length, 0);
});

test("on its own: never in a private channel, never in front of another organisation", async () => {
  const reply = "[[confidence:99]] A strong view.";
  // Slack says "group" for a private channel: stopped before anything is read.
  const byType = setup({ reply });
  assert.deepEqual(await byType.agent.handle(idea({ channel: PRIVATE, channelType: "group" })), { action: "ignored", reason: "not addressed" });
  // Even if the event claimed otherwise, the channel's own record decides.
  const byRecord = setup({ reply });
  assert.deepEqual(await byRecord.agent.handle(idea({ channel: PRIVATE })), { action: "ignored", reason: "not a public channel" });
  // A shared channel stays closed to unprompted remarks even when shared channels are allowed.
  const shared = setup({
    reply,
    config: makeConfig({ behavior: { allowSharedChannels: true }, persona: { founder: "Florian", spontaneous: { channels: ["*"] } } }),
  });
  assert.deepEqual(await shared.agent.handle(idea({ channel: SHARED })), { action: "ignored", reason: "channel shared with another organisation" });
  assert.equal((await shared.agent.handle(called({ channel: SHARED, ts: "1700000000.000200" }))).action, "replied", "asked by name there, it answers");
  for (const s of [byType, byRecord]) assert.equal(s.inputs.length + s.posts().length, 0);
});

test("on its own: a few times a day at most, once per thread", async () => {
  const reply = "[[confidence:95]] A view worth posting.";
  const { agent, posts, inputs } = setup({ reply });
  for (let i = 1; i <= 3; i += 1) {
    assert.equal((await agent.handle(idea({ ts: `1700000000.00${i}000` }))).action, "replied");
  }
  assert.deepEqual(await agent.handle(idea({ ts: "1700000000.009000" })), { action: "ignored", reason: "daily cap on unprompted remarks" });
  assert.equal(posts().length, 3);
  assert.equal(inputs.length, 3, "past the cap, the model is not even asked");
  // Asked by name, it still answers.
  assert.equal((await agent.handle(called({ ts: "1700000000.009500" }))).action, "replied");

  const perThread = setup({ reply, config: makeConfig({ persona: { spontaneous: { channels: ["*"], maxPerThread: 1, maxPerDay: 10 }, followThreads: false } }) });
  const inThread = (ts: string) => idea({ ts, threadTs: "1700000000.000001" });
  assert.equal((await perThread.agent.handle(inThread("1700000000.000200"))).action, "replied");
  assert.deepEqual(await perThread.agent.handle(inThread("1700000000.000300")), { action: "ignored", reason: "per-thread cap on unprompted remarks" });
});

test("a message that does not look like an idea costs nothing", async () => {
  const { agent, inputs, calls } = setup();
  assert.deepEqual(await agent.handle(msg({ text: "the report is in the shared folder since this morning, thanks all" })), { action: "ignored", reason: "not addressed" });
  assert.equal(inputs.length + calls.length, 0);
});

test("a verdict never reaches the channel, whatever the model wrote", async () => {
  const partial = setup({ reply: "I would keep the threshold. It's approved." });
  assert.deepEqual(await partial.agent.handle(called()), { action: "replied", text: "I would keep the threshold." });

  const only = setup({ reply: "C'est validé, on fait comme ça." });
  const outcome = await only.agent.handle(called());
  assert.deepEqual(outcome, { action: "replied", text: only.config.messages.opinionOnly });
  assert.match(only.config.messages.opinionOnly, /a view, not a decision/);

  const unasked = setup({ reply: "[[confidence:99]] C'est validé, on fait comme ça." });
  assert.deepEqual(await unasked.agent.handle(idea()), { action: "silent", reason: "only a verdict, and nobody asked" });
  assert.equal(unasked.posts().length, 0);
});

test("it pings nobody and repeats no secret", async () => {
  const token = fakeToken(["xo", "xb-"].join(""));
  const { agent, inputs, posts } = setup({ reply: `<!channel> The key ${token} should not sit in a thread.` });
  await agent.handle(called({ text: `FlorIAn, is it fine to paste ${token} here?` }));
  assert.ok(!turnOf(inputs[0]!).includes(token), "masked before the model sees it");
  const posted = posts()[0]!.args.text as string;
  assert.ok(!posted.includes(token));
  assert.ok(!posted.includes("<!channel>"));
});

test("a long reply is cut to the persona's own limit", async () => {
  const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} of a reply that goes on.`).join(" ");
  const { agent, posts } = setup({ reply: long, config: makeConfig({ persona: { maxReplyChars: 300 } }) });
  await agent.handle(called());
  const posted = posts()[0]!.args.text as string;
  assert.ok(posted.length <= 300);
  assert.match(posted, /\.$/);
});

test("listen mode drafts, off does nothing, and a spent budget is said once", async () => {
  const listen = setup({ config: makeConfig({ behavior: { mode: "listen" }, persona: {} }) });
  assert.deepEqual(await listen.agent.handle(called()), { action: "drafted", text: "I would start with the threshold." });
  assert.equal(listen.posts().length, 0);
  assert.equal(listen.replies.length, 0, "a draft opens no debate");
  assert.match(readFileSync(path.join(listen.dataDir, "drafts.jsonl"), "utf8"), /"agent":"FlorIAn"/);

  const off = setup({ config: makeConfig({ behavior: { mode: "off" }, persona: {} }) });
  assert.equal((await off.agent.handle(called())).action, "ignored");
  assert.equal(off.inputs.length + off.calls.length, 0);

  const broke = setup({ spent: 50 });
  assert.deepEqual(await broke.agent.handle(called()), { action: "budget" });
  assert.deepEqual(await broke.agent.handle(called({ ts: "1700000000.000200", threadTs: "1700000000.000100" })), { action: "budget" });
  assert.deepEqual(await broke.agent.handle(idea({ ts: "1700000000.000300" })), { action: "budget" });
  assert.equal(broke.inputs.length, 0);
  assert.equal(broke.posts().length, 1);
});

test("a message that calls the other agent is left to it", async () => {
  const { agent, inputs } = setup({
    reply: ["First view.", "[[confidence:99]] Me again."],
    calledElsewhere: (m) => m.text.includes(`<@${OTHER_AGENT}>`),
  });
  await agent.handle(called());
  const outcome = await agent.handle(msg({ text: `<@${OTHER_AGENT}> can you check the figure?`, ts: "1700000000.000200", threadTs: "1700000000.000100" }));
  assert.deepEqual(outcome, { action: "ignored", reason: "addressed to another agent" });
  assert.equal(inputs.length, 1);
});

test("the same message delivered twice is handled once", async () => {
  const { agent, inputs } = setup();
  await agent.handle(called());
  assert.deepEqual(await agent.handle(called()), { action: "ignored", reason: "duplicate" });
  assert.equal(inputs.length, 1);
});

// ---------------------------------------------------------------- the prompt

test("the prompt states what the agent is not, and the limits nothing overrides", () => {
  const prompt = buildPersonaSystemPrompt(makeConfig({ company: { name: "Acme" }, persona: { founder: "Florian" } }), card);
  for (const line of [
    /You are FlorIAn, an AI teammate working in the Slack workspace of Acme\./,
    /You are not Florian\. You never speak for them or in their name/,
    /only the founder can answer that/,
    /"FlorIAn" is you, "Florian" is the person/,
    /say plainly that you are an AI/,
    /A view, never a decision/,
    /not "c'est validé"/,
    /not "on fait comme ça"/,
    /No orders\. You hand out no task/,
    /No tools, no data/,
    /No invented figure/,
    /half a line, after the information/,
    /Never about an incident, a person, an unhappy customer or money owed/,
    /Silence is the default/,
    /\[\[confidence:N\]\]/,
  ]) {
    assert.match(prompt, line);
  }
});

test("the prompt carries the card, French fields included, and the measured style", () => {
  const prompt = buildPersonaSystemPrompt(makeConfig({ persona: { founder: "Florian" } }), card);
  for (const label of ["L'esprit (your wit)", "Le franc-parler", "Le savoir-vivre", "Le bon sens", "L'art de vivre"]) {
    assert.ok(prompt.includes(label), label);
  }
  assert.ok(prompt.includes(card.convictions[0]!));
  assert.ok(prompt.includes(card.artDeVivre[1]!));
  assert.ok(prompt.includes(card.esprit.never[0]!));
  assert.match(prompt, /In French, say "tu"\./);
  assert.match(prompt, /A typical message is about 14 words long/);
  assert.match(prompt, /No emoji\./);
  assert.match(prompt, /No exclamation marks\./);
});

test("the prompt never names the founder when the config does not", () => {
  const prompt = buildPersonaSystemPrompt(makeConfig({ persona: {} }), card);
  assert.match(prompt, /You are not the founder\./);
  assert.ok(!prompt.includes("Florian"));
});
