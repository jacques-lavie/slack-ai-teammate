import assert from "node:assert/strict";
import { test } from "node:test";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { archetypeConfig, findArchetype } from "../src/archetypes.js";
import { Budget, emptyUsage } from "../src/budget.js";
import { MemoryStore } from "../src/store.js";
import { buildYearlySystemPrompt, calendarDay, YearlyPost } from "../src/yearly.js";
import { makeConfig } from "./helpers.js";

const YEARLY = { date: "03-21", channel: "#general", brief: "Write this year's poem for the team, twelve to twenty lines." };

function makeYearly(options: { now: string; mode?: "on" | "listen" | "off"; reply?: string; yearly?: typeof YEARLY | undefined } = { now: "2027-03-21T08:00:00Z" }) {
  const config = makeConfig({ timezone: "Europe/Paris", behavior: { mode: options.mode ?? "on", ...("yearly" in options ? {} : { yearly: YEARLY }), ...(options.yearly ? { yearly: options.yearly } : {}) } });
  const posts: { channel: string; text: string }[] = [];
  const inputs: AgentInput[] = [];
  const done = new MemoryStore<Record<string, string>>(() => ({}));
  let now = new Date(options.now);
  const yearly = new YearlyPost({
    config,
    budget: new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt),
    done,
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      return { text: options.reply ?? "Le printemps revient, et nous aussi.\n_Dans l'oreille : Apollinaire._", usage: { ...emptyUsage(), input: 500, output: 200 }, stopReason: "end_turn", iterations: 1 };
    },
    post: async (message) => {
      posts.push(message);
    },
    now: () => now,
    log: () => undefined,
  });
  return { yearly, posts, inputs, done, setNow: (iso: string) => (now = new Date(iso)) };
}

test("the calendar day is read in the config's timezone", () => {
  assert.deepEqual(calendarDay(new Date("2027-03-20T23:30:00Z"), "Europe/Paris"), { day: "03-21", year: "2027" });
  assert.deepEqual(calendarDay(new Date("2027-03-20T23:30:00Z"), "America/New_York"), { day: "03-20", year: "2027" });
});

test("on the day, one post; a restart the same day posts nothing twice; next year it comes back", async () => {
  const { yearly, posts, inputs, setNow } = makeYearly();
  assert.equal(await yearly.tick(), "posted");
  assert.equal(posts.length, 1);
  assert.equal(posts[0]!.channel, "#general");
  assert.match(posts[0]!.text, /printemps/);
  // No tools, and the brief is in the system prompt.
  assert.equal(inputs[0]!.toolbox.names.length, 0);
  assert.match(inputs[0]!.system, /Today, and only today/);
  assert.match(inputs[0]!.system, /never reproduce a line of an existing work/);
  assert.equal(await yearly.tick(), "already");
  setNow("2027-03-22T08:00:00Z");
  assert.equal(await yearly.tick(), "not-due");
  setNow("2028-03-21T08:00:00Z");
  assert.equal(await yearly.tick(), "posted");
  assert.equal(posts.length, 2);
});

test("any other day, nothing, and the model is not asked", async () => {
  const { yearly, posts, inputs } = makeYearly({ now: "2027-06-01T08:00:00Z" });
  assert.equal(await yearly.tick(), "not-due");
  assert.equal(posts.length + inputs.length, 0);
});

test("in listen mode the poem is drafted, not posted; off, or without the setting, nothing happens", async () => {
  const listening = makeYearly({ now: "2027-03-21T08:00:00Z", mode: "listen" });
  assert.equal(await listening.yearly.tick(), "drafted");
  assert.equal(listening.posts.length, 0);
  assert.equal(await makeYearly({ now: "2027-03-21T08:00:00Z", mode: "off" }).yearly.tick(), "off");
  assert.equal(await makeYearly({ now: "2027-03-21T08:00:00Z", yearly: undefined }).yearly.tick(), "off");
});

test("a mention the model wrote is taken out, and an empty poem is not posted", async () => {
  const mention = makeYearly({ now: "2027-03-21T08:00:00Z", reply: "<!channel> Bonjour <@U0123ABCDEF>, voici le poème." });
  assert.equal(await mention.yearly.tick(), "posted");
  assert.doesNotMatch(mention.posts[0]!.text, /<[@!]/);
  const empty = makeYearly({ now: "2027-03-21T08:00:00Z", reply: "   " });
  assert.equal(await empty.yearly.tick(), "empty");
  assert.equal(empty.posts.length, 0);
});

test("le poète is hired with its yearly poem, on the first day of spring", () => {
  const poet = findArchetype("poete")!;
  const built = archetypeConfig(poet) as { behavior: { yearly?: { date: string; channel: string; brief: string } } };
  assert.equal(built.behavior.yearly?.date, "03-21");
  assert.match(built.behavior.yearly!.brief, /never for the words/);
  const config = makeConfig({ agent: { name: poet.name, role: poet.role }, behavior: { yearly: built.behavior.yearly } });
  assert.match(buildYearlySystemPrompt(config), /SylvIA/);
  // The other agents have no yearly post.
  assert.equal((archetypeConfig(findArchetype("chief-plant-officer")!) as { behavior: { yearly?: unknown } }).behavior.yearly, undefined);
});

test("a date that is not a date is refused when the config loads", () => {
  assert.throws(() => makeConfig({ behavior: { yearly: { ...YEARLY, date: "21 mars" } } }));
  assert.throws(() => makeConfig({ behavior: { yearly: { ...YEARLY, date: "13-01" } } }));
});
