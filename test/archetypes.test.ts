import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "yaml";
import { ARCHETYPES, ARCHETYPE_AMBIENT, archetypeConfig, archetypeYaml, findArchetype } from "../src/archetypes.js";
import { parseConfig } from "../src/config.js";
import { DEBATE_DEFAULTS } from "../src/debate.js";
import { buildSystemPrompt } from "../src/prompt.js";
import { TEAM_PRINCIPLE } from "../src/principle.js";
import { fold } from "../src/text.js";

const SIGNATURE = [
  "ergonome",
  "chief-happiness-officer",
  "macro-economiste",
  "chief-productivity-officer",
  "chief-chaos-officer",
  "professeur-de-francais",
  "specialiste-polynesie-francaise",
  "chief-sciences-humaines",
  "productiviste",
  "haenl1",
  "chief-plant-officer",
  "romantique-pragmatique",
  "poete",
  "outilleur",
];
const CLASSIQUES = ["comptable", "secretaire-de-direction", "designer", "juriste", "analyste-de-donnees"];

test("the cast: the house roles and five classics, each findable by its slug", () => {
  assert.deepEqual(ARCHETYPES.filter((a) => a.family === "signature").map((a) => a.slug), SIGNATURE);
  assert.deepEqual(ARCHETYPES.filter((a) => a.family === "classique").map((a) => a.slug), CLASSIQUES);
  assert.equal(new Set(ARCHETYPES.map((a) => a.slug)).size, ARCHETYPES.length);
  for (const a of ARCHETYPES) assert.equal(findArchetype(` ${a.slug.toUpperCase()} `), a);
  assert.equal(findArchetype("astrologue"), undefined);
});

test("every archetype has a French first name with IA in capitals, and no two share one", () => {
  const names = ARCHETYPES.map((a) => a.name);
  for (const name of names) assert.match(name, /^\p{Lu}?\p{Ll}*IA\p{Ll}*$/u, name);
  assert.equal(new Set(names.map(fold)).size, names.length);
});

test("a card is complete: a narrow role, limits, one reason to speak up, one way to empower", () => {
  for (const a of ARCHETYPES) {
    for (const field of [a.role, a.whenToAsk, a.character, a.voice, a.expertise, a.speaksUpWhen, a.empowers]) {
      assert.ok(field.trim().length >= 8, `${a.slug}: a field is empty`);
    }
    assert.ok(a.examples.length >= 3 && a.examples.length <= 6, `${a.slug}: three to six examples`);
    assert.ok(a.never.length >= 2, `${a.slug}: at least two things it never does`);
    assert.ok(a.title.fr.length > 0 && a.title.en.length > 0 && a.accent.length >= 3);
  }
});

test("the ergonomist holds both trainings, and never sells Feng Shui as science", () => {
  const a = findArchetype("ergonome")!;
  assert.match(a.title.en, /PhD in Feng Shui and in Western ergonomics/);
  assert.match(a.expertise, /ISO 9241/);
  assert.match(a.expertise, /Feng Shui/);
  assert.ok(a.never.some((n) => /Feng Shui principle as a proven fact/.test(n)));
});

test("the toolsmith reads a person's messages only at that person's request, and stays frugal", () => {
  const a = findArchetype("outilleur")!;
  assert.equal(a.name, "BastIAn");
  assert.deepEqual(a.title, { fr: "L'Outilleur", en: "The Toolsmith" });
  assert.match(a.role, /physical ones/);
  assert.match(a.role, /digital ones/);
  assert.match(a.role, /when they ask me to, their own messages/);
  assert.ok(a.never.some((n) => /unless that person asked for it, for themselves/.test(n) && /a manager included/.test(n)));
  assert.ok(a.never.some((n) => /never someone's worth, health or private life/.test(n)));
  assert.ok(a.never.some((n) => /more than three tools at a time/.test(n)));
  assert.ok(a.never.some((n) => /commission/.test(n)));
  assert.match(a.voice, /at most three tools/);
  assert.match(a.voice, /you read theirs only/);
  const prompt = buildSystemPrompt(parseConfig(archetypeConfig(a)), { search: true, web: true, mcp: [] });
  assert.match(prompt, /a manager included/);
});

test("no card asks an agent to watch, rate or rank people", () => {
  for (const a of ARCHETYPES) {
    const says = [a.role, a.whenToAsk, a.character, a.voice, a.expertise, a.speaksUpWhen, a.empowers, ...a.examples].join(" ");
    assert.ok(!/\b(monitor|surveil|rank|rate) (people|employees|colleagues|staff)/i.test(says), a.slug);
  }
});

test("each archetype yields a configuration the agent accepts as it is", () => {
  for (const a of ARCHETYPES) {
    const config = parseConfig(archetypeConfig(a));
    assert.equal(config.agent.name, a.name);
    assert.equal(config.behavior.mode, "listen");
    assert.deepEqual(config.behavior.ambient, { channels: ["*"], minConfidence: 85, maxPerHour: 2, maxPerThread: 1 });
    assert.match(config.agent.voice, /Unprompted, you speak only in one situation/);
    assert.match(config.agent.voice, /you leave people stronger/);
    assert.deepEqual(parseConfig(parse(archetypeYaml(a))), config, `${a.slug}: the YAML file says the same`);
  }
});

test("the name and the language can be chosen when hiring", () => {
  const config = parseConfig(parse(archetypeYaml(findArchetype("designer")!, { name: "LucIA", language: "French" })));
  assert.equal(config.agent.name, "LucIA");
  assert.equal(config.language, "French");
});

test("an agent hired from a card carries the house principle, empathy included", () => {
  for (const a of ARCHETYPES) {
    const prompt = buildSystemPrompt(parseConfig(archetypeConfig(a)), { search: false, web: true, mcp: [] });
    assert.ok(prompt.includes(TEAM_PRINCIPLE), a.slug);
    assert.match(prompt, /Be empathetic by default/);
  }
});

test("speaking up and debating stay rare by default", () => {
  assert.ok(ARCHETYPE_AMBIENT.minConfidence >= 85);
  assert.ok(ARCHETYPE_AMBIENT.maxPerThread === 1 && ARCHETYPE_AMBIENT.maxPerHour <= 2);
  assert.ok(DEBATE_DEFAULTS.droitDeReponse <= 2 && DEBATE_DEFAULTS.maxPerDay <= 4);
});
