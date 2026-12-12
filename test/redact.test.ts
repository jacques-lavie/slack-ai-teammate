import assert from "node:assert/strict";
import { test } from "node:test";
import { containsSecret, REDACTED, redactSecrets } from "../src/redact.js";
import { fakeToken } from "./helpers.js";

test("credential-shaped strings are replaced", () => {
  const samples = [
    fakeToken("xoxb-"),
    fakeToken("xoxp-"),
    fakeToken("xapp-"),
    fakeToken("sk-ant-"),
    fakeToken("ghp_", 36),
    `AKIA${"A".repeat(16)}`,
    `Bearer ${fakeToken("", 32)}`,
    `-----BEGIN PRIVATE KEY-----\n${fakeToken("", 64)}\n-----END PRIVATE KEY-----`,
  ];
  for (const secret of samples) {
    const out = redactSecrets(`here it is: ${secret} ok`);
    assert.ok(out.includes(REDACTED), secret.slice(0, 8));
    assert.ok(!out.includes(secret), secret.slice(0, 8));
    assert.ok(containsSecret(secret));
  }
});

test("ordinary text is left alone", () => {
  const text = "The task-force met at 10:30, see <https://example.com/x|the notes>. Budget: 12 000 €.";
  assert.equal(redactSecrets(text), text);
  assert.ok(!containsSecret(text));
});
