import assert from "node:assert/strict";
import { test } from "node:test";
import { formatFindings, indexSource, lintAgainstSource, lintText, scrub, type FindingKind } from "../src/privacy.js";
import { fakeToken } from "./helpers.js";

const kinds = (text: string, allow: string[] = []): FindingKind[] => lintText(text, { allow }).map((f) => f.kind);
const matches = (text: string, allow: string[] = []): string[] => lintText(text, { allow }).map((f) => f.match);

// Reserved for fiction: no line of this file can ring at someone's.
const PHONE_US = "+1 202 555 0143";
const PHONE_FR = "06 39 98 01 23";

test("plain prose about a way of working passes the lint", () => {
  for (const text of [
    "Starts from the customer's problem, then looks for the smallest version that holds.",
    "Says no in the first sentence. Then says what would be worth doing instead.",
    "Écrit court, conclut d'abord, et pose une seule question à la fois.",
    "I'm told the plan is ready; I've read it on Monday, in English and in French.",
    "Reads Slack before anything else and answers the same day.",
  ]) {
    assert.deepEqual(lintText(text), [], text);
  }
});

test("an e-mail address, a phone number and a link are found", () => {
  assert.deepEqual(kinds("Write to jane.doe@example.org for the details."), ["email"]);
  assert.deepEqual(kinds(`Calls back on ${PHONE_US} within the hour.`), ["phone"]);
  assert.deepEqual(kinds(`Joignable au ${PHONE_FR} le matin.`), ["phone"]);
  assert.deepEqual(kinds("The notes live on https://example.org/wiki/notes for now."), ["url"]);
  assert.deepEqual(kinds("The notes live on wiki.example.org for now."), ["url"]);
});

test("an amount is found in every usual spelling, and a long one is not taken for a phone number", () => {
  for (const amount of ["200 k€", "4,2 M€", "$5k", "1 500 euros", "€ 12,000", "3 million dollars", "250K"]) {
    const found = lintText(`Signed for ${amount} after a long discussion.`);
    assert.ok(found.some((f) => f.kind === "amount"), `${amount}: ${formatFindings(found)}`);
    assert.ok(!found.some((f) => f.kind === "phone"), `${amount} read as a phone number`);
  }
  assert.deepEqual(kinds("Paid 12 500 000 € in the end."), ["amount"]);
});

test("any other figure is found too: a card describes habits, in words", () => {
  assert.deepEqual(matches("Answers within 15 minutes, 90% of the time, since 2024."), ["15", "90%", "2024"]);
  assert.deepEqual(lintText("Gives one reason, or two at most."), []);
  assert.deepEqual(lintText("Asks 3 questions at most."), [], "a single digit is not a figure worth hiding");
});

test("capitalised words outside the allow list are taken for proper nouns", () => {
  assert.deepEqual(matches("Always checks with Zephyr before a launch."), ["Zephyr"]);
  assert.deepEqual(matches("Jane Doe signs off every quote."), ["Jane Doe"]);
  // A capitalised first word that runs into a name is kept with it: over-reporting is the safe side.
  assert.deepEqual(matches("Prefers Northwind Trading to any other supplier."), ["Prefers Northwind Trading"]);
  assert.deepEqual(matches("Buys from Northwind Trading when in doubt."), ["Northwind Trading"]);
  assert.deepEqual(matches("Pense d'abord à l'Atelier Zéphyr."), ["Atelier Zéphyr"]);
  // The first word of a sentence proves nothing on its own.
  assert.deepEqual(lintText("Zephyrs are light winds. Prefers them to storms."), []);
});

test("the allow list lets a trade term or a tool through, and nothing else", () => {
  assert.deepEqual(matches("Writes every brief in Notion before the meeting."), ["Notion"]);
  assert.deepEqual(lintText("Writes every brief in Notion before the meeting.", { allow: ["Notion"] }), []);
  assert.deepEqual(matches("Writes every brief in Notion for Zephyr.", ["Notion"]), ["Zephyr"]);
  assert.deepEqual(lintText("Answers on Slack, reads the KPI on Friday and the ROI in June."), []);
});

test("a quoted sentence is found: a card describes, it never quotes", () => {
  assert.deepEqual(kinds('Often closes with "let me sleep on it".'), ["quote"]);
  assert.deepEqual(kinds("Ferme souvent par « on en reparle demain matin »."), ["quote", "dated"]);
  assert.deepEqual(lintText('Says "tu" to everyone.'), [], "one quoted word is a term, not a quote");
});

test("family, health, personal money and travel are off the card", () => {
  const hints = (text: string): (string | undefined)[] => lintText(text).map((f) => f.hint);
  assert.deepEqual(hints("Leaves early to pick up the kids."), ["family"]);
  assert.deepEqual(hints("Slowed down after the surgery."), ["health"]);
  assert.deepEqual(hints("Tracks the mortgage closely."), ["personal money"]);
  assert.deepEqual(hints("Answers late when on a trip."), ["travel"]);
  assert.deepEqual(hints("Part en vacances avec sa famille après l'hôpital."), ["family", "health", "travel"]);
});

test("what is going on right now is off the card", () => {
  assert.deepEqual(kinds("Is currently negotiating a lease."), ["dated"]);
  assert.deepEqual(kinds("Wants it shipped next week."), ["dated"]);
  assert.deepEqual(kinds("Signature prévue la semaine prochaine."), ["dated"]);
});

test("a flaw has no place on the card, in either language", () => {
  for (const text of [
    "Main weakness: delegation.",
    "Struggles with long documents.",
    "Fails to follow up.",
    "Can be impatient in meetings.",
    "Son défaut : veut tout relire.",
    "A du mal à déléguer.",
    "Point faible : les réunions longues.",
  ]) {
    assert.deepEqual(kinds(text), ["flaw"], text);
  }
  assert.deepEqual(lintText("Never fails to thank the person who did the work."), []);
  assert.deepEqual(lintText("Répond par défaut dans le fil."), [], "« par défaut » is not a flaw");
});

test("a trait that watches, ranks or pressures people is refused", () => {
  for (const text of [
    "Surveille les horaires de chacun.",
    "Classe les salariés par résultat.",
    "Met la pression avant chaque échéance.",
    "Monitors who answers late.",
    "Ranks employees every quarter.",
    "Keeps the pressure on until it ships.",
    "Compares colleagues with one another in public.",
    "Likes to micromanage the details.",
  ]) {
    assert.ok(kinds(text).includes("control"), `${text}: ${kinds(text).join(",")}`);
  }
  assert.deepEqual(lintText("Protects the team's time and gives credit in public."), []);
});

test("a credential is found without being repeated", () => {
  const found = lintText(`Keeps ${fakeToken(["xo", "xb-"].join(""))} in a note.`);
  assert.equal(found[0]?.kind, "secret");
  assert.ok(!formatFindings(found).includes("A1b2A1b2"));
});

test("the source index knows the names of the messages, not their common words", () => {
  const source = indexSource([
    "Call Dupont about the Zephyr account before Friday.",
    "I told Dupont the plan is fine.",
    "The plan is fine. Plan the next step.",
    "URGENT: nobody answers the door.",
  ]);
  assert.ok(source.names.has("dupont"));
  assert.ok(source.names.has("zephyr"));
  assert.ok(!source.names.has("friday"), "allowed words are not names");
  assert.ok(!source.names.has("plan"), "a word also written in lower case is not a name");
  assert.ok(!source.names.has("urgent"), "a long word in capitals is emphasis");
});

test("a card is checked against its source: no name of theirs, no run of six of their words", () => {
  const source = indexSource([
    "Call Dupont about the Zephyr account before Friday.",
    "the simplest version that holds is the one we ship first, always",
  ]);
  assert.deepEqual(
    lintAgainstSource("Thinks of zephyr first.", source).map((f) => [f.kind, f.match]),
    [["source-name", "zephyr"]],
  );
  const verbatim = lintAgainstSource("Believes the simplest version that holds is the one to pick.", source);
  assert.deepEqual(verbatim.map((f) => f.kind), ["verbatim"]);
  assert.deepEqual(lintAgainstSource("Prefers the simplest version of a plan.", source), [], "five shared words are still a description");
});

test("scrub masks names, amounts, links, addresses and numbers before a sample leaves the machine", () => {
  const source = indexSource(["Call Dupont about the Zephyr account.", "Dupont agreed."]);
  const out = scrub(
    `Dupont, appelle Jane Doe au ${PHONE_FR} pour les 200 k€ du dossier zephyr, cf https://example.org/x et jane.doe@example.org <@UABCDEFGH1>`,
    source,
  );
  assert.equal(out, "[name], appelle [name] au [phone] pour les [amount] du dossier [name], cf [link] et [email] [name]");
  assert.equal(scrub(`token ${fakeToken(["xo", "xb-"].join(""))} here`), "token [redacted] here");
});
