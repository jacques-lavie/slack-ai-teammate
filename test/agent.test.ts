import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner } from "../src/agent.js";
import { Approvals } from "../src/approvals.js";
import { Memory, type Note } from "../src/memory.js";
import { SlackDirectory, Visibility } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { buildTools } from "../src/tools.js";
import { fakeSlack, makeConfig } from "./helpers.js";

interface Seen {
  url: string;
  headers: IncomingHttpHeaders;
  body: Record<string, any>;
}

/** A local stand-in for the Messages API: replies with the queued messages, in order. */
async function fakeApi(replies: Record<string, unknown>[]) {
  const seen: Seen[] = [];
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      seen.push({ url: req.url ?? "", headers: req.headers, body: JSON.parse(raw) });
      const reply = replies[seen.length - 1] ?? replies.at(-1)!;
      res.writeHead(200, { "content-type": "application/json", "request-id": `req_${seen.length}` });
      res.end(JSON.stringify(reply));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const client = new Anthropic({ apiKey: "test-key", baseURL: `http://127.0.0.1:${port}`, maxRetries: 0 });
  return { client, seen, close: () => new Promise((resolve) => server.close(resolve)) };
}

const message = (content: unknown[], stop_reason: string, usage: Record<string, number>) => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content,
  stop_reason,
  stop_sequence: null,
  usage: { cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...usage },
});

function toolbox(config = makeConfig(), live = true) {
  const { client } = fakeSlack();
  const dir = new SlackDirectory(client, "https://example.slack.com/");
  const store = new MemoryStore<Note[]>(() => []);
  const tools = buildTools({
    config,
    slack: client,
    botToken: "test",
    dir,
    visibility: new Visibility(dir, { denyChannels: [], allowSharedChannels: false }),
    memory: new Memory(store),
    approvals: new Approvals(client, config.messages),
    botUserId: "U0BOT000000",
    requester: { id: "U0ALICE0000", isAdmin: false },
    conversation: { id: "C0123ABCDEF", type: "public_channel" },
    live,
  });
  return { tools, store };
}

test("the runner sends the expected request, runs the tool the model calls, and adds up usage", async () => {
  const api = await fakeApi([
    message(
      [{ type: "tool_use", id: "toolu_1", name: "memory_save", input: { text: "Invoices are approved on Fridays.", topic: "invoices" } }],
      "tool_use",
      { input_tokens: 900, output_tokens: 40, cache_creation_input_tokens: 500 },
    ),
    message([{ type: "text", text: "Noted." }], "end_turn", { input_tokens: 100, output_tokens: 10, cache_read_input_tokens: 1400 }),
  ]);
  try {
    const config = makeConfig();
    const { tools, store } = toolbox(config);
    const result = await createAgentRunner(api.client)({
      config,
      system: "SYSTEM PROMPT",
      content: [{ type: "text", text: "Remember that invoices are approved on Fridays." }],
      toolbox: tools,
    });

    assert.equal(result.text, "Noted.");
    assert.equal(result.iterations, 2);
    assert.deepEqual(result.usage, { input: 1000, output: 50, cacheRead: 1400, cacheWrite: 500, webSearches: 0 });

    // The tool really ran, with the note attributed to the person asking.
    const notes = store.read();
    assert.equal(notes.length, 1);
    assert.equal(notes[0]!.text, "Invoices are approved on Fridays.");
    assert.equal(notes[0]!.author, "U0ALICE0000");
    assert.equal(notes[0]!.scope, "workspace");

    assert.equal(api.seen.length, 2);
    const [first, second] = api.seen as [Seen, Seen];
    assert.match(first.url, /^\/v1\/messages/);
    assert.match(String(first.headers["anthropic-beta"]), /server-side-fallback-2026-07-01/);
    assert.equal(first.body.model, "claude-opus-5-5");
    assert.equal(first.body.fallbacks, "default");
    assert.deepEqual(first.body.output_config, { effort: "medium" });
    assert.deepEqual(first.body.system, [{ type: "text", text: "SYSTEM PROMPT", cache_control: { type: "ephemeral" } }]);
    assert.deepEqual(first.body.cache_control, { type: "ephemeral" });
    assert.equal(first.body.thread, undefined, "no thread field is sent");
    assert.equal(first.body.thinking, undefined, "thinking is left to the model's default");
    assert.equal(first.body.mcp_servers, undefined);

    const names = first.body.tools.map((t: { name: string }) => t.name);
    assert.ok(names.includes("memory_save") && names.includes("slack_read_channel") && names.includes("web_search"));
    const memorySave = first.body.tools.find((t: { name: string }) => t.name === "memory_save");
    assert.equal(memorySave.input_schema.type, "object");
    assert.deepEqual(memorySave.input_schema.required, ["text"]);
    assert.equal(first.body.tools.find((t: { name: string }) => t.name === "web_search").type, "web_search_20260318");

    // The second request carries the tool's result back to the model.
    const toolResult = second.body.messages.at(-1).content.find((b: { type: string }) => b.type === "tool_result");
    assert.equal(toolResult.tool_use_id, "toolu_1");
    assert.match(JSON.stringify(toolResult.content), /saved/);
  } finally {
    await api.close();
  }
});

test("fallbacks can be switched off, and a refusal becomes the fixed sentence", async () => {
  const api = await fakeApi([message([], "refusal", { input_tokens: 10, output_tokens: 0 })]);
  try {
    const config = makeConfig({ model: { fallbacks: "off" } });
    const result = await createAgentRunner(api.client)({
      config,
      system: "S",
      content: [{ type: "text", text: "hello" }],
      toolbox: toolbox(config).tools,
    });
    assert.equal(result.text, config.messages.refused);
    assert.equal(result.stopReason, "refusal");
    assert.equal(api.seen[0]!.body.fallbacks, undefined);
    assert.ok(!String(api.seen[0]!.headers["anthropic-beta"] ?? "").includes("server-side-fallback"));
  } finally {
    await api.close();
  }
});

test("MCP servers are declared with their beta, and a failing tool reports instead of throwing", async () => {
  const api = await fakeApi([
    message([{ type: "tool_use", id: "toolu_2", name: "slack_read_channel", input: { channel: "G0NOTMEMBER" } }], "tool_use", {
      input_tokens: 10,
      output_tokens: 5,
    }),
    message([{ type: "text", text: "I cannot read that conversation." }], "end_turn", { input_tokens: 10, output_tokens: 5 }),
  ]);
  try {
    process.env.TEST_MCP_TOKEN = "placeholder";
    const config = makeConfig({
      access: { mcpServers: [{ name: "crm", url: "https://mcp.example.com/mcp", tokenEnv: "TEST_MCP_TOKEN", audience: "everyone" }] },
    });
    const { client } = fakeSlack({ conversations: { G0NOTMEMBER: { id: "G0NOTMEMBER", name: "board", is_private: true } } });
    const dir = new SlackDirectory(client, "https://example.slack.com/");
    const tools = buildTools({
      config,
      slack: client,
      botToken: "test",
      dir,
      visibility: new Visibility(dir, { denyChannels: [], allowSharedChannels: false }),
      memory: new Memory(new MemoryStore<Note[]>(() => [])),
      approvals: new Approvals(client, config.messages),
      botUserId: "U0BOT000000",
      requester: { id: "U0BOB000000", isAdmin: false },
      conversation: { id: "C0123ABCDEF", type: "public_channel" },
      live: true,
    });
    const result = await createAgentRunner(api.client)({ config, system: "S", content: [{ type: "text", text: "read it" }], toolbox: tools });
    assert.equal(result.text, "I cannot read that conversation.");

    const [first, second] = api.seen as [Seen, Seen];
    assert.match(String(first.headers["anthropic-beta"]), /mcp-client-2025-11-20/);
    assert.deepEqual(first.body.mcp_servers, [
      { type: "url", name: "crm", url: "https://mcp.example.com/mcp", authorization_token: "placeholder" },
    ]);
    assert.ok(first.body.tools.some((t: { type?: string; mcp_server_name?: string }) => t.type === "mcp_toolset" && t.mcp_server_name === "crm"));
    const toolResult = second.body.messages.at(-1).content.find((b: { type: string }) => b.type === "tool_result");
    assert.match(JSON.stringify(toolResult.content), /not a member of this private conversation/);
  } finally {
    delete process.env.TEST_MCP_TOKEN;
    await api.close();
  }
});
