import assert from "node:assert/strict";
import { test } from "node:test";
import { frameFor, isMbtiType, MBTI_TYPES, renderFrame } from "../src/mbti.js";

test("there are sixteen types and each yields a full frame", () => {
  assert.equal(MBTI_TYPES.length, 16);
  for (const type of MBTI_TYPES) {
    const frame = frameFor(type, "both");
    assert.ok(frame.summary.length > 20, type);
    assert.ok(frame.mirror.length >= 4, `${type} mirror`);
    assert.equal(frame.complement.length, 4, `${type} complement`);
  }
});

test("mode selects mirror rules, complement rules, or both", () => {
  assert.deepEqual(frameFor("ISTJ", "mirror").complement, []);
  assert.deepEqual(frameFor("ISTJ", "complement").mirror, []);
  assert.ok(frameFor("ISTJ", "both").mirror.length > 0);
});

test("the rendered frame never names a type, a letter code or the test", () => {
  for (const type of MBTI_TYPES) {
    const text = renderFrame(frameFor(type), "The person who leads this team");
    for (const other of MBTI_TYPES) assert.ok(!text.includes(other), `${type} frame mentions ${other}`);
    assert.ok(!/mbti|myers|briggs|personality type|introvert|extravert|extrovert/i.test(text), type);
  }
});

test("opposite types get different rules", () => {
  const a = frameFor("INTJ");
  const b = frameFor("ESFP");
  assert.equal(a.mirror.filter((rule) => b.mirror.includes(rule)).length, 0);
});

test("isMbtiType accepts only the sixteen codes", () => {
  assert.ok(isMbtiType("ENFP"));
  assert.ok(!isMbtiType("ABCD"));
  assert.ok(!isMbtiType("enfp"));
});
