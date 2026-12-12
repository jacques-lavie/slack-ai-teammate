import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { NO_TOOLS } from "../src/agent.js";
import { archetypeConfig, findArchetype } from "../src/archetypes.js";
import { Budget, emptyUsage } from "../src/budget.js";
import { buildCourrierSystemPrompt, Courrier, emptyBook, subscribe, unsubscribe, wallClock, type CourrierBook } from "../src/courrier.js";
import { DailyCap } from "../src/humanize.js";
import type { IncomingMessage } from "../src/router.js";
import { buildSystemPrompt } from "../src/prompt.js";
import { MemoryStore } from "../src/store.js";
import { buildTools, type ToolContext } from "../src/tools.js";
import { fakeToken, makeConfig } from "./helpers.js";

/**
 * Le courrier: an agent's private letters. What these tests hold: nobody receives one without
 * having asked; a letter is written from what the person said and nothing else; "stop" ends it
 * without a model; and the letters are rare.
 */
const LEA = "U0LEA00000";
const SAM = "U0SAM00000";
const BRIEF = "One tool that fits the work this person described to you.";
const TUESDAY_10 = new Date("2027-03-02T09:30:00Z"); // 10:30 in Paris, a Tuesday

interface Options {
  courrier?: Record<string, unknown>;
  mode?: "on" | "listen" | "off";
  reply?: string | ((input: AgentInput) => string);
  now?: Date;
  spent?: number;
}

function makeCourrier(options: Options = {}) {
  const config = makeConfig({
    timezone: "Europe/Paris",
    behavior: { mode: options.mode ?? "on", courrier: { brief: BRIEF, ...options.courrier } },
    budget: { dailyUsd: 10, addressedOnlyAt: 0.5 },
  });
  const book = new MemoryStore<CourrierBook>(emptyBook);
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  if (options.spent) budget.record(options.spent);
  const clock = { now: options.now ?? TUESDAY_10 };
  const inputs: AgentInput[] = [];
  const dms: { user: string; text: string }[] = [];
  const posts: { channel: string; text: string }[] = [];
  const courrier = new Courrier({
    config,
    budget,
    daily: new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({})), () => clock.now),
    book,
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      const text = typeof options.reply === "function" ? options.reply(input) : (options.reply ?? "*A text expander.* You answer the same five questions: type them once.");
      return { text, usage: { ...emptyUsage(), input: 1500, output: 200 }, stopReason: "end_turn", iterations: 1 };
    },
    dm: async (user, text) => void dms.push({ user, text }),
    post: async (channel, text) => void posts.push({ channel, text }),
    userName: async (user) => (user === LEA ? "Léa Martin" : "Sam"),
    now: () => clock.now,
    log: () => undefined,
  });
  return { courrier, config, book, inputs, dms, posts, clock };
}

const dm = (text: string, user = LEA): IncomingMessage => ({ channel: "D0LEA00000", channelType: "im", user, text, ts: "1700000000.000100" });

test("nobody receives a letter without having asked", async () => {
  const { courrier, inputs, dms } = makeCourrier();
  assert.deepEqual(await courrier.tick(), { state: "ran", letters: [] });
  assert.equal(inputs.length, 0);
  assert.equal(dms.length, 0);
});

test("a letter is written from what the person said, and from nothing else, then signed by the code", async () => {
  const { courrier, book, inputs, dms } = makeCourrier();
  subscribe(book, LEA, "I answer guests all day, the same five questions, on a laptop.", new Date("2027-03-01T10:00:00Z"));
  assert.deepEqual((await courrier.tick()).letters, [{ user: LEA, action: "sent" }]);
  assert.deepEqual(dms, [
    {
      user: LEA,
      text:
        "*A text expander.* You answer the same five questions: type them once.\n" +
        '_You receive this because you asked me to write to you. Reply "stop" and I stop._',
    },
  ]);
  const [input] = inputs;
  assert.deepEqual(input?.toolbox, NO_TOOLS, "no tool: the agent reads nobody's messages to write a letter");
  const turn = JSON.stringify(input?.content);
  assert.match(turn, /<person name=\\"Léa Martin\\"\/>/);
  assert.match(turn, /I answer guests all day, the same five questions, on a laptop\./);
  assert.match(String(input?.system), /You know of them only what they told you themselves/);
  assert.match(String(input?.system), /never mention anyone else/);
  assert.match(String(input?.system), new RegExp(BRIEF));
  assert.deepEqual(book.read().subscribers[LEA]?.said, ["A text expander. You answer the same five questions: type them once."]);
  assert.equal(book.read().subscribers[LEA]?.sent, 1);
});

test("letters are rare: one per person every so many days, a few a day, and the next says something else", async () => {
  const { courrier, book, inputs, dms, clock } = makeCourrier({ courrier: { everyDays: 14, maxPerDay: 2 } });
  for (const user of [LEA, SAM, "U0THIRD000"]) subscribe(book, user, "I plan the week on paper.", new Date("2027-03-01T10:00:00Z"));
  assert.equal((await courrier.tick()).letters.length, 2, "two a day, whoever is waiting");
  assert.equal((await courrier.tick()).letters.length, 0, "an hour later, nothing more today");
  clock.now = new Date("2027-03-03T09:30:00Z");
  assert.deepEqual((await courrier.tick()).letters, [{ user: "U0THIRD000", action: "sent" }], "the third person, the next day");
  clock.now = new Date("2027-03-10T09:30:00Z");
  assert.equal((await courrier.tick()).letters.length, 0, "a week later, nobody is due");
  clock.now = new Date("2027-03-16T09:30:00Z");
  assert.equal((await courrier.tick()).letters.length, 2, "two weeks later, the first two again");
  assert.equal(dms.length, 5);
  assert.match(JSON.stringify(inputs.at(-1)?.content), /<letters_already_sent count=\\"1\\">\\n- A text expander\./);
});

test("letters leave on working days, in working hours, and only while the budget is whole", async () => {
  const cases: [string, Options][] = [
    ["a Saturday", { now: new Date("2027-03-06T10:00:00Z") }],
    ["a Sunday", { now: new Date("2027-03-07T10:00:00Z") }],
    ["before the hour", { now: new Date("2027-03-02T07:30:00Z") }],
    ["in the evening", { now: new Date("2027-03-02T17:30:00Z") }],
    ["switched off", { mode: "off" }],
    ["a budget half spent", { spent: 6 }],
  ];
  for (const [what, options] of cases) {
    const { courrier, book, inputs, dms } = makeCourrier(options);
    subscribe(book, LEA, "I plan the week on paper.", new Date("2027-03-01T10:00:00Z"));
    assert.deepEqual((await courrier.tick()).letters, [], what);
    assert.equal(inputs.length + dms.length, 0, what);
  }
  assert.deepEqual(wallClock(new Date("2027-03-02T23:30:00Z"), "Europe/Paris"), { weekday: "Wed", hour: 0, day: "2027-03-03" });
});

test('"stop" ends it at once, without a model, and deletes what the person had said', async () => {
  const { courrier, book, inputs, posts, dms } = makeCourrier();
  subscribe(book, LEA, "My type and my work.", new Date("2027-03-01T10:00:00Z"));
  assert.deepEqual(await courrier.handle(dm("Can we stop the Monday meeting?")), { claimed: false }, "a sentence with the word is a sentence");
  assert.deepEqual(await courrier.handle(dm("stop", SAM)), { claimed: false }, "someone who receives nothing: the agent answers as usual");
  assert.deepEqual(await courrier.handle({ ...dm("stop"), channelType: "channel" }), { claimed: false }, "only in a direct message");
  assert.deepEqual(await courrier.handle(dm(" Stop. ")), { claimed: true });
  assert.deepEqual(book.read().subscribers, {});
  assert.deepEqual(posts, [{ channel: "D0LEA00000", text: "Done: I will not write to you again unless you ask, and what you had told me about yourself is deleted." }]);
  assert.equal(inputs.length, 0);
  assert.deepEqual((await courrier.tick()).letters, []);
  assert.equal(dms.length, 0);
  for (const word of ["Arrête", "désabonne-moi", "UNSUBSCRIBE!"]) {
    subscribe(book, LEA, "My work.", TUESDAY_10);
    assert.deepEqual(await courrier.handle(dm(word)), { claimed: true }, word);
  }
});

test("a letter with nothing honest to say does not leave, and a stop during the writing wins", async () => {
  const silent = makeCourrier({ reply: "[[silent]]" });
  subscribe(silent.book, LEA, "Hello.", new Date("2027-03-01T10:00:00Z"));
  assert.deepEqual((await silent.courrier.tick()).letters, [{ user: LEA, action: "silent" }]);
  assert.equal(silent.dms.length, 0);
  assert.deepEqual((await silent.courrier.tick()).letters, [], "and it is not tried again within the hour");

  // The person says "stop" while the model is writing: the letter does not leave.
  const race = makeCourrier({ reply: () => (unsubscribe(race.book, LEA), "A letter.") });
  subscribe(race.book, LEA, "My work.", new Date("2027-03-01T10:00:00Z"));
  assert.deepEqual((await race.courrier.tick()).letters, [{ user: LEA, action: "silent" }]);
  assert.equal(race.dms.length, 0);
  assert.deepEqual(race.book.read().subscribers, {});
});

test("in listen mode a letter is drafted, never sent; the invitation is posted once, on a working morning", async () => {
  const listen = makeCourrier({ mode: "listen", courrier: { invitation: { channel: "#general", text: "I am BastIAn, an AI. Ask me to write to you." } } });
  subscribe(listen.book, LEA, "My work.", new Date("2027-03-01T10:00:00Z"));
  assert.deepEqual(await listen.courrier.tick(), { state: "ran", invitation: "drafted", letters: [{ user: LEA, action: "drafted" }] });
  assert.equal(listen.dms.length + listen.posts.length, 0);

  const live = makeCourrier({ courrier: { invitation: { channel: "#general", text: "I am BastIAn, an AI. Ask me to write to you." } }, now: new Date("2027-03-06T10:00:00Z") });
  assert.equal((await live.courrier.tick()).state, "not-now", "not on a Saturday");
  live.clock.now = TUESDAY_10;
  assert.equal((await live.courrier.tick()).invitation, "posted");
  assert.equal((await live.courrier.tick()).invitation, undefined);
  assert.deepEqual(live.posts, [{ channel: "#general", text: "I am BastIAn, an AI. Ask me to write to you." }]);
});

test("the tools: offered in a direct message only, and only ever about the person who is writing", async () => {
  const config = makeConfig({ behavior: { courrier: { brief: BRIEF } } });
  const book = new MemoryStore<CourrierBook>(emptyBook);
  const context = (type: ToolContext["conversation"]["type"], live = true): ToolContext =>
    ({ config, courrier: book, requester: { id: LEA, isAdmin: false }, conversation: { id: "D0LEA00000", type }, live }) as unknown as ToolContext;
  const tool = (ctx: ToolContext, name: string) =>
    buildTools(ctx).tools.find((t) => "name" in t && t.name === name) as { run: (input: unknown) => Promise<string> } | undefined;

  assert.equal(buildTools(context("public_channel")).names.includes("courrier_subscribe"), false, "never in a channel");
  assert.equal(buildTools({ ...context("dm"), courrier: undefined }).names.includes("courrier_subscribe"), false, "never without a book");
  assert.equal(buildTools({ ...context("dm"), config: makeConfig() }).names.includes("courrier_subscribe"), false, "never when the config has no courrier");

  const ctx = context("dm");
  assert.match(await tool(ctx, "courrier_subscribe")!.run({ about: "My four letters, night shifts, I plan on paper." }), /"subscribed":true/);
  assert.deepEqual(Object.keys(book.read().subscribers), [LEA], "the person who writes, whatever the model says");
  assert.equal(book.read().subscribers[LEA]?.about, "My four letters, night shifts, I plan on paper.");
  assert.match(await tool(ctx, "courrier_subscribe")!.run({ about: `my token is ${fakeToken("sk-ant-")}` }), /Not saved/);
  assert.match(await tool(context("dm", false), "courrier_subscribe")!.run({ about: "Something else entirely." }), /listen-only/);
  assert.equal(book.read().subscribers[LEA]?.about, "My four letters, night shifts, I plan on paper.");
  assert.match(await tool(ctx, "courrier_unsubscribe")!.run({}), /Stopped/);
  assert.deepEqual(book.read().subscribers, {});
  assert.match(await tool(ctx, "courrier_unsubscribe")!.run({}), /were not receiving/);
});

test("a letter that runs long is cut at the end of a sentence, never in the middle of a word", async () => {
  const long = `${"A sentence of the letter. ".repeat(12)}And a last one that will not fit in what is left of it`;
  const { courrier, book, dms } = makeCourrier({ courrier: { maxChars: 200 }, reply: long });
  subscribe(book, LEA, "My work.", new Date("2027-03-01T10:00:00Z"));
  await courrier.tick();
  const [body, footer] = dms[0]!.text.split("\n");
  assert.ok(body!.length <= 200 && body!.endsWith("letter."), body);
  assert.match(footer!, /^_You receive this because you asked/);
});

test("the two agents who write in private: their letters keep to the card", () => {
  for (const slug of ["outilleur", "psychologue"]) {
    const prompt = buildCourrierSystemPrompt(makeConfig(archetypeConfig(findArchetype(slug)!)));
    assert.match(prompt, /# Le courrier: a private word, to one person who asked for it/);
    assert.match(prompt, /No flattery, no diagnosis, no verdict on the person/);
    assert.match(prompt, /A last line that says why they receive this and how to stop it is added by the program/);
  }
  assert.match(buildCourrierSystemPrompt(makeConfig(archetypeConfig(findArchetype("psychologue")!))), /a type is a preference and not a verdict/);
  assert.match(buildCourrierSystemPrompt(makeConfig(archetypeConfig(findArchetype("outilleur")!))), /When the best tool is none/);
});


test("the agent knows its letters exist, and that nobody is signed up by someone else", () => {
  const capabilities = { search: false, web: false, mcp: [] };
  const prompt = buildSystemPrompt(makeConfig(archetypeConfig(findArchetype("psychologue")!)), capabilities);
  assert.match(prompt, /# Le courrier: your private letters/);
  assert.match(prompt, /About every 14 days/);
  assert.match(prompt, /Nobody is signed up by someone else, a manager included/);
  assert.match(prompt, /In a channel, never take what someone says about themselves/);
  assert.doesNotMatch(buildSystemPrompt(makeConfig(), capabilities), /Le courrier/);
});
