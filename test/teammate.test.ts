import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { Approvals } from "../src/approvals.js";
import { Budget, emptyUsage } from "../src/budget.js";
import type { Config } from "../src/config.js";
import { Memory, type Note } from "../src/memory.js";
import type { IncomingMessage } from "../src/router.js";
import { SlackDirectory, Visibility } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { Teammate } from "../src/teammate.js";
import { fakeSlack, fakeToken, makeConfig, type FakeSlackOptions } from "./helpers.js";

const BOT = "U0BOT000000";

function setup(options: { config?: Config; reply?: string; spent?: number; slack?: FakeSlackOptions; stopReason?: string } = {}) {
  const config = options.config ?? makeConfig();
  const { client, calls } = fakeSlack(options.slack);
  const dir = new SlackDirectory(client, "https://example.slack.com/");
  const inputs: AgentInput[] = [];
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  if (options.spent) budget.record(options.spent);
  const dataDir = mkdtempSync(path.join(tmpdir(), "teammate-"));
  const teammate = new Teammate({
    config,
    slack: client,
    botToken: "test",
    botUserId: BOT,
    dir,
    visibility: new Visibility(dir, { denyChannels: [], allowSharedChannels: false }),
    memory: new Memory(new MemoryStore<Note[]>(() => [])),
    budget,
    approvals: new Approvals(client, config.messages),
    threads: new MemoryStore<string[]>(() => []),
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      return {
        text: options.reply ?? "Launch is on Friday.",
        usage: { ...emptyUsage(), input: 1000, output: 100 },
        stopReason: options.stopReason ?? "end_turn",
        iterations: 1,
      };
    },
    dataDir,
    logContent: false,
    log: () => undefined,
  });
  const posts = () => calls.filter((c) => c.method === "chat.postMessage");
  return { teammate, calls, inputs, posts, budget, dataDir };
}

const msg = (overrides: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: "C0123ABCDEF",
  channelType: "channel",
  user: "U0123ABCDEF",
  text: "any news?",
  ts: "1700000000.000100",
  ...overrides,
});
const mention = (overrides: Partial<IncomingMessage> = {}) => msg({ text: `<@${BOT}> where are we on the launch?`, ...overrides });

test("a message that is not for the agent costs nothing and gets nothing", async () => {
  const { teammate, inputs, calls } = setup();
  assert.deepEqual(await teammate.handle(msg()), { action: "ignored", reason: "not addressed" });
  assert.equal(inputs.length, 0);
  assert.equal(calls.length, 0);
});

test("a mention is answered in a thread, with the working reaction added then removed", async () => {
  const { teammate, calls, posts, inputs } = setup();
  const outcome = await teammate.handle(mention());
  assert.deepEqual(outcome, { action: "replied", text: "Launch is on Friday." });
  assert.equal(posts().length, 1);
  assert.equal(posts()[0]!.args.thread_ts, "1700000000.000100");
  const order = calls.map((c) => c.method).filter((m) => m.startsWith("reactions") || m === "chat.postMessage");
  assert.deepEqual(order, ["reactions.add", "chat.postMessage", "reactions.remove"]);
  // The model sees its own name, not its Slack ID.
  const turn = (inputs[0]!.content.at(-1) as { text: string }).text;
  assert.match(turn, /@LucIA where are we on the launch\?/);
  assert.match(turn, /<how_it_reached_you>mention<\/how_it_reached_you>/);
});

test("in a conversation it was never added to, the agent is told it could not read what came before", async () => {
  const closed = setup({ slack: { notAMember: ["C0123ABCDEF"], conversations: { C0123ABCDEF: { id: "C0123ABCDEF", name: "board", is_private: true, is_group: true } } } });
  await closed.teammate.handle(mention({ threadTs: "1699999999.000100" }));
  const turn = (closed.inputs[0]!.content.at(-1) as { text: string }).text;
  assert.match(turn, /<earlier_messages unread="you are not a member of this conversation/);
  // A private conversation is never joined: only a member can add the agent.
  assert.ok(!closed.calls.some((c) => c.method === "conversations.join"));
  assert.match(closed.inputs[0]!.system, /# Know where you are/);
  assert.match(closed.inputs[0]!.system, /ask to be added to the conversation/);
  assert.match(closed.inputs[0]!.system, /\/invite @LucIA/);

  // Where it can read, nothing is said: an empty thread is just an empty thread.
  const open = setup();
  await open.teammate.handle(mention());
  assert.ok(!(open.inputs[0]!.content.at(-1) as { text: string }).text.includes("unread="));
});

test("the same message delivered twice is handled once", async () => {
  const { teammate, inputs } = setup();
  await teammate.handle(mention());
  assert.deepEqual(await teammate.handle(mention()), { action: "ignored", reason: "duplicate" });
  assert.equal(inputs.length, 1);
});

test("in listen mode the agent thinks, drafts, and posts nothing", async () => {
  const { teammate, posts, calls, dataDir, inputs } = setup({ config: makeConfig({ behavior: { mode: "listen" } }) });
  assert.deepEqual(await teammate.handle(mention()), { action: "drafted", text: "Launch is on Friday." });
  assert.equal(inputs.length, 1);
  assert.equal(posts().length, 0);
  assert.equal(calls.filter((c) => c.method.startsWith("reactions")).length, 0);
  assert.match(readFileSync(path.join(dataDir, "drafts.jsonl"), "utf8"), /Launch is on Friday\./);
});

test("when off, nothing happens at all", async () => {
  const { teammate, inputs, calls } = setup({ config: makeConfig({ behavior: { mode: "off" } }) });
  assert.equal((await teammate.handle(mention())).action, "ignored");
  assert.equal(inputs.length + calls.length, 0);
});

test("past the daily budget, a fixed sentence is posted once and the model is not called", async () => {
  const { teammate, inputs, posts } = setup({ spent: 50 });
  assert.deepEqual(await teammate.handle(mention()), { action: "budget" });
  assert.deepEqual(await teammate.handle(mention({ ts: "1700000000.000200", threadTs: "1700000000.000100" })), { action: "budget" });
  assert.equal(inputs.length, 0);
  assert.equal(posts().length, 1);
  assert.match(posts()[0]!.args.text as string, /spending limit/);
});

test("the cost of each answer is recorded", async () => {
  const { teammate, budget } = setup();
  await teammate.handle(mention());
  // 1000 input tokens at $4/M + 100 output tokens at $20/M
  assert.equal(Number(budget.spentToday().toFixed(4)), 0.006);
});

test("an unprompted reply needs enough confidence", async () => {
  const ambient = makeConfig({ behavior: { ambient: { channels: ["*"] } } });
  const low = setup({ config: ambient, reply: "[[confidence:40]] Maybe Friday?" });
  assert.equal((await low.teammate.handle(msg())).action, "silent");
  assert.equal(low.posts().length, 0);

  const missing = setup({ config: ambient, reply: "Friday." });
  assert.equal((await missing.teammate.handle(msg())).action, "silent");

  const high = setup({ config: ambient, reply: "[[confidence:95]] It moved to Friday, see the plan." });
  assert.deepEqual(await high.teammate.handle(msg()), { action: "replied", text: "It moved to Friday, see the plan." });
  // No "working on it" reaction when nobody asked.
  assert.equal(high.calls.filter((c) => c.method.startsWith("reactions")).length, 0);
});

test("the agent can choose silence, and unprompted replies are capped per hour", async () => {
  const silent = setup({ reply: "[[silent]]" });
  assert.equal((await silent.teammate.handle(mention())).action, "silent");
  assert.equal(silent.posts().length, 0);

  const capped = setup({
    config: makeConfig({ behavior: { ambient: { channels: ["*"], maxPerHour: 1 } } }),
    reply: "[[confidence:99]] Yes.",
  });
  assert.equal((await capped.teammate.handle(msg())).action, "replied");
  assert.deepEqual(await capped.teammate.handle(msg({ ts: "1700000000.000300" })), {
    action: "ignored",
    reason: "hourly cap on unprompted replies",
  });
});

test("it keeps following a thread it answered in", async () => {
  const { teammate } = setup({ reply: "[[confidence:90]] Friday, as said above." });
  await teammate.handle(mention());
  const followUp = await teammate.handle(msg({ ts: "1700000000.000400", threadTs: "1700000000.000100", text: "and the time?" }));
  assert.equal(followUp.action, "replied");
});

test("a reply is cleaned before it leaves: secrets, length, formatting", async () => {
  const secret = fakeToken("xoxb-");
  const { teammate, posts } = setup({
    config: makeConfig({ behavior: { maxReplyChars: 200 } }),
    reply: `**Done.** The token is ${secret}. ${"More detail follows here. ".repeat(20)}`,
  });
  await teammate.handle(mention());
  const text = posts()[0]!.args.text as string;
  assert.ok(text.startsWith("*Done.* The token is [redacted]."));
  assert.ok(!text.includes(secret));
  assert.ok(text.length <= 200);
});

test("channels shared with another organisation are ignored unless allowed", async () => {
  const shared = { conversations: { C0123ABCDEF: { id: "C0123ABCDEF", name: "partner", is_channel: true, is_ext_shared: true } } };
  const closed = setup({ slack: shared });
  assert.equal((await closed.teammate.handle(mention())).action, "ignored");
  assert.equal(closed.inputs.length, 0);
  const open = setup({ slack: shared, config: makeConfig({ behavior: { allowSharedChannels: true } }) });
  assert.equal((await open.teammate.handle(mention())).action, "replied");
});

test("a direct message is answered inline, and a failure is said plainly", async () => {
  const dm = setup({ slack: { conversations: { D0123ABCDEF: { id: "D0123ABCDEF", is_im: true, user: "U0123ABCDEF" } } } });
  await dm.teammate.handle(msg({ channel: "D0123ABCDEF", channelType: "im" }));
  assert.equal(dm.posts()[0]!.args.thread_ts, undefined);

  const empty = setup({ reply: "" });
  const outcome = await empty.teammate.handle(mention());
  assert.equal(outcome.action, "replied");
  assert.match(empty.posts()[0]!.args.text as string, /technical error/);
});

test("the introduction is built from the card", () => {
  const { teammate } = setup({ config: makeConfig({ agent: { examples: ["Summarise this thread."] } }) });
  assert.equal(
    teammate.introduction(),
    "Hi, I'm LucIA, an AI teammate. I answer questions about the project. Ask me where things stand.\nFor example:\n• Summarise this thread.",
  );
});

test("a credential pasted in a message is masked before it reaches the model", async () => {
  const secret = fakeToken("sk-ant-");
  const { teammate, inputs } = setup();
  await teammate.handle(mention({ text: `<@${BOT}> is this key still valid? ${secret}` }));
  const turn = (inputs[0]!.content.at(-1) as { text: string }).text;
  assert.ok(!turn.includes(secret));
  assert.match(turn, /is this key still valid\? \[redacted\]/);
});
