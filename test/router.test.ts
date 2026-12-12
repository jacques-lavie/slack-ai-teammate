import assert from "node:assert/strict";
import { test } from "node:test";
import { route, threadKey, type IncomingMessage, type RouteContext } from "../src/router.js";

const BOT = "U0BOT000000";
const ctx = (overrides: Partial<RouteContext> = {}): RouteContext => ({
  botUserId: BOT,
  denyChannels: [],
  ambientChannels: [],
  followThreads: true,
  hasSpokenIn: () => false,
  ...overrides,
});
const msg = (overrides: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: "C0123ABCDEF",
  channelType: "channel",
  user: "U0123ABCDEF",
  text: "hello",
  ts: "1700000000.000100",
  ...overrides,
});

test("silence is the default", () => {
  assert.deepEqual(route(msg(), ctx()), { kind: "ignore", reason: "not addressed" });
});

test("a mention and a direct message are always for the agent", () => {
  assert.equal(route(msg({ text: `<@${BOT}> hello` }), ctx()).kind, "mention");
  assert.equal(route(msg({ channel: "D0123ABCDEF", channelType: "im" }), ctx()).kind, "dm");
});

test("bots, its own messages, edits and empty messages are ignored", () => {
  assert.equal(route(msg({ botId: "B01" }), ctx()).kind, "ignore");
  assert.equal(route(msg({ user: BOT }), ctx()).kind, "ignore");
  assert.equal(route(msg({ subtype: "message_changed" }), ctx()).kind, "ignore");
  assert.equal(route(msg({ text: "  " }), ctx()).kind, "ignore");
  assert.equal(route(msg({ user: undefined }), ctx()).kind, "ignore");
});

test("a denied channel is ignored even when the agent is mentioned", () => {
  const r = route(msg({ text: `<@${BOT}> hi` }), ctx({ denyChannels: ["C0123ABCDEF"] }));
  assert.deepEqual(r, { kind: "ignore", reason: "denied channel" });
});

test("it follows a thread it already spoke in, unless told not to", () => {
  const m = msg({ threadTs: "1700000000.000001" });
  const spoke = (key: string) => key === threadKey("C0123ABCDEF", "1700000000.000001");
  assert.equal(route(m, ctx({ hasSpokenIn: spoke })).kind, "thread_follow");
  assert.equal(route(m, ctx({ hasSpokenIn: spoke, followThreads: false })).kind, "ignore");
});

test("unprompted replies need an opted-in public channel", () => {
  assert.equal(route(msg(), ctx({ ambientChannels: ["C0123ABCDEF"] })).kind, "ambient");
  assert.equal(route(msg(), ctx({ ambientChannels: ["*"] })).kind, "ambient");
  assert.equal(route(msg({ channelType: "group" }), ctx({ ambientChannels: ["*"] })).kind, "ignore");
});

test("a message with only a file is still a message", () => {
  assert.equal(route(msg({ text: "", channelType: "im", files: [{ id: "F01" }] }), ctx()).kind, "dm");
});
