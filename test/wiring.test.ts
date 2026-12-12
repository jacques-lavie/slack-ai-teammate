import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { NO_TOOLS } from "../src/agent.js";
import { Approvals } from "../src/approvals.js";
import { Budget, emptyUsage } from "../src/budget.js";
import { loadConfig, loadEnv, parseConfig } from "../src/config.js";
import { DEBATE_DEFAULTS, type PostedReply } from "../src/debate.js";
import { DailyCap } from "../src/humanize.js";
import { Memory, type Note } from "../src/memory.js";
import { parsePersona } from "../src/persona.js";
import { renderRehearsal } from "../src/rehearsal.js";
import type { IncomingMessage } from "../src/router.js";
import { SlackDirectory, Visibility } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { Teammate } from "../src/teammate.js";
import { fakeSlack, fakeToken, makeConfig } from "./helpers.js";

const root = path.join(import.meta.dirname, "..");
const card = { role: "I answer.", whenToAsk: "Ask me.", character: "calm", voice: "You speak plainly." };
// Built at run time, like every credential-shaped value of the tests.
const bot = (): string => fakeToken(["xo", "xb-"].join(""));
const app = (): string => fakeToken(["xa", "pp-"].join(""));

// ---------------------------------------------------------------- settings

test("the persona and the debates are off unless the config asks for them", () => {
  const config = parseConfig({ agent: card });
  assert.equal(config.persona, undefined);
  assert.equal(config.debate.enabled, false);
  assert.equal(config.debate.auto.enabled, false);
  assert.equal(config.agent.voicePack, undefined);
});

test("every ceiling of a debate is a named constant, and a setting", () => {
  const { debate } = parseConfig({ agent: card });
  assert.equal(debate.droitDeReponse, DEBATE_DEFAULTS.droitDeReponse);
  assert.equal(debate.maxReplyChars, DEBATE_DEFAULTS.maxReplyChars);
  assert.equal(debate.maxPerDay, DEBATE_DEFAULTS.maxPerDay);
  assert.equal(debate.minConfidence, DEBATE_DEFAULTS.minConfidence);
  assert.equal(debate.auto.minChars, DEBATE_DEFAULTS.autoMinChars);
  assert.deepEqual(debate.triggers, [...DEBATE_DEFAULTS.triggers]);
  // The defaults the README states.
  assert.equal(DEBATE_DEFAULTS.droitDeReponse, 2);
  assert.equal(DEBATE_DEFAULTS.maxReplyChars, 420);
  assert.ok(DEBATE_DEFAULTS.triggers.includes("débattez-en"));

  const tuned = parseConfig({ agent: card, debate: { enabled: true, droitDeReponse: 3, maxReplyChars: 300, maxPerDay: 2, minConfidence: 90, triggers: ["au débat"] } });
  assert.deepEqual(
    [tuned.debate.droitDeReponse, tuned.debate.maxReplyChars, tuned.debate.maxPerDay, tuned.debate.minConfidence, tuned.debate.triggers],
    [3, 300, 2, 90, ["au débat"]],
  );
  assert.throws(() => parseConfig({ agent: card, debate: { droitDeReponse: 0 } }), /droitDeReponse/);
  assert.throws(() => parseConfig({ agent: card, debate: { droitDeReponse: 9 } }), /droitDeReponse/);
  assert.throws(() => parseConfig({ agent: card, debate: { rounds: 3 } }), /debate/);
});

test("the persona section has safe defaults: never on its own unless channels are listed", () => {
  const { persona } = parseConfig({ agent: card, persona: {} });
  assert.ok(persona);
  assert.equal(persona.file, "config/persona.json");
  assert.deepEqual(persona.spontaneous, { channels: [], minConfidence: 85, maxPerDay: 3, maxPerThread: 1 });
  assert.equal(persona.maxReplyChars, 600);
  assert.equal(persona.followThreads, true);
  assert.equal(persona.voiceIntensity, "discret");
  assert.throws(() => parseConfig({ agent: card, persona: { tools: ["slack_search"] } }), /persona/, "there is no setting that gives it tools");
  assert.throws(() => parseConfig({ agent: card, persona: { spontaneous: { channels: ["general"] } } }), /channel ID/);
});

test("the commented sections of the example configs are valid once uncommented", () => {
  for (const file of ["config/agent.example.yaml", "config/agent.exemple.fr.yaml"]) {
    const text = readFileSync(path.join(root, file), "utf8");
    // Uncomment the persona, debate and avatar blocks, as a reader would.
    const lines = text.split("\n");
    const out: string[] = [];
    let inBlock = false;
    for (const line of lines) {
      if (/^# (persona|debate|avatar):/.test(line)) inBlock = true;
      else if (inBlock && !/^#( {2,}|$)/.test(line)) inBlock = false;
      out.push(inBlock ? line.replace(/^# ?/, "") : line);
    }
    const dir = mkdtempSync(path.join(tmpdir(), "config-"));
    const target = path.join(dir, "agent.yaml");
    writeFileSync(target, out.join("\n"));
    const config = loadConfig(target);
    assert.equal(config.persona?.founder, "Florian", file);
    assert.equal(config.debate.enabled, true, file);
    assert.equal(config.debate.droitDeReponse, 2, file);
    assert.equal(config.avatar.style, "atelier", file);
    assert.equal(config.agent.name, "LucIA", file);
  }
});

test("the persona is a second Slack app: both of its tokens, or neither", () => {
  const base = { SLACK_BOT_TOKEN: bot(), SLACK_APP_TOKEN: app() };
  assert.equal(loadEnv(base).persona, undefined);
  const both = loadEnv({ ...base, PERSONA_SLACK_BOT_TOKEN: bot(), PERSONA_SLACK_APP_TOKEN: app() });
  assert.ok(both.persona?.slackBotToken && both.persona.slackAppToken);
  assert.throws(() => loadEnv({ ...base, PERSONA_SLACK_BOT_TOKEN: bot() }), /PERSONA_SLACK_APP_TOKEN/);
  assert.throws(() => loadEnv({ ...base, PERSONA_SLACK_BOT_TOKEN: "nope", PERSONA_SLACK_APP_TOKEN: app() }), /PERSONA_SLACK_BOT_TOKEN should start with/);
});

test("the empty toolbox is empty, and cannot be filled by accident", () => {
  assert.deepEqual(NO_TOOLS, { tools: [], mcpServers: [], names: [] });
  assert.throws(() => (NO_TOOLS.names as string[]).push("slack_search"));
  assert.throws(() => (NO_TOOLS.tools as unknown[]).push({}));
});

// ---------------------------------------------------------------- the main agent next to another one

const MAIN = "UBOTMAIN001";
const PERS = "UBOTPERS001";

function teammate(options: { reply?: string; calledElsewhere?: (msg: IncomingMessage) => boolean } = {}) {
  const config = makeConfig();
  const { client, calls } = fakeSlack();
  const dir = new SlackDirectory(client, "https://example.slack.com/");
  const inputs: AgentInput[] = [];
  const replies: PostedReply[] = [];
  const agent = new Teammate({
    config,
    slack: client,
    botToken: "test",
    botUserId: MAIN,
    dir,
    visibility: new Visibility(dir, { denyChannels: [], allowSharedChannels: false }),
    memory: new Memory(new MemoryStore<Note[]>(() => [])),
    budget: new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt),
    approvals: new Approvals(client, config.messages),
    threads: new MemoryStore<string[]>(() => []),
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      return { text: options.reply ?? "Launch is on Friday.", usage: emptyUsage(), stopReason: "end_turn", iterations: 1 };
    },
    dataDir: mkdtempSync(path.join(tmpdir(), "teammate-")),
    logContent: false,
    siblings: [PERS],
    calledElsewhere: options.calledElsewhere,
    onReply: (reply) => replies.push(reply),
    log: () => undefined,
  });
  return { agent, inputs, replies, calls };
}

const msg = (overrides: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: "CPUBLIC0001",
  channelType: "channel",
  user: "UHUMAN00001",
  text: `<@${MAIN}> where are we on the launch?`,
  ts: "1700000000.000100",
  ...overrides,
});

test("the main agent never takes a turn from the other agent's messages", async () => {
  const { agent, inputs, calls } = teammate();
  assert.deepEqual(await agent.handle(msg({ user: PERS })), { action: "ignored", reason: "another agent" });
  assert.deepEqual(await agent.handle(msg({ user: PERS, botId: "B2" })), { action: "ignored", reason: "bot message" });
  assert.equal(inputs.length + calls.length, 0);
});

test("after it posts, the main agent tells the debate what it said and whether it was asked", async () => {
  const { agent, replies } = teammate();
  await agent.handle(msg());
  assert.deepEqual(replies, [
    {
      channel: "CPUBLIC0001",
      threadTs: "1700000000.000100",
      botUserId: MAIN,
      text: "Launch is on Friday.",
      addressed: true,
      conversation: { id: "CPUBLIC0001", name: "general", type: "public_channel", isExtShared: false, dmUser: undefined },
    },
  ]);
  const silent = teammate({ reply: "[[silent]]" });
  await silent.agent.handle(msg());
  assert.equal(silent.replies.length, 0, "a silence opens nothing");
});

test("a follow-up that calls the other agent is left to it", async () => {
  const { agent, inputs } = teammate({ calledElsewhere: (m) => m.text.startsWith("FlorIAn,") });
  await agent.handle(msg());
  const follow = msg({ text: "FlorIAn, what do you think?", ts: "1700000000.000200", threadTs: "1700000000.000100" });
  assert.deepEqual(await agent.handle(follow), { action: "ignored", reason: "addressed to another agent" });
  // A mention of the main agent is still answered, whatever else the message says.
  const both = msg({ text: `FlorIAn, and <@${MAIN}> too: thoughts?`, ts: "1700000000.000300", threadTs: "1700000000.000100" });
  assert.equal((await agent.handle(both)).action, "replied");
  assert.equal(inputs.length, 2);
});

// ---------------------------------------------------------------- rendering, and the examples

test("a rehearsal is rendered as the thread, each reply, and how it ended", () => {
  const lines = [{ author: "Léa", text: "An idea." }];
  const text = renderRehearsal(lines, {
    action: "dry_run",
    ending: "treve",
    detail: "LucIA chose silence",
    repliques: [
      { phase: "antithese", speaker: "FlorIAn", botUserId: "persona", text: "An objection.", turn: 1, of: 2, confidence: 88, reason: "objection", cut: false },
    ],
  });
  assert.equal(
    text,
    [
      "Léa: An idea.",
      "",
      "FlorIAn: An objection.",
      "    [l'antithèse · reply 1 of 2 · reason: objection · confidence 88 · 13 characters]",
      "",
      "-- la trêve (the truce): an agent had nothing to add, the debate stops there (LucIA chose silence) --",
    ].join("\n"),
  );
  assert.match(renderRehearsal(lines, { action: "ignored", reason: "daily cap on debates" }), /\(no debate: daily cap on debates\)$/);
});

test("the examples folder holds a valid card, and debates that respect the limits they show", () => {
  const dir = path.join(root, "examples");
  const files = readdirSync(dir);
  assert.ok(files.includes("persona.example.json"));
  assert.ok(files.includes("README.md"));
  const debates = files.filter((f) => /^\d\d-.*\.md$/.test(f));
  assert.ok(debates.length >= 6, `only ${debates.length} examples`);

  parsePersona(JSON.parse(readFileSync(path.join(dir, "persona.example.json"), "utf8")));

  const daily = new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({})));
  assert.equal(daily.count("debates"), 0);

  for (const file of debates) {
    const text = readFileSync(path.join(dir, file), "utf8");
    assert.match(text, /^## What the debate brought$|^## What it brought$|^## Why the silence$/m, file);
    assert.match(text, /^## What the guardrails prevented$/m, file);
    // Replies marked as part of a debate stay within the default length.
    for (const match of text.matchAll(/^> \*\*(LucIA|FlorIAn)\*\* \[(?:antithèse|synthèse)[^\]]*\] (.+(?:\n> (?!\*\*).+)*)/gm)) {
      const reply = match[2]!.replace(/\n> /g, "\n");
      assert.ok(reply.length <= DEBATE_DEFAULTS.maxReplyChars, `${file}: a reply of ${reply.length} characters by ${match[1]}`);
    }
    // No agent mentions the other, and none decides.
    assert.ok(!/\*\*FlorIAn\*\*[^\n]*@LucIA|\*\*LucIA\*\*[^\n]*@FlorIAn/.test(text), `${file}: an agent pings the other`);
  }
});
