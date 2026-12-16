import assert from "node:assert/strict";
import { test } from "node:test";
import { clampReply, parseDecision, RateCap, toSlackMrkdwn } from "../src/humanize.js";

test("parseDecision reads the silence marker", () => {
  assert.deepEqual(parseDecision("[[silent]]"), { silent: true, confidence: undefined, text: "" });
  assert.equal(parseDecision("  [[ SILENT ]] ").silent, true);
});

test("parseDecision reads and strips the confidence marker", () => {
  const d = parseDecision("[[confidence:85]] The deadline moved to Friday.");
  assert.deepEqual(d, { silent: false, confidence: 85, text: "The deadline moved to Friday." });
  assert.equal(parseDecision("[[confidence: 250]] x").confidence, 100);
});

test("parseDecision leaves an ordinary reply alone", () => {
  assert.deepEqual(parseDecision("Done."), { silent: false, confidence: undefined, text: "Done." });
  assert.deepEqual(parseDecision("  "), { silent: false, confidence: undefined, text: "" });
});

test("clampReply keeps short text and cuts long text at a sentence end", () => {
  assert.equal(clampReply("Short.", 100), "Short.");
  const long = "First sentence is here. Second sentence follows it. Third one is cut somewhere in the middle of it.";
  const cut = clampReply(long, 60);
  assert.equal(cut, "First sentence is here. Second sentence follows it.");
  assert.ok(cut.length <= 60);
});

test("clampReply falls back to a word boundary with an ellipsis", () => {
  const cut = clampReply("word ".repeat(100).trim(), 42);
  assert.ok(cut.endsWith("…"));
  assert.ok(cut.length <= 43);
  assert.ok(!cut.includes("wor…"));
});

test("toSlackMrkdwn converts the Markdown habits that slip through", () => {
  assert.equal(toSlackMrkdwn("**Bold** and __also__"), "*Bold* and *also*");
  assert.equal(toSlackMrkdwn("See [the doc](https://example.com/a)."), "See <https://example.com/a|the doc>.");
  assert.equal(toSlackMrkdwn("## Title\n- one\n- two"), "*Title*\n• one\n• two");
});

test("toSlackMrkdwn leaves code untouched", () => {
  assert.equal(toSlackMrkdwn("Run `a ** b` now"), "Run `a ** b` now");
  assert.equal(toSlackMrkdwn("```\n**x**\n- y\n```"), "```\n**x**\n- y\n```");
});

test("RateCap counts hits inside its window only", () => {
  let now = 0;
  const cap = new RateCap(1000, () => now);
  cap.hit("a");
  cap.hit("a");
  assert.equal(cap.count("a"), 2);
  assert.equal(cap.count("b"), 0);
  now = 1500;
  assert.equal(cap.count("a"), 0);
});

test("clampReply never cuts on a title: \"M. Pasteur\" is not the end of a sentence", () => {
  const text = "Je le tiens pour acquis. M. Pasteur dira le reste et il le dira mieux que moi, à sa manière.";
  assert.equal(clampReply(text, 40), "Je le tiens pour acquis.");
  assert.equal(clampReply("It will show in time. Ask Dr. Jung about the rest of it, he knows.", 34), "It will show in time.");
});

