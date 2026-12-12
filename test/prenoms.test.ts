import assert from "node:assert/strict";
import { test } from "node:test";
import { parseConfig } from "../src/config.js";
import { isHousePrenom } from "../src/persona.js";
import { IA, PRENOMS_FRANCAIS, prenomInstruction, proposePrenom, withIA } from "../src/prenoms.js";
import { fold } from "../src/text.js";

const card = { role: "I answer.", whenToAsk: "Ask me.", character: "calm", voice: "You speak plainly." };

test('every default first name carries "IA" in capitals, once, and reads as a first name', () => {
  assert.ok(PRENOMS_FRANCAIS.length >= 20);
  for (const prenom of PRENOMS_FRANCAIS) {
    assert.ok(prenom.includes(IA), `${prenom} has no IA`);
    assert.equal(prenom.split(IA).length, 2, `${prenom} carries IA more than once`);
    assert.match(prenom, /^\p{Lu}/u, `${prenom} does not start with a capital`);
    // No other capital inside the name: "IA" is the only thing that stands out.
    const rest = prenom.slice(1).replace(IA, "");
    assert.ok(!/\p{Lu}/u.test(rest), `${prenom} has another inner capital`);
    assert.match(prenom, /^[\p{L}]+$/u, `${prenom} is not made of letters only`);
  }
});

test("the list has no duplicate, even without accents or case", () => {
  const folded = PRENOMS_FRANCAIS.map(fold);
  assert.equal(new Set(folded).size, folded.length);
});

test('a first name is written the house way by raising its "ia"', () => {
  assert.equal(withIA("Florian"), "FlorIAn");
  assert.equal(withIA("lucia"), "LucIA");
  assert.equal(withIA("Célia"), "CélIA");
  assert.equal(withIA("Célia"), "CélIA", "decomposed accents are handled");
  assert.equal(withIA("Marc"), undefined);
});

test("an agent built from a founder takes the founder's own first name when it has an ia", () => {
  assert.equal(proposePrenom({ founder: "Florian" }), "FlorIAn");
  assert.equal(proposePrenom({ founder: "Florian Durand" }), "FlorIAn");
  assert.equal(proposePrenom({ founder: "Marc" }), PRENOMS_FRANCAIS[0]);
  assert.equal(proposePrenom({ founder: "Florian", taken: ["florian"] }), PRENOMS_FRANCAIS[0], "a name already borne is not proposed again");
});

test("without a founder, the first free name of the list is proposed", () => {
  assert.equal(proposePrenom(), "LucIA");
  assert.equal(proposePrenom({ taken: ["LucIA"] }), "CélIA");
  assert.equal(proposePrenom({ taken: ["lucia", "CELIA"] }), "JulIA");
  assert.equal(proposePrenom({ prenoms: ["AIden", "AIsha"], taken: ["AIden"] }), "AIsha");
});

test("the prompt sentence asks a model for the house format, or for a name of the custom list", () => {
  const french = prenomInstruction();
  assert.match(french, /French first name/);
  assert.match(french, /"IA" written in capitals/);
  assert.match(french, /LucIA/);
  const custom = prenomInstruction(["AIden", "AIsha"]);
  assert.match(custom, /taken from this list: AIden, AIsha/);
  assert.ok(!/French/.test(custom));
});

test("a proposed name is accepted only in the house format", () => {
  assert.ok(isHousePrenom("JulIA"));
  assert.ok(isHousePrenom("OctavIA"), "not on the list, but in the format");
  assert.ok(!isHousePrenom("Julia"), "IA must be in capitals");
  assert.ok(!isHousePrenom("JuLIA"), "no other inner capital");
  assert.ok(!isHousePrenom("Robo"));
  assert.ok(!isHousePrenom("Jul IA"));
  assert.ok(isHousePrenom("AIsha", ["AIden", "AIsha"]));
  assert.ok(!isHousePrenom("JulIA", ["AIden", "AIsha"]), "with a custom list, only its names");
});

test("an agent without a name gets a French first name with IA by default", () => {
  const config = parseConfig({ agent: card });
  assert.equal(config.agent.name, "LucIA");
  assert.deepEqual(config.prenoms, [...PRENOMS_FRANCAIS]);
});

test("the persona's name is not given to the main agent as well", () => {
  const config = parseConfig({ agent: card, persona: { name: "LucIA" } });
  assert.equal(config.agent.name, "CélIA");
});

test("the list of first names can be replaced, which changes their language", () => {
  const config = parseConfig({ agent: card, prenoms: ["AIden", "AIsha"] });
  assert.equal(config.agent.name, "AIden");
  assert.throws(() => parseConfig({ agent: card, prenoms: [] }), /prenoms/);
});

test("a name given in the config is kept as it is, provided it says IA", () => {
  assert.equal(parseConfig({ agent: { ...card, name: "MarIAnne" } }).agent.name, "MarIAnne");
  assert.equal(parseConfig({ agent: { ...card, name: "AIden" }, prenoms: ["AIden", "AIsha"] }).agent.name, "AIden");
  assert.throws(() => parseConfig({ agent: { ...card, name: "AIden" } }), /does not say that it is an AI/);
});
