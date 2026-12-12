import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  buildDistillSystem,
  distillPersona,
  lintPersona,
  loadPersona,
  parsePersona,
  PersonaError,
  personaSchema,
  pickSample,
  type PersonaCard,
  type PersonaDraft,
} from "../src/persona.js";
import { styleStats } from "../src/style.js";

const EXAMPLE = path.join(import.meta.dirname, "..", "examples", "persona.example.json");
const example = (): PersonaCard => JSON.parse(readFileSync(EXAMPLE, "utf8")) as PersonaCard;
const draft = (overrides: Partial<PersonaDraft> = {}): PersonaDraft => {
  const { version: _v, generatedAt: _g, reviewed: _r, style: _s, ...rest } = example();
  return { ...rest, ...overrides };
};

// The founder's messages of the tests: invented, with a name, an amount and an address to catch.
const MESSAGES = [
  "On fait simple : une seule offre, et on regarde ce que ça donne.",
  "Appelle Dupont pour le dossier Zephyr avant vendredi, il attend depuis longtemps.",
  "Le devis part à 200 k€, pas un euro de plus, et on le dit clairement.",
  "Écris à jane.doe@example.org pour caler la visite du site.",
  "La version la plus simple qui tient est celle qu'on livre en premier, toujours.",
  "Qui s'en occupe au quotidien ? C'est la seule question qui compte ici.",
  "Merci pour le travail sur la page, c'est exactement ce qu'il fallait faire.",
  "Non. Trop compliqué pour ce que ça rapporte, on enlève une étape d'abord.",
];
const many = Array.from({ length: 6 }, () => MESSAGES).flat();

test("the example card of the repository is a valid, reviewed card", () => {
  const card = loadPersona(EXAMPLE);
  assert.equal(card.name, "FlorIAn");
  assert.equal(card.reviewed, true);
  assert.deepEqual(lintPersona(card), []);
  // The French fields are all there.
  assert.ok(card.esprit.register && card.francParler.length && card.savoirVivre.rules.length && card.bonSens.length && card.artDeVivre.length);
});

test("a card that no one reviewed is refused at load", () => {
  const card = { ...example(), reviewed: false };
  assert.throws(() => parsePersona(card), (e: unknown) => e instanceof PersonaError && /not been reviewed/.test(e.message));
  assert.equal(parsePersona(card, { requireReviewed: false }).reviewed, false);
});

test("a card has no field for anything else: a flaw, a note, a contact", () => {
  for (const extra of [{ flaws: ["Hates meetings."] }, { notes: "private" }, { email: "x" }]) {
    assert.throws(() => parsePersona({ ...example(), ...extra }), /Invalid persona card/);
  }
  assert.throws(() => parsePersona({ ...example(), strengths: [] }), /strengths/);
  const { artDeVivre: _a, ...withoutArtDeVivre } = example();
  assert.throws(() => parsePersona(withoutArtDeVivre), /artDeVivre/);
});

test("the lint refuses a card that watches, ranks or pressures people", () => {
  for (const trait of ["Surveille de près les horaires de l'équipe.", "Classe les salariés chaque trimestre.", "Met la pression jusqu'à la livraison."]) {
    const card = { ...example(), strengths: [...example().strengths.slice(0, 3), trait] };
    assert.deepEqual(lintPersona(card).map((f) => f.kind), ["control"], trait);
    assert.throws(() => parsePersona(card), (e: unknown) => e instanceof PersonaError && /control/.test(e.message));
  }
});

test("the lint refuses a name, an amount, a contact, a quote, a flaw, wherever they sit on the card", () => {
  const cases: [Partial<PersonaDraft>, string][] = [
    [{ convictions: ["Always sides with Northwind against its suppliers.", "Keeps things simple."] }, "name"],
    [{ bonSens: ["Never signs above 200 k€ without a second look."] }, "amount"],
    [{ writing: ["Signs every message with jane.doe@example.org at the end.", "Writes short."] }, "email"],
    [{ francParler: ['Usually answers "not now, and not like this" to a vague plan.'] }, "quote"],
    [{ strengths: ["Fast.. and clear.", "Main weakness: delegation of work.", "Keeps things simple."] }, "flaw"],
    [{ artDeVivre: ["Never misses the family lunch on a working day."] }, "topic"],
    [{ reasoning: ["Asks first.", "Decides on the lease next week.", "Keeps things simple."] }, "dated"],
  ];
  for (const [overrides, kind] of cases) {
    const found = lintPersona(draft(overrides));
    assert.ok(found.some((f) => f.kind === kind), `expected ${kind}, got ${found.map((f) => f.kind).join(",") || "nothing"}`);
  }
});

test("only the list of what is never joked about may name a delicate subject", () => {
  const sentence = "On anything touching someone's health, family or pay.";
  assert.deepEqual(lintPersona(draft({ esprit: { ...example().esprit, never: [sentence] } })), []);
  assert.deepEqual(lintPersona(draft({ esprit: { ...example().esprit, when: [sentence] } })).map((f) => f.hint).sort(), ["family", "health"]);
});

test("the agent's name on the card is a single first name", () => {
  assert.deepEqual(lintPersona(draft({ name: "Agent 7" })).map((f) => f.path), ["name"]);
  assert.deepEqual(lintPersona(draft({ name: "CélIA" })), []);
});

test("the schema documents the French fields", () => {
  const shape = personaSchema.shape;
  for (const [field, gloss] of [
    ["esprit", /wit/],
    ["francParler", /plain speaking/],
    ["savoirVivre", /manners/],
    ["bonSens", /common sense/],
    ["artDeVivre", /art of living/],
  ] as const) {
    assert.match(shape[field].description ?? "", gloss, field);
  }
});

test("the rules of the distillation are written in the prompt", () => {
  const system = buildDistillSystem();
  for (const rule of [
    /Qualities only\. No flaw/,
    /Describe, never quote/,
    /No name of a person, a company/,
    /No amount, no figure, no date/,
    /Nothing about a deal, a project, a customer, a dispute/,
    /Nothing about family, health, personal money or travel/,
    /general principle of the trade/,
    /nothing about watching, rating, ranking or pressuring people/,
    /French first name/,
    /"IA" written in capitals/,
  ]) {
    assert.match(system, rule);
  }
});

test("distillation: the model sees masked messages, and the code finishes the card", async () => {
  const requests: { system: string; user: string }[] = [];
  const stats = styleStats(many);
  const result = await distillPersona({
    messages: many,
    stats,
    founder: "Florian",
    taken: ["LucIA"],
    now: () => new Date("2026-02-03T10:00:00Z"),
    complete: async (request) => {
      requests.push(request);
      return `Here is the card:\n${JSON.stringify(draft({ name: "Whatever" }))}`;
    },
  });
  assert.ok(result.ok);
  assert.equal(result.attempts, 1);
  assert.equal(result.card.name, "FlorIAn", "named after the founder, the house way");
  assert.equal(result.card.reviewed, false, "a person has to read it first");
  assert.equal(result.card.generatedAt, "2026-02-03");
  assert.equal(result.card.style.messages, many.length);
  assert.equal(result.card.style.medianWords, stats.medianWords);
  assert.deepEqual(parsePersona(result.card, { requireReviewed: false }), result.card);

  // What left the machine: figures and a masked sample. No name, no amount, no address.
  const sent = requests[0]!.user;
  assert.match(sent, /<style_figures>/);
  assert.match(sent, /\[name\]/);
  assert.match(sent, /\[amount\]/);
  assert.match(sent, /\[email\]/);
  for (const secret of ["Dupont", "Zephyr", "200 k€", "example.org", "Florian"]) {
    assert.ok(!sent.includes(secret), `the request carries ${secret}`);
    assert.ok(!requests[0]!.system.includes(secret), `the system prompt carries ${secret}`);
  }
});

test("distillation: a card that fails the checks is sent back once, with what was found", async () => {
  const requests: string[] = [];
  const bad = draft({
    convictions: ["Always calls Dupont first when a file gets stuck.", "The simplest version that holds is the one to ship."],
    bonSens: ["La version la plus simple qui tient est celle qu'on livre."],
  });
  const result = await distillPersona({
    messages: many,
    stats: styleStats(many),
    complete: async ({ user }) => {
      requests.push(user);
      return JSON.stringify(requests.length === 1 ? bad : draft());
    },
  });
  assert.ok(result.ok);
  assert.equal(result.attempts, 2);
  assert.equal(requests.length, 2);
  assert.match(requests[1]!, /rejected by the checks/);
  assert.match(requests[1]!, /convictions\[0\]: name "Dupont"/);
  assert.match(requests[1]!, /bonSens\[0\]: verbatim/);
});

test("distillation: if the card still fails, there is no card", async () => {
  let calls = 0;
  const result = await distillPersona({
    messages: many,
    stats: styleStats(many),
    complete: async () => {
      calls += 1;
      return JSON.stringify(draft({ strengths: ["Surveille tout le monde, tout le temps.", "Keeps things simple.", "Writes short."] }));
    },
  });
  assert.equal(calls, 2);
  assert.ok(!result.ok);
  assert.ok(result.findings.some((f) => f.kind === "control"));
});

test("distillation: an answer that is not a card is an error, not a crash", async () => {
  const result = await distillPersona({ messages: many, stats: styleStats(many), retries: 0, complete: async () => "I would rather not." });
  assert.ok(!result.ok);
  assert.match(result.error ?? "", /no JSON object/);
  const partial = await distillPersona({ messages: many, stats: styleStats(many), retries: 0, complete: async () => JSON.stringify({ name: "JulIA" }) });
  assert.ok(!partial.ok);
  assert.match(partial.error ?? "", /strengths/);
});

test("distillation: without a founder's name, the model's proposal is kept only in the house format", async () => {
  const run = async (name: string, taken: string[] = []) => {
    const result = await distillPersona({ messages: many, stats: styleStats(many), taken, complete: async () => JSON.stringify(draft({ name })) });
    assert.ok(result.ok);
    return result.card.name;
  };
  assert.equal(await run("JulIA"), "JulIA");
  assert.equal(await run("Robo"), "LucIA");
  assert.equal(await run("Robo", ["LucIA"]), "CélIA");
  assert.equal(await run("JulIA", ["julia"]), "LucIA", "a name another agent bears is not reused");
});

test("the sample is spread over the messages and bounded", () => {
  const messages = Array.from({ length: 2000 }, (_, i) => `message number ${i} with enough words in it`);
  const sample = pickSample(messages, 100, 10_000);
  assert.ok(sample.length <= 100);
  assert.ok(sample.join("").length <= 10_000);
  assert.ok(sample.includes("message number 0 with enough words in it"));
  assert.ok(sample.some((m) => /number 1\d{3} /.test(m)), "the end of the set is sampled too");
  assert.deepEqual(pickSample(["too short", "ok"]), []);
});

test("the lint command fails on a card that carries something, and passes on a clean one", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "persona-"));
  const clean = path.join(dir, "clean.json");
  const dirty = path.join(dir, "dirty.json");
  writeFileSync(clean, JSON.stringify(example()));
  writeFileSync(dirty, JSON.stringify({ ...example(), bonSens: ["Before anything, rings Dupont on +1 202 555 0143."] }));
  assert.equal(loadPersona(clean).name, "FlorIAn");
  assert.throws(() => loadPersona(dirty), (e: unknown) => e instanceof PersonaError && /phone/.test(e.message) && /name "Dupont"/.test(e.message));
  assert.throws(() => loadPersona(path.join(dir, "missing.json")), /not found/);
  writeFileSync(dirty, "{ not json");
  assert.throws(() => loadPersona(dirty), /not valid JSON/);
});
