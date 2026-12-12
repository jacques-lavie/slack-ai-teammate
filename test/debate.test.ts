import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { AgentInput, AgentResult, AgentRunner } from "../src/agent.js";
import { Budget, emptyUsage } from "../src/budget.js";
import type { Config } from "../src/config.js";
import {
  buildDebateSystem,
  claimed,
  Debate,
  DEBATE_DEFAULTS,
  dropCourtesy,
  matchesTrigger,
  parseReplique,
  stripMentions,
  type DebateOutcome,
  type Debater,
  type PostedReply,
  type Replique,
} from "../src/debate.js";
import { buildPersonaIdentity, enforceOpinionOnly, routePersona } from "../src/founder.js";
import { cutAtSentence, DailyCap } from "../src/humanize.js";
import { loadPersona } from "../src/persona.js";
import { buildIdentity } from "../src/prompt.js";
import { DEMO_DEBATE, DEMO_DEBATE_FR, playDemo, rehearsalDebate, scriptedRunner } from "../src/rehearsal.js";
import { route, type IncomingMessage } from "../src/router.js";
import { SlackDirectory } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { fakeSlack, fakeToken, makeConfig, type FakeSlackOptions } from "./helpers.js";

const card = loadPersona(path.join(import.meta.dirname, "..", "examples", "persona.example.json"));

const MAIN = "UBOTMAIN001";
const PERS = "UBOTPERS001";
const PERSON = "UHUMAN00001";
const PUBLIC = "CPUBLIC0001";
const PRIVATE = "GPRIVATE001";
const SHARED = "CSHARED0001";
const THREAD = "1700000000.000001";

// What a model would write: markers first, then the reply.
const objection = (text: string, confidence = 90) => `[[confidence:${confidence}]] [[reason:objection]] ${text}`;
const concession = (text: string, fin?: string) => `[[confidence:90]] [[reason:concession]] ${text}${fin ? ` [[mot_de_la_fin: ${fin}]]` : ""}`;
const fact = (text: string, fin?: string) => `[[confidence:85]] [[reason:fact]] ${text}${fin ? ` [[mot_de_la_fin: ${fin}]]` : ""}`;

const THESIS = "Worth doing: free delivery on every order, and we watch conversion for a month.";
const A1 = objection("Every order means the bench packs late every evening. Offer it above a threshold.");
const S1 = concession("Conceded, the bench was not in my sums. A threshold keeps most of the gain.", "the threshold. It changes the afternoon rota of the bench.");
const S2 = fact("The cut-off only holds if the bench sets it.", "who sets the cut-off. The bench hears it from that person first.");

interface SetupOptions {
  config?: Config;
  debate?: Record<string, unknown>;
  mode?: "on" | "listen" | "off";
  replies?: readonly string[];
  runner?: AgentRunner;
  spent?: number;
  thread?: unknown[];
  slack?: FakeSlackOptions;
}

function setup(options: SetupOptions = {}) {
  const config =
    options.config ??
    makeConfig({
      agent: { name: "LucIA" },
      company: { name: "Acme" },
      behavior: { mode: options.mode ?? "on" },
      persona: { founder: "Florian" },
      debate: { enabled: true, ...options.debate },
    } as Parameters<typeof makeConfig>[0]);
  const conversations = {
    [PRIVATE]: { id: PRIVATE, name: "board", is_group: true, is_private: true },
    [SHARED]: { id: SHARED, name: "partners", is_channel: true, is_ext_shared: true },
  };
  const slackOptions: FakeSlackOptions = {
    conversations,
    replies: options.thread ? { [`${PUBLIC}:${THREAD}`]: options.thread } : {},
    ...options.slack,
  };
  const main = fakeSlack(slackOptions);
  const persona = fakeSlack(slackOptions);
  const debaters: Debater[] = [
    { name: "LucIA", botUserId: MAIN, identity: buildIdentity(config), slack: main.client },
    {
      name: "FlorIAn",
      botUserId: PERS,
      identity: buildPersonaIdentity(config, card),
      slack: persona.client,
      guard: (text) => enforceOpinionOnly(text).text,
    },
  ];
  const scripted = scriptedRunner(options.replies ?? []);
  const asked: AgentInput[] = [];
  const runAgent: AgentRunner = async (input) => {
    asked.push(input);
    return (options.runner ?? scripted)(input);
  };
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  if (options.spent) budget.record(options.spent);
  const salons = new MemoryStore<Record<string, Record<string, number>>>(() => ({}));
  const daily = new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({})));
  const dataDir = mkdtempSync(path.join(tmpdir(), "debate-"));
  const debate = new Debate({
    config,
    debaters,
    runAgent,
    budget,
    salons,
    daily,
    dir: new SlackDirectory(main.client, "https://example.slack.com/"),
    dataDir,
    log: () => undefined,
  });
  const posts = (who: typeof main) => who.calls.filter((c) => c.method === "chat.postMessage");
  const posted = () => ({ LucIA: posts(main).map((c) => c.args.text as string), FlorIAn: posts(persona).map((c) => c.args.text as string) });
  return { debate, config, debaters, asked, main, persona, posts, posted, salons, daily, dataDir, budget };
}

const msg = (overrides: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: PUBLIC,
  channelType: "channel",
  user: PERSON,
  text: "Débattez-en.",
  ts: "1700000000.000300",
  ...overrides,
});

/** A thread where a person had an idea and LucIA answered it: her answer is the thèse. */
const threadWithThesis = [
  { ts: THREAD, user: PERSON, text: "Idea: free delivery on every order." },
  { ts: "1700000000.000200", user: MAIN, bot_id: "B1", text: THESIS },
  { ts: "1700000000.000300", user: PERSON, text: "Débattez-en." },
];

const reply = (overrides: Partial<PostedReply> = {}): PostedReply => ({
  channel: PUBLIC,
  threadTs: THREAD,
  botUserId: MAIN,
  text: `${THESIS} `.repeat(5).trim(),
  addressed: true,
  conversation: { id: PUBLIC, name: "ops", type: "public_channel", isExtShared: false },
  ...overrides,
});

const debated = (outcome: DebateOutcome | undefined): { repliques: Replique[]; ending: string; detail?: string } => {
  assert.ok(outcome && outcome.action !== "ignored", `expected a debate, got ${JSON.stringify(outcome)}`);
  return outcome;
};
const turnOf = (input: AgentInput): string => (input.content.at(-1) as { text: string }).text;

// ---------------------------------------------------------------- the sentence cut

test("a reply is cut at the end of a sentence, never inside one", () => {
  const text = "First point, stated plainly. Second point, a little longer than the first one. Third point.";
  assert.equal(cutAtSentence(text, 200), text, "short enough: untouched");
  assert.equal(cutAtSentence(text, 60), "First point, stated plainly.");
  assert.equal(cutAtSentence(text, 80), "First point, stated plainly. Second point, a little longer than the first one.");
  assert.equal(cutAtSentence(text, 28), "First point, stated plainly.", "a sentence that ends exactly at the limit is kept whole");
  for (let max = 20; max <= text.length; max += 1) assert.ok(cutAtSentence(text, max).length <= max, `over the limit at ${max}`);
});

test("the cut knows what ends a sentence, and what does not", () => {
  assert.equal(cutAtSentence("Is that so? Yes! It is… And more after that, at some length.", 26), "Is that so? Yes! It is…");
  assert.equal(cutAtSentence('He said "no." Then he left the room for good.', 20), 'He said "no."');
  assert.equal(cutAtSentence("C'est trop tôt. On en reparle après la saison.", 20), "C'est trop tôt.");
  // A decimal point is not a full stop: the figure is never cut in two.
  assert.equal(cutAtSentence("It adds 1.90 per parcel. That is the whole cost of it.", 30), "It adds 1.90 per parcel.");
  assert.equal(cutAtSentence("It adds 1.90 per parcel, which is the whole cost of the option.", 12), "It adds…");
  // No sentence end in reach: a word boundary, and a sign that something was left out.
  assert.equal(cutAtSentence("one two three four five six seven", 14), "one two three…");
});

// ---------------------------------------------------------------- reading a reply

test("the markers of a reply are read, then removed from what is posted", () => {
  const parsed = parseReplique("[[confidence:88]] [[reason:objection]] The bench pays for it. [[mot_de_la_fin: the threshold.\nNothing else.]]");
  assert.deepEqual(parsed, { silent: false, confidence: 88, reason: "objection", motDeLaFin: "the threshold. Nothing else.", text: "The bench pays for it." });
  assert.equal(parseReplique("[[silent]]").silent, true);
  assert.equal(parseReplique("[[reason:courtesy]] Well done.").reason, undefined, "only three reasons exist");
  assert.equal(parseReplique("[[Reason: Fact]] [[Mot de la fin: who decides.]] x").reason, "fact");
  assert.equal(parseReplique("[[Mot de la fin: who decides.]] x").motDeLaFin, "who decides.");
});

test("no courtesy between agents: the opening compliment is dropped, the point is kept", () => {
  assert.equal(dropCourtesy("Good point. The bench pays for it."), "The bench pays for it.");
  assert.equal(dropCourtesy("Good point on the baskets, but the bench pays for it."), "The bench pays for it.");
  assert.equal(dropCourtesy("Thanks! Fair point. That said, no."), "That said, no.");
  assert.equal(dropCourtesy("Bien vu pour les paniers. Mais l'atelier trinque."), "L'atelier trinque.");
  assert.equal(dropCourtesy("Merci, tu as raison : je retire."), "Je retire.");
  assert.equal(dropCourtesy("Good points are rare in this plan."), "Good points are rare in this plan.", "not a courtesy");
  assert.equal(dropCourtesy("The bench pays for it."), "The bench pays for it.");
});

test("no agent pings another, or a whole channel", () => {
  const debaters = [
    { name: "LucIA", botUserId: MAIN },
    { name: "FlorIAn", botUserId: PERS },
  ];
  assert.equal(stripMentions(`<@${MAIN}> the bench pays for it.`, debaters), "the bench pays for it.");
  assert.equal(stripMentions("@LucIA, the bench pays for it. @LucIA", debaters), "the bench pays for it.");
  assert.equal(stripMentions(`As <@${MAIN}> wrote, it converts. <!channel>`, debaters), "As LucIA wrote, it converts.");
  assert.equal(stripMentions("What @FlorIAn calls a rota is a promise.", debaters), "What FlorIAn calls a rota is a promise.");
  assert.equal(stripMentions(`<@${PERSON}> should decide.`, debaters), `<@${PERSON}> should decide.`, "a person may still be named");
});

// ---------------------------------------------------------------- asking for a debate

test('"débattez-en" asks for a debate; talking about debating does not', () => {
  const triggers = DEBATE_DEFAULTS.triggers;
  const names = ["LucIA", "FlorIAn"];
  for (const text of [
    "Débattez-en.",
    "debattez en",
    "DÉBATTEZ-EN !",
    "LucIA, FlorIAn : débattez-en",
    "Je ne suis pas sûre du tout. Débattez-en",
    "Debate this, please.",
    "Not convinced yet, debate it",
    `<@${MAIN}> <@${PERS}> can you two debate this before we choose?`,
    "LucIA, could you debate it with FlorIAn?",
  ]) {
    assert.ok(matchesTrigger(text, triggers, names), text);
  }
  for (const text of [
    "We should debate this tomorrow with the whole team.",
    "I think they will debate it for hours again.",
    "Vous débattez encore de ça ?",
    "Nothing to do with it.",
    "",
  ]) {
    assert.ok(!matchesTrigger(text, triggers, names), text);
  }
});

// ---------------------------------------------------------------- order, caps, endings

test("after an answer, the other agent objects, the first concedes, and each posts as itself", async () => {
  const { debate, posts, main, persona, posted, asked } = setup({ thread: threadWithThesis, replies: [A1, S1, S2] });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));

  assert.deepEqual(
    outcome.repliques.map((r) => [r.speaker, r.phase, r.turn, r.of]),
    [
      ["FlorIAn", "antithese", 1, 2],
      ["LucIA", "synthese", 2, 2],
      ["FlorIAn", "synthese", 2, 2],
    ],
  );
  assert.equal(outcome.ending, "droit_de_reponse");
  assert.equal(asked.length, 3);
  assert.equal(posts(main).length, 1);
  assert.equal(posts(persona).length, 2);
  for (const call of [...posts(main), ...posts(persona)]) {
    assert.equal(call.args.channel, PUBLIC);
    assert.equal(call.args.thread_ts, THREAD, "in the salon, nowhere else");
  }
  assert.equal(posted().FlorIAn[0], "Every order means the bench packs late every evening. Offer it above a threshold.");
  assert.equal(
    posted().LucIA[0],
    "Conceded, the bench was not in my sums. A threshold keeps most of the gain.\nTo decide: the threshold. It changes the afternoon rota of the bench.",
  );
});

test("on a fresh idea, the first agent gives the thèse, and the debate is four replies at most", async () => {
  const thesis = "My position: do it, above a basket threshold.";
  const { debate, asked, posted } = setup({ replies: [thesis, A1, S1, S2, objection("One more.")] });
  const outcome = debated(await debate.onMessage(msg({ text: "Free delivery on every order? Débattez-en." })));
  assert.deepEqual(
    outcome.repliques.map((r) => `${r.speaker}:${r.phase}`),
    ["LucIA:these", "FlorIAn:antithese", "LucIA:synthese", "FlorIAn:synthese"],
  );
  assert.equal(asked.length, 4, "the fifth reply is never asked for");
  assert.equal(posted().LucIA[0], thesis, "a thèse needs no marker: it is the opening position");
  assert.match(turnOf(asked[0]!), /<movement>la thèse/);
  assert.match(turnOf(asked[1]!), /<movement>l'antithèse/);
  assert.match(turnOf(asked[2]!), /<your_reply>2 of 2\. It is your last: end with the mot de la fin<\/your_reply>/);
});

test("each agent reads the salon with its own lines marked, and with no tool at hand", async () => {
  const { debate, asked } = setup({ thread: threadWithThesis, replies: [A1, S1, S2] });
  await debate.onMessage(msg({ threadTs: THREAD }));
  const florian = turnOf(asked[0]!);
  assert.match(florian, /<opened_by>a person asked the agents to debate<\/opened_by>/);
  assert.match(florian, /Person UHUMAN00001: Idea: free delivery on every order\.\nLucIA: Worth doing/);
  const lucia = turnOf(asked[1]!);
  assert.match(lucia, /\nYou: Worth doing/);
  assert.match(lucia, /\nFlorIAn: Every order means the bench packs late/);
  for (const input of asked) {
    assert.deepEqual(input.toolbox.tools, []);
    assert.deepEqual(input.toolbox.mcpServers, []);
  }
  assert.match(asked[0]!.system, /^You are FlorIAn/);
  assert.match(asked[1]!.system, /^You are LucIA/);
});

test("la trêve: the first agent with nothing to add ends the debate", async () => {
  const silent = setup({ thread: threadWithThesis, replies: ["[[silent]]", S1, S2] });
  const outcome = debated(await silent.debate.onMessage(msg({ threadTs: THREAD })));
  assert.deepEqual(outcome.repliques, []);
  assert.equal(outcome.ending, "treve");
  assert.equal(outcome.detail, "FlorIAn chose silence");
  assert.equal(silent.asked.length, 1, "nobody else is asked");
  assert.equal(silent.posts(silent.main).length + silent.posts(silent.persona).length, 0);

  const later = setup({ thread: threadWithThesis, replies: [A1, "[[silent]]", S2] });
  const second = debated(await later.debate.onMessage(msg({ threadTs: THREAD })));
  assert.deepEqual(second.repliques.map((r) => r.speaker), ["FlorIAn"]);
  assert.equal(second.ending, "treve");
  assert.equal(later.asked.length, 2);
});

test("silence is the default: no reason, low confidence or a refusal all count as silence", async () => {
  const cases: [string, string, string?][] = [
    ["[[confidence:95]] I agree with all of this.", "FlorIAn gave no reason to speak"],
    ["[[reason:objection]] The bench pays for it.", "FlorIAn confidence missing below threshold"],
    [objection("The bench pays for it.", 60), "FlorIAn confidence 60 below threshold"],
    [objection("I cannot help with that.", 99), "FlorIAn declined", "refusal"],
    [objection("Good point."), "FlorIAn had nothing left once the courtesies were removed"],
  ];
  for (const [text, detail, stopReason] of cases) {
    const runner: AgentRunner = async (): Promise<AgentResult> => ({ text, usage: emptyUsage(), stopReason: stopReason ?? "end_turn", iterations: 1 });
    const { debate, posts, main, persona, asked } = setup({ thread: threadWithThesis, runner });
    const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));
    assert.equal(outcome.ending, "treve", text);
    assert.equal(outcome.detail, detail);
    assert.equal(asked.length, 1);
    assert.equal(posts(main).length + posts(persona).length, 0);
  }
});

test("the confidence threshold is a setting", async () => {
  const { debate } = setup({ thread: threadWithThesis, replies: [objection("The bench pays for it.", 60), "[[silent]]"], debate: { minConfidence: 50 } });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));
  assert.deepEqual(outcome.repliques.map((r) => r.confidence), [60]);
});

test("no reply is longer than the limit, and a long one is cut at a sentence", async () => {
  const long = Array.from({ length: 30 }, (_, i) => `Point ${i} about the packing bench and its evenings.`).join(" ");
  const fin = "the threshold and the cut-off hour. It changes the afternoon rota of the bench.";
  const { debate, posted } = setup({ thread: threadWithThesis, replies: [objection(long), concession(long, fin), fact(long, fin)] });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));
  assert.equal(outcome.repliques.length, 3);
  for (const r of outcome.repliques) {
    assert.ok(r.text.length <= 420, `${r.speaker}: ${r.text.length} characters`);
    assert.ok(r.cut);
  }
  assert.match(posted().FlorIAn[0]!, /evenings\.$/);
  // The last word is never what gets cut: the body gives way.
  assert.ok(posted().LucIA[0]!.endsWith(`\nTo decide: ${fin}`));
  assert.match(posted().LucIA[0]!.split("\n")[0]!, /evenings\.$/);
});

test("the length limit is a setting, and the last word never takes more than half of it", async () => {
  const long = Array.from({ length: 30 }, (_, i) => `Point ${i} about the packing bench.`).join(" ");
  const fin = Array.from({ length: 12 }, () => "Who decides, and when.").join(" ");
  const { debate } = setup({ thread: threadWithThesis, replies: [objection(long), concession(long, fin), "[[silent]]"], debate: { maxReplyChars: 200 } });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));
  for (const r of outcome.repliques) assert.ok(r.text.length <= 200, `${r.text.length}`);
  const last = outcome.repliques[1]!;
  assert.ok(last.motDeLaFin!.length <= 100);
  assert.match(last.motDeLaFin!, /^To decide: Who decides, and when\./);
  assert.ok(last.text.split("\n")[0]!.length > 0, "the body is still there");
});

test("le mot de la fin: an agent's last reply always ends on what the people have to decide", async () => {
  const { debate, config } = setup({
    thread: threadWithThesis,
    replies: [A1, concession("Conceded. A threshold keeps most of the gain."), fact("The bench sets the cut-off.", "To decide: who sets the cut-off.")],
  });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));
  const [first, second, third] = outcome.repliques;
  assert.equal(first!.motDeLaFin, undefined, "not on a reply that is not the last");
  // The model forgot it: the code writes a fixed line rather than let the debate end on nothing.
  assert.equal(second!.motDeLaFin, `To decide: ${config.messages.motDeLaFinFallback}`);
  assert.match(second!.motDeLaFin!, /what it changes for the people who will carry it out/);
  assert.ok(second!.text.endsWith(`\n${second!.motDeLaFin}`));
  // The model wrote the label itself: it is not written twice.
  assert.equal(third!.motDeLaFin, "To decide: who sets the cut-off.");
  assert.equal(third!.text.split("\n").length, 2, "one line, the last one");
});

test("le droit de réponse is a setting: with one reply each, the debate is two replies", async () => {
  const { debate, asked } = setup({ replies: ["Do it above a threshold. [[mot_de_la_fin: the threshold.]]", S2, S1], debate: { droitDeReponse: 1 } });
  const outcome = debated(await debate.onMessage(msg()));
  assert.deepEqual(
    outcome.repliques.map((r) => [r.speaker, r.phase, r.turn, r.of, Boolean(r.motDeLaFin)]),
    [
      ["LucIA", "these", 1, 1, true],
      ["FlorIAn", "synthese", 1, 1, true],
    ],
  );
  assert.equal(asked.length, 2);
});

test("le droit de réponse is counted per thread and survives a second request", async () => {
  const { debate, asked, salons } = setup({ thread: threadWithThesis, replies: [A1, S1, S2, objection("Again."), objection("And again.")] });
  await debate.onMessage(msg({ threadTs: THREAD }));
  assert.deepEqual(salons.read(), { [`${PUBLIC}:${THREAD}`]: { [MAIN]: 2, [PERS]: 2 } });

  const again = await debate.onMessage(msg({ threadTs: THREAD, ts: "1700000000.000900" }));
  assert.deepEqual(again, { action: "ignored", reason: "droit de réponse used up in this thread" });
  assert.equal(asked.length, 3);
  assert.ok(!claimed(again), "the message then goes to the agents as an ordinary one");
});

test("a debate that ended in a truce can be resumed, with what is left of each right of reply", async () => {
  const { debate, salons } = setup({ thread: threadWithThesis, replies: [A1, "[[silent]]", S1, S2, objection("Too many.")] });
  await debate.onMessage(msg({ threadTs: THREAD }));
  assert.deepEqual(salons.read()[`${PUBLIC}:${THREAD}`], { [MAIN]: 1, [PERS]: 1 });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD, ts: "1700000000.000900" })));
  assert.deepEqual(outcome.repliques.map((r) => `${r.speaker}:${r.turn}`), ["FlorIAn:2", "LucIA:2"]);
  assert.deepEqual(salons.read()[`${PUBLIC}:${THREAD}`], { [MAIN]: 2, [PERS]: 2 });
});

test("a daily cap on debates", async () => {
  const { debate, daily } = setup({ replies: ["A position.", "[[silent]]", "Another position."], debate: { maxPerDay: 1 } });
  assert.equal(debated(await debate.onMessage(msg({ ts: "1700000000.000400" }))).repliques.length, 1);
  assert.equal(daily.count("debates"), 1);
  const second = await debate.onMessage(msg({ ts: "1700000000.000500" }));
  assert.deepEqual(second, { action: "ignored", reason: "daily cap on debates" });
  assert.ok(!claimed(second));
});

test("past the daily budget there is no debate; near it, only a person can ask for one", async () => {
  const broke = setup({ replies: ["A position."], spent: 50 });
  assert.deepEqual(await broke.debate.onMessage(msg()), { action: "ignored", reason: "budget" });
  assert.equal(broke.asked.length, 0);

  const near = setup({ replies: ["A position.", "[[silent]]"], spent: 9, debate: { auto: { enabled: true } } });
  assert.deepEqual(await near.debate.afterReply(reply()), { action: "ignored", reason: "budget" });
  assert.equal(debated(await near.debate.onMessage(msg())).repliques.length, 1);
});

// ---------------------------------------------------------------- no loop

test("a loop is impossible: the code asks a fixed number of times, whatever the models answer", async () => {
  for (const droitDeReponse of [1, 2, 3, 4]) {
    let calls = 0;
    const eager: AgentRunner = async (): Promise<AgentResult> => {
      calls += 1;
      return { text: fact(`Reply ${calls}, and I could go on for ever.`, "nothing, really."), usage: emptyUsage(), stopReason: "end_turn", iterations: 1 };
    };
    const { debate } = setup({ runner: eager, debate: { droitDeReponse } });
    const outcome = debated(await debate.onMessage(msg()));
    assert.equal(calls, 2 * droitDeReponse);
    assert.equal(outcome.repliques.length, 2 * droitDeReponse);
    assert.equal(outcome.ending, "droit_de_reponse");
    for (const speaker of ["LucIA", "FlorIAn"]) {
      assert.equal(outcome.repliques.filter((r) => r.speaker === speaker).length, droitDeReponse);
    }
    // Strict alternation: nobody speaks twice in a row.
    outcome.repliques.forEach((r, i) => assert.equal(r.speaker, i % 2 === 0 ? "LucIA" : "FlorIAn"));
  }
});

test("what an agent posts never starts a turn: bot events stay ignored everywhere", async () => {
  const { debate, asked, posted, config } = setup({ thread: threadWithThesis, replies: [A1, S1, S2] });
  await debate.onMessage(msg({ threadTs: THREAD }));
  const before = asked.length;

  // Slack sends each posted reply back to both apps as a message event. Even one that
  // carries the trigger words and both names starts nothing.
  const echoes = [...posted().LucIA, ...posted().FlorIAn, "LucIA, FlorIAn : débattez-en"].flatMap((text, i) => [
    msg({ user: MAIN, botId: "B1", text, ts: `1700000001.00${i}100`, threadTs: THREAD }),
    msg({ user: PERS, botId: "B2", text, ts: `1700000001.00${i}200`, threadTs: THREAD }),
    msg({ user: PERS, text, ts: `1700000001.00${i}300`, threadTs: THREAD }),
    msg({ user: undefined, subtype: "bot_message", text, ts: `1700000001.00${i}400`, threadTs: THREAD }),
  ]);
  for (const echo of echoes) {
    assert.equal(debate.isTrigger(echo), false);
    assert.equal(await debate.onMessage(echo), undefined);
    // And neither agent's own pipeline takes it.
    const mainRoute = route(echo, { botUserId: MAIN, denyChannels: [], ambientChannels: ["*"], followThreads: true, hasSpokenIn: () => true, ignoreUsers: [PERS] });
    const personaRoute = routePersona(echo, {
      botUserId: PERS,
      names: ["FlorIAn"],
      exactName: true,
      denyChannels: [],
      followThreads: true,
      hasSpokenIn: () => true,
      spontaneousChannels: ["*"],
      ignoreUsers: [MAIN],
    });
    assert.equal(mainRoute.kind, "ignore");
    assert.equal(personaRoute.kind, "ignore");
  }
  assert.equal(asked.length, before);
  assert.equal(config.debate.droitDeReponse, 2);
});

test("one debate at a time in a thread, and one debate per request", async () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  const slow: AgentRunner = async (): Promise<AgentResult> => {
    calls += 1;
    await gate;
    return { text: "[[silent]]", usage: emptyUsage(), stopReason: "end_turn", iterations: 1 };
  };
  const { debate } = setup({ runner: slow });
  const first = debate.onMessage(msg({ threadTs: THREAD, ts: "1700000000.000400" }));
  // The same message, delivered to the second app.
  const duplicate = await debate.onMessage(msg({ threadTs: THREAD, ts: "1700000000.000400" }));
  // Another request in the same thread while the first debate runs.
  const second = await debate.onMessage(msg({ threadTs: THREAD, ts: "1700000000.000500" }));
  assert.deepEqual(duplicate, { action: "ignored", reason: "duplicate" });
  assert.ok(claimed(duplicate), "a duplicate is not handed to the agents either");
  assert.deepEqual(second, { action: "ignored", reason: "a debate is already running in this thread" });
  release();
  await first;
  assert.equal(calls, 1);
});

// ---------------------------------------------------------------- where, and in which mode

test("a debate needs a channel, and stays out of channels shared with another organisation", async () => {
  const { debate, asked } = setup({ replies: ["A position.", "[[silent]]"] });
  assert.deepEqual(await debate.onMessage(msg({ channel: "DPERSON0001", channelType: "im" })), { action: "ignored", reason: "a debate needs a channel" });
  assert.deepEqual(await debate.onMessage(msg({ channelType: "mpim", ts: "1700000000.000600" })), { action: "ignored", reason: "a debate needs a channel" });
  assert.deepEqual(await debate.onMessage(msg({ channel: SHARED, ts: "1700000000.000700" })), {
    action: "ignored",
    reason: "channel shared with another organisation",
  });
  assert.equal(asked.length, 0);
  // Asked for by a person, a debate may take place in a private channel.
  assert.equal(debated(await debate.onMessage(msg({ channel: PRIVATE, channelType: "group", ts: "1700000000.000800" }))).repliques.length, 1);
});

test("debates are off unless switched on, and nothing happens when the agents are off", async () => {
  const disabled = setup({ replies: ["A position."], debate: { enabled: false } });
  assert.equal(await disabled.debate.onMessage(msg()), undefined);
  const off = setup({ replies: ["A position."], mode: "off" });
  assert.equal(await off.debate.onMessage(msg()), undefined);
  assert.equal(disabled.asked.length + off.asked.length, 0);
  assert.ok(!claimed(undefined));
});

test("in listen mode the debate is drafted: nothing is posted, nothing is counted against the thread", async () => {
  const { debate, posts, main, persona, salons, dataDir } = setup({ thread: threadWithThesis, replies: [A1, S1, S2], mode: "listen" });
  const outcome = await debate.onMessage(msg({ threadTs: THREAD }));
  assert.equal(outcome?.action, "drafted");
  assert.equal(debated(outcome).repliques.length, 3);
  assert.equal(posts(main).length + posts(persona).length, 0);
  assert.deepEqual(salons.read(), {});
  const draft = readFileSync(path.join(dataDir, "drafts.jsonl"), "utf8");
  assert.match(draft, /"phase":"antithese"/);
  assert.match(draft, /To decide: the threshold/);
});

test("a dry run renders what each agent would say, and touches nothing", async () => {
  const runner = scriptedRunner([A1, S1, S2]);
  const config = makeConfig({ agent: { name: "LucIA" }, persona: { founder: "Florian" }, debate: { enabled: true } });
  const { debate, debaters } = rehearsalDebate(config, card, runner);
  assert.ok(debaters.every((d) => d.slack === undefined), "no Slack client at all");
  const outcome = await debate.rehearse([
    { author: "Léa", text: "Idea: free delivery on every order." },
    { speaker: debaters[0]!.botUserId, author: "LucIA", text: THESIS },
  ]);
  assert.equal(outcome.action, "dry_run");
  assert.deepEqual(debated(outcome).repliques.map((r) => `${r.speaker}:${r.phase}`), ["FlorIAn:antithese", "LucIA:synthese", "FlorIAn:synthese"]);
});

// ---------------------------------------------------------------- on their own

test("on their own: after a substantial answer, the other agent gets one turn", async () => {
  const { debate, asked, posted, salons } = setup({ replies: [A1, "[[silent]]"], debate: { auto: { enabled: true } } });
  const outcome = debated(await debate.afterReply(reply()));
  assert.deepEqual(outcome.repliques.map((r) => `${r.speaker}:${r.phase}:${r.turn}`), ["FlorIAn:antithese:1"]);
  assert.equal(outcome.ending, "treve");
  assert.match(turnOf(asked[0]!), /<opened_by>an agent answered someone at length<\/opened_by>/);
  assert.match(turnOf(asked[0]!), /LucIA: Worth doing/);
  assert.equal(posted().FlorIAn.length, 1);
  // The answer that opened the debate was the thèse: it counts as its author's first reply.
  assert.match(turnOf(asked[1]!), /<your_reply>2 of 2/);
  assert.deepEqual(salons.read()[`${PUBLIC}:${THREAD}`], { [MAIN]: 1, [PERS]: 1 });
});

test("on their own: once per thread, whether the other agent spoke or kept silent", async () => {
  const spoke = setup({ replies: [A1, "[[silent]]", A1], debate: { auto: { enabled: true } } });
  await spoke.debate.afterReply(reply());
  assert.deepEqual(await spoke.debate.afterReply(reply({ botUserId: PERS })), { action: "ignored", reason: "this thread was already debated" });

  const silent = setup({ replies: ["[[silent]]", A1], debate: { auto: { enabled: true } } });
  assert.equal(debated(await silent.debate.afterReply(reply())).ending, "treve");
  assert.deepEqual(await silent.debate.afterReply(reply()), { action: "ignored", reason: "this thread was already debated" });
  assert.equal(silent.asked.length, 1);
});

test("on their own: only where it is wanted, and only where everybody can read", async () => {
  const cases: [Partial<PostedReply>, Record<string, unknown>, string][] = [
    [{}, { auto: { enabled: false } }, "unprompted debates are off"],
    [{ text: "Friday." }, {}, "reply too short to debate"],
    [{ addressed: false }, {}, "nobody had asked for that reply"],
    [{ threadTs: undefined }, {}, "not in a thread"],
    [{ botUserId: PERSON }, {}, "not one of the debating agents"],
    [{ conversation: { id: PRIVATE, type: "private_channel", isExtShared: false } }, {}, "not a public channel"],
    [{ conversation: { id: "DPERSON0001", type: "dm", isExtShared: false } }, {}, "not a public channel"],
    [{ conversation: { id: SHARED, type: "public_channel", isExtShared: true } }, {}, "channel shared with another organisation"],
  ];
  for (const [overrides, settings, reason] of cases) {
    const { debate, asked } = setup({ replies: [A1], debate: { auto: { enabled: true }, ...settings } });
    assert.deepEqual(await debate.afterReply(reply(overrides)), { action: "ignored", reason });
    assert.equal(asked.length, 0);
  }
  const listen = setup({ replies: [A1], mode: "listen", debate: { auto: { enabled: true } } });
  assert.deepEqual(await listen.debate.afterReply(reply()), { action: "ignored", reason: "the agents are not live" });
  const capped = setup({ replies: [A1], debate: { auto: { enabled: true }, maxPerDay: 0 } });
  assert.deepEqual(await capped.debate.afterReply(reply()), { action: "ignored", reason: "daily cap on debates" });
});

test("what counts as a substantial answer is a setting", async () => {
  const { debate } = setup({ replies: ["[[silent]]"], debate: { auto: { enabled: true, minChars: 5 } } });
  assert.equal(debated(await debate.afterReply(reply({ text: "Friday." }))).ending, "treve");
});

// ---------------------------------------------------------------- what is posted

test("what is posted carries no ping, no courtesy and no secret", async () => {
  const token = fakeToken(["xo", "xb-"].join(""));
  const { debate, posted, asked } = setup({
    thread: [...threadWithThesis.slice(0, 2), { ts: "1700000000.000250", user: PERSON, text: `The key is ${token}, by the way.` }, threadWithThesis[2]],
    replies: [objection(`<@${MAIN}> Good point. The key ${token} sits in the thread, and the bench pays for it. @LucIA`), "[[silent]]"],
  });
  await debate.onMessage(msg({ threadTs: THREAD }));
  assert.ok(!turnOf(asked[0]!).includes(token), "masked before the model reads the thread");
  const text = posted().FlorIAn[0]!;
  assert.equal(text, "The key [redacted] sits in the thread, and the bench pays for it.");
});

test("the persona gives a view in a debate too: a verdict is removed, and a verdict alone is a silence", async () => {
  const partial = setup({ thread: threadWithThesis, replies: [objection("The bench pays for it. It's approved with a threshold."), "[[silent]]"] });
  await partial.debate.onMessage(msg({ threadTs: THREAD }));
  assert.equal(partial.posted().FlorIAn[0], "The bench pays for it.");

  const only = setup({ thread: threadWithThesis, replies: [objection("C'est validé, on fait comme ça."), S1] });
  const outcome = debated(await only.debate.onMessage(msg({ threadTs: THREAD })));
  assert.equal(outcome.ending, "treve");
  assert.equal(only.posted().FlorIAn.length, 0);
});

test("a failure stops the debate cleanly, and the thread is free again", async () => {
  let calls = 0;
  const failing: AgentRunner = async (): Promise<AgentResult> => {
    calls += 1;
    if (calls === 1) throw new Error("model unavailable");
    return { text: "[[silent]]", usage: emptyUsage(), stopReason: "end_turn", iterations: 1 };
  };
  const { debate } = setup({ thread: threadWithThesis, runner: failing });
  const outcome = debated(await debate.onMessage(msg({ threadTs: THREAD })));
  assert.equal(outcome.ending, "error");
  assert.equal(outcome.detail, "model unavailable");
  assert.equal(debated(await debate.onMessage(msg({ threadTs: THREAD, ts: "1700000000.000900" }))).ending, "treve");
});

// ---------------------------------------------------------------- the prompt

test("the rules of the salon are in each agent's prompt, with its own identity", () => {
  const { config, debaters } = setup();
  const settings = { droitDeReponse: 2, maxReplyChars: 420, minConfidence: 75, motDeLaFinMaxChars: 200 };
  const [lucia, florian] = debaters as [Debater, Debater];
  const prompt = buildDebateSystem(config, florian, [lucia], settings);
  for (const rule of [
    /^You are FlorIAn/,
    /You are not Florian/,
    /in a Slack thread \(le salon\) with LucIA, another AI agent, in front of the team/,
    /They decide; the agents do not/,
    /la thèse: a first position/,
    /l'antithèse: the objection/,
    /la synthèse: an agent's last reply/,
    /Silence is the default/,
    /Agreeing is not a reason to speak/,
    /\[\[reason:objection\]\], \[\[reason:fact\]\] or\s+\[\[reason:concession\]\]/,
    /No courtesy between agents/,
    /No summary of what the other said/,
    /Do not mention or address the other agent/,
    /at most 420 characters/,
    /you have 2 replies in this thread, and no more/,
    /\[\[mot_de_la_fin: \.\.\.\]\]/,
    /what the decision changes\s+for those who will carry it out/,
    /Name the choice; do not make it/,
    /never invent a figure/,
  ]) {
    assert.match(prompt, rule);
  }
  assert.match(buildDebateSystem(config, lucia, [florian], { ...settings, droitDeReponse: 1 }), /you have 1 reply in this thread/);
});

// ---------------------------------------------------------------- the demo

test("the demo replays a whole debate without Slack, key or network", async () => {
  for (const script of [DEMO_DEBATE, DEMO_DEBATE_FR]) {
    const run = await playDemo(card, script);
    const outcome = debated(run.outcome);
    assert.equal(run.outcome.action, "dry_run");
    assert.deepEqual(outcome.repliques.map((r) => `${r.speaker}:${r.phase}`), ["FlorIAn:antithese", "LucIA:synthese", "FlorIAn:synthese"]);
    assert.equal(outcome.ending, "droit_de_reponse");
    assert.equal(run.unused, 1, "one scripted reply is never asked for");
    for (const r of outcome.repliques) {
      assert.ok(r.text.length <= 420);
      assert.ok(!r.text.includes("@"));
      assert.ok(!/\[\[/.test(r.text), "no marker left in what is shown");
    }
    assert.ok(!/^(Good point|Bien vu)/.test(outcome.repliques[0]!.text), "the courtesy was dropped");
    assert.ok(outcome.repliques[1]!.cut, "the long concession was cut");
    assert.match(run.text, /le droit de réponse \(the right of reply\) is used up/);
  }
  const french = await playDemo(card, DEMO_DEBATE_FR);
  assert.match(french.text, /\nÀ trancher : le seuil de panier et l'heure limite\./);
});
