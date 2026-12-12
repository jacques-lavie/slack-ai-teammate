import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parseCsv, parseExport, readExports, styleFigures, styleStats } from "../src/style.js";

test("a plain text export gives one message per block", () => {
  const messages = parseExport("notes.txt", "First message.\nStill the first.\n\nSecond message.\n\n\n# A heading\n\nThird one.");
  assert.deepEqual(messages, ["First message.\nStill the first.", "Second message.", "Third one."]);
});

test("a chat export keeps the chosen author only", () => {
  const content = [
    "[12/03/2025, 09:14] Florian: on fait simple, une seule offre",
    "[12/03/2025, 09:15] Sam: ok pour moi",
    "[12/03/2025, 09:16] Florian: et on en reparle lundi",
  ].join("\n");
  assert.deepEqual(parseExport("chat.txt", content, { author: "Florian" }), ["on fait simple, une seule offre", "et on en reparle lundi"]);
  assert.equal(parseExport("chat.txt", content).length, 3);
});

test("a saved e-mail loses its headers, and everything after the reply header", () => {
  const content = [
    "From: someone",
    "To: someone else",
    "Subject: the offer",
    "",
    "Yes to the simple version.",
    "",
    "Let us talk on Monday.",
    "",
    "On Tuesday, someone wrote:",
    "> an older message that is not the founder's",
    "and more of it",
  ].join("\n");
  assert.deepEqual(parseExport("mail.md", content), ["Yes to the simple version.", "Let us talk on Monday."]);
});

test("JSON and CSV exports are read by their text field, and filtered by author", () => {
  const json = JSON.stringify({
    messages: [
      { user: "Florian", text: "Short and clear." },
      { user: "Sam", text: "Not his." },
      { user: "Florian", body: "Another field name." },
    ],
  });
  assert.deepEqual(parseExport("export.json", json, { author: "florian" }), ["Short and clear.", "Another field name."]);

  const csv = 'author;text\nFlorian;"Two lines\nin one cell"\nSam;other\nFlorian;"He said ""fine"""';
  assert.deepEqual(parseExport("export.csv", csv, { author: "Florian" }), ["Two lines\nin one cell", 'He said "fine"']);
  assert.deepEqual(parseCsv("a,b\n1,2"), [
    ["a", "b"],
    ["1", "2"],
  ]);
});

test("a folder of exports is read recursively, and only the known extensions", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "exports-"));
  mkdirSync(path.join(dir, "mail"));
  writeFileSync(path.join(dir, "a.txt"), "One.\n\nTwo.");
  writeFileSync(path.join(dir, "mail", "b.md"), "Three.");
  writeFileSync(path.join(dir, "picture.bin"), "not text");
  writeFileSync(path.join(dir, ".hidden.txt"), "hidden");
  const { messages, files } = readExports(dir);
  assert.deepEqual(messages, ["One.", "Two.", "Three."]);
  assert.deepEqual(files, ["a.txt", path.join("mail", "b.md")]);
});

test("style figures are measured locally: length, questions, emoji, punctuation", () => {
  const messages = [
    "on fait simple, comme d'habitude",
    "On fait simple ?",
    "Parfait ! On fait simple et on avance.",
    "ok 👍",
    "Je regarde ça demain matin, merci.",
    "Pourquoi pas... mais qui s'en occupe ?",
  ];
  const stats = styleStats(messages);
  assert.equal(stats.messages, 6);
  assert.equal(stats.medianWords, 6);
  assert.equal(stats.questionShare, 0.33);
  assert.equal(stats.exclamationShare, 0.17);
  assert.equal(stats.emojiShare, 0.17);
  assert.equal(stats.lowercaseStartShare, 0.33);
  assert.equal(stats.noFinalStopShare, 0.33);
  assert.ok(stats.punctuationPer100Words.question > 0);
  assert.ok(stats.punctuationPer100Words.ellipsis > 0);
  // A turn of phrase needs three messages to be a habit.
  assert.deepEqual(
    stats.phrases.find((p) => p.text === "on fait simple"),
    { text: "on fait simple", count: 3 },
  );
});

test("a card keeps the figures and none of the words", () => {
  const figures = styleFigures(styleStats(["on fait simple", "on fait simple", "on fait simple"]));
  assert.deepEqual(Object.keys(figures).sort(), [
    "emojiShare",
    "exclamationShare",
    "lowercaseStartShare",
    "medianWords",
    "messages",
    "noFinalStopShare",
    "p90Words",
    "questionShare",
  ]);
  assert.ok(Object.values(figures).every((v) => typeof v === "number"));
});

test("no messages: figures are zero, nothing throws", () => {
  const stats = styleStats([]);
  assert.equal(stats.messages, 0);
  assert.equal(stats.medianWords, 0);
  assert.deepEqual(stats.phrases, []);
});
