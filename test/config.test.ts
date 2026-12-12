import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig, loadEnv, parseConfig } from "../src/config.js";
import { fakeToken } from "./helpers.js";

test("both example configs are valid and start in listen mode", () => {
  for (const file of ["config/agent.example.yaml", "config/agent.exemple.fr.yaml"]) {
    const config = loadConfig(file);
    assert.ok(config.agent.name.length > 0, file);
    assert.equal(config.behavior.mode, "listen", file);
    assert.equal(config.model.id, "claude-opus-5-5", file);
    assert.deepEqual(config.access.admins, [], file);
  }
});

test("only the agent's card is required", () => {
  const config = parseConfig({
    agent: { name: "LucIA", role: "r", whenToAsk: "w", character: "c", voice: "v" },
  });
  assert.equal(config.behavior.mode, "on");
  assert.equal(config.behavior.maxReplyChars, 900);
  assert.equal(config.budget.dailyUsd, 10);
  assert.equal(config.leader, undefined);
});

test("mistakes in the config are reported with their path", () => {
  assert.throws(
    () => parseConfig({ agent: { name: "LucIA", role: "r", whenToAsk: "w", character: "c", voice: "v" }, leader: { mbti: "XXXX" } }),
    /leader\.mbti/,
  );
  assert.throws(
    () => parseConfig({ agent: { name: "LucIA", role: "r", whenToAsk: "w", character: "c", voice: "v" }, access: { admins: ["bob"] } }),
    /access\.admins\.0/,
  );
  assert.throws(() => parseConfig({ agent: { name: "LucIA" } }), /agent\.role/);
  assert.throws(
    () => parseConfig({ agent: { name: "LucIA", role: "r", whenToAsk: "w", character: "c", voice: "v" }, behaviour: {} }),
    /Invalid agent config/,
  );
});

test("the environment is checked before anything starts", () => {
  assert.throws(() => loadEnv({}), /SLACK_BOT_TOKEN/);
  assert.throws(() => loadEnv({ SLACK_BOT_TOKEN: "nope", SLACK_APP_TOKEN: fakeToken("xapp-") }), /should start with "xoxb-"/);
  const env = loadEnv({ SLACK_BOT_TOKEN: fakeToken("xoxb-"), SLACK_APP_TOKEN: fakeToken("xapp-") });
  assert.equal(env.configFile, "config/agent.yaml");
  assert.equal(env.slackUserToken, undefined);
  assert.equal(env.logContent, false);
});
