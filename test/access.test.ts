import assert from "node:assert/strict";
import { test } from "node:test";
import { Approvals } from "../src/approvals.js";
import { Memory, type Note } from "../src/memory.js";
import { SlackDirectory, Visibility } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { buildTools, resolvePolicy, TOOL_DEFAULTS, type ToolContext } from "../src/tools.js";
import { fakeSlack, makeConfig, type FakeSlackOptions } from "./helpers.js";

const world: FakeSlackOptions = {
  conversations: {
    C0PUBLIC000: { id: "C0PUBLIC000", name: "general", is_channel: true },
    G0PRIVATE00: { id: "G0PRIVATE00", name: "board", is_private: true },
    D0ALICE0000: { id: "D0ALICE0000", is_im: true, user: "U0ALICE0000" },
    C0SHARED000: { id: "C0SHARED000", name: "partner", is_channel: true, is_ext_shared: true },
  },
  members: { G0PRIVATE00: ["U0ALICE0000"] },
};

const visibility = (options = { denyChannels: [] as string[], allowSharedChannels: false }) => {
  const { client } = fakeSlack(world);
  return new Visibility(new SlackDirectory(client, "https://example.slack.com/"), options);
};

test("anyone can read a public channel", async () => {
  assert.equal((await visibility().check("C0PUBLIC000", "U0BOB000000")).ok, true);
});

test("a private channel is visible to its members only", async () => {
  const v = visibility();
  assert.equal((await v.check("G0PRIVATE00", "U0ALICE0000")).ok, true);
  assert.equal((await v.check("G0PRIVATE00", "U0BOB000000")).ok, false);
});

test("a direct conversation is visible to its owner only", async () => {
  const v = visibility();
  assert.equal((await v.check("D0ALICE0000", "U0ALICE0000")).ok, true);
  assert.equal((await v.check("D0ALICE0000", "U0BOB000000")).ok, false);
});

test("denied and externally shared channels are closed to everyone", async () => {
  assert.equal((await visibility({ denyChannels: ["C0PUBLIC000"], allowSharedChannels: false }).check("C0PUBLIC000", "U0ALICE0000")).ok, false);
  assert.equal((await visibility().check("C0SHARED000", "U0ALICE0000")).ok, false);
  assert.equal((await visibility({ denyChannels: [], allowSharedChannels: true }).check("C0SHARED000", "U0ALICE0000")).ok, true);
});

test("policy overrides are merged over the defaults", () => {
  assert.deepEqual(resolvePolicy("slack_post_message", {}), TOOL_DEFAULTS.slack_post_message);
  assert.deepEqual(resolvePolicy("slack_post_message", { slack_post_message: { audience: "everyone", approval: "admin" } }), {
    enabled: true,
    audience: "everyone",
    approval: "admin",
  });
  assert.throws(() => resolvePolicy("nope", {}));
});

test("every write to Slack on someone's behalf waits for a go-ahead by default", () => {
  for (const name of ["slack_post_message", "slack_send_dm", "slack_schedule_reminder"]) {
    assert.notEqual(TOOL_DEFAULTS[name]!.approval, "auto", name);
  }
});

function context(overrides: Partial<ToolContext> = {}): ToolContext {
  const { client } = fakeSlack(world);
  const dir = new SlackDirectory(client, "https://example.slack.com/");
  const config = overrides.config ?? makeConfig();
  return {
    config,
    slack: client,
    botToken: "test",
    dir,
    visibility: new Visibility(dir, { denyChannels: [], allowSharedChannels: false }),
    memory: new Memory(new MemoryStore<Note[]>(() => [])),
    approvals: new Approvals(client, config.messages),
    botUserId: "U0BOT000000",
    requester: { id: "U0BOB000000", isAdmin: false },
    conversation: { id: "C0PUBLIC000", type: "public_channel" },
    live: true,
    ...overrides,
  };
}

test("a member gets the reading tools, not the admin ones", () => {
  const { names } = buildTools(context());
  assert.ok(names.includes("slack_read_channel"));
  assert.ok(names.includes("memory_save"));
  assert.ok(names.includes("web_search"));
  assert.ok(!names.includes("slack_post_message"));
  assert.ok(!names.includes("slack_send_dm"));
  assert.ok(!names.includes("slack_search"));
  assert.ok(!names.includes("http_get"));
});

test("an admin also gets the writing tools", () => {
  const { names } = buildTools(context({ requester: { id: "U0ALICE0000", isAdmin: true } }));
  assert.ok(names.includes("slack_post_message"));
  assert.ok(names.includes("slack_send_dm"));
});

test("search is offered only to the owner of the user token", () => {
  const { client } = fakeSlack();
  const asOwner = buildTools(context({ userSlack: client, userTokenOwner: "U0BOB000000" }));
  const asOther = buildTools(context({ userSlack: client, userTokenOwner: "U0ALICE0000" }));
  assert.ok(asOwner.names.includes("slack_search"));
  assert.ok(!asOther.names.includes("slack_search"));
});

test("config can disable a tool, close the web, and open http_get to admins", () => {
  const config = makeConfig({
    access: { web: false, tools: { memory_save: { enabled: false } }, http: [{ host: "api.example.com" }] },
  });
  const member = buildTools(context({ config }));
  assert.ok(!member.names.includes("memory_save"));
  assert.ok(!member.names.includes("web_search"));
  assert.ok(!member.names.includes("http_get"));
  const admin = buildTools(context({ config, requester: { id: "U0ALICE0000", isAdmin: true } }));
  assert.ok(admin.names.includes("http_get"));
});

test("MCP servers go to their audience, and never in listen mode", () => {
  const config = makeConfig({ access: { mcpServers: [{ name: "crm", url: "https://mcp.example.com/mcp" }] } });
  const admin = { id: "U0ALICE0000", isAdmin: true };
  assert.equal(buildTools(context({ config })).mcpServers.length, 0);
  assert.equal(buildTools(context({ config, requester: admin })).mcpServers.length, 1);
  assert.equal(buildTools(context({ config, requester: admin, live: false })).mcpServers.length, 0);
});
