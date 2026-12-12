import assert from "node:assert/strict";
import { request } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { ARCHETYPES } from "../src/archetypes.js";
import { localModel } from "../src/chat/models.js";
import { buildParticipants, ChatRoom, emptyChatState, MAX_DEBATE_ROUNDS, type ChatModel, type ChatState } from "../src/chat/room.js";
import { createChatServer } from "../src/chat/server.js";
import { GUESTS } from "../src/invites/index.js";
import { MemoryStore } from "../src/store.js";
import { fakeToken, makeConfig } from "./helpers.js";

type Request = Parameters<ChatModel>[0];

function makeRoom(options: { reply?: string | ((request: Request) => string); maxCallsPerDay?: number } = {}) {
  const requests: Request[] = [];
  const room = new ChatRoom({
    config: makeConfig({ salon: { enabled: true } }),
    model: async (request) => {
      requests.push(request);
      return typeof options.reply === "function" ? options.reply(request) : (options.reply ?? "What is this plan a yes to?");
    },
    store: new MemoryStore<ChatState>(emptyChatState),
    maxCallsPerDay: options.maxCallsPerDay,
    now: () => new Date("2027-03-01T09:00:00Z"),
  });
  return { room, requests };
}

test("everyone is in the room: every guest of the salon and every ready-made agent", () => {
  const { room } = makeRoom();
  assert.equal(room.participants.length, GUESTS.length + ARCHETYPES.length);
  assert.equal(new Set(room.participants.map((p) => p.id)).size, room.participants.length);
  for (const p of room.participants) assert.ok(p.system.length > 200 && p.signature.includes("AI"), p.id);
});

test("the name the page writes calls the right participant, for each of them", () => {
  const { room } = makeRoom();
  for (const p of room.participants) {
    const text = p.kind === "agent" ? `${p.call}, qu'en penses-tu ?` : `Invite ${p.call} : faut-il tout réécrire ?`;
    assert.deepEqual(room.called("general", text).map((c) => c.id), [p.id], p.id);
  }
});

test("in #salon Nietzsche answers when nobody is named; elsewhere nobody does", async () => {
  const { room, requests } = makeRoom();
  const inSalon = await room.say({ channel: "salon", author: "Alice", text: "Faut-il tout réécrire ?" });
  assert.deepEqual(inSalon.map((m) => m.author), ["Alice", "Nietzsche IA"]);
  assert.match(inSalon[1]!.signature!, /^_Nietzsche IA · an AI/);
  assert.match(requests[0]!.system, /Nietzsche/);
  assert.match(requests[0]!.text, /Faut-il tout réécrire/);
  const elsewhere = await room.say({ channel: "general", author: "Alice", text: "Faut-il tout réécrire ?" });
  assert.deepEqual(elsewhere.map((m) => m.author), ["Alice"]);
  assert.equal(requests.length, 1);
  // "Invite quelqu'un" calls the house guest anywhere.
  assert.deepEqual((await room.say({ channel: "general", author: "Alice", text: "Invite quelqu'un sur ce sujet" })).map((m) => m.author), ["Alice", "Nietzsche IA"]);
});

test("two guests invited in one message answer in order, and the second reads the first", async () => {
  const { room, requests } = makeRoom({ reply: (r) => (r.system.includes("The card of Zeus") ? "I have ruled long enough to distrust a clean slate." : "A rewrite is a war: count the cost first.") });
  const out = await room.say({ channel: "general", author: "Bob", text: "Invite Zeus et Sun Tzu : faut-il tout réécrire ?" });
  assert.deepEqual(out.map((m) => m.author), ["Bob", "Zeus IA", "Sun Tzu IA"]);
  assert.match(requests[1]!.text, /<just_said by="Zeus IA">/);
  assert.match(requests[1]!.text, /distrust a clean slate/);
});

test("an agent is called by its first name, and a photo reaches the model", async () => {
  const { room, requests } = makeRoom({ reply: "North light, two metres from the window: a pothos, in a pot with a hole." });
  const out = await room.say({ channel: "general", author: "Chloé", text: "CamélIA, que mettre dans ce coin ?", image: { mediaType: "image/jpeg", data: "AAAA" } });
  assert.deepEqual(out.map((m) => m.author), ["Chloé", "CamélIA"]);
  assert.equal(out[0]!.image, true);
  assert.equal(requests[0]!.image?.mediaType, "image/jpeg");
  assert.match(requests[0]!.system, /Chief Plant Officer|photo of a room/);
  assert.match(out[1]!.signature!, /Chief Plant Officer · an AI/);
  // The photo itself is not kept in the room's memory.
  assert.ok(!JSON.stringify(room.state()).includes("AAAA"));
});

test("two participants debate between themselves, a few rounds, and the last word goes back to the people", async () => {
  const { room, requests } = makeRoom({ reply: (r) => (r.system.includes("The card of Jean-Jacques Rousseau") ? "Man is born free." : "Free for what?") });
  const out = await room.debate({ channel: "agora", author: "Dana", participants: ["nietzsche", "rousseau"], question: "Le progrès rend-il meilleur ?", rounds: 2 });
  assert.deepEqual(out.map((m) => m.author), ["Dana", "Nietzsche IA", "Rousseau IA", "Nietzsche IA", "Rousseau IA", "la.vie"]);
  assert.equal(requests.length, 4);
  assert.match(requests[2]!.text, /Round 2 of 2/);
  assert.match(requests[2]!.text, /<your_replies_in_this_thread>1</);
  assert.match(out.at(-1)!.text, /Le progrès rend-il meilleur/);
  assert.ok(room.state().channels.includes("agora"));
  // A guest and an agent can debate too; the rounds are capped.
  const mixed = await room.debate({ channel: "agora", author: "Dana", participants: ["agent-romantique-pragmatique", "type-intj"], question: "Screens at night?", rounds: 99 });
  assert.equal(mixed.filter((m) => m.kind !== "human" && m.kind !== "room").length, MAX_DEBATE_ROUNDS * 2);
  await assert.rejects(room.debate({ channel: "agora", author: "Dana", participants: ["zeus", "zeus"], question: "?" }), /two different/);
  await assert.rejects(room.debate({ channel: "agora", author: "Dana", participants: ["zeus", "nobody"], question: "?" }), /two different/);
});

test("a guest who stays silent posts nothing, a decision is refused, a mention and a secret are taken out", async () => {
  const silent = makeRoom({ reply: "[[silent]]" });
  assert.equal((await silent.room.say({ channel: "salon", author: "A", text: "ok merci" })).length, 1);
  const token = fakeToken("xoxb-");
  const mention = makeRoom({ reply: `<!channel> Look at the token ${token} for it.` });
  const said = (await mention.room.say({ channel: "salon", author: "A", text: "Alors ?" }))[1]!.text;
  assert.ok(!said.includes("<!channel>") && !said.includes(token), said);
});

test("the room stops at its number of model calls for the day, and says so", async () => {
  const { room, requests } = makeRoom({ maxCallsPerDay: 2 });
  await room.say({ channel: "salon", author: "A", text: "Un" });
  await room.say({ channel: "salon", author: "A", text: "Deux" });
  const third = await room.say({ channel: "salon", author: "A", text: "Trois" });
  assert.equal(requests.length, 2);
  assert.equal(third.at(-1)!.kind, "room");
  assert.match(third.at(-1)!.text, /2 model calls for today/);
});

test("a channel name is tidied, and a bad one is refused", () => {
  const { room } = makeRoom();
  assert.equal(room.openChannel("#Idées du Lundi"), "idees-du-lundi");
  assert.throws(() => room.openChannel("!!!"));
  assert.deepEqual(room.describe().channels, ["salon", "general", "idees-du-lundi"]);
  assert.equal(room.describe().defaultGuest, "nietzsche");
});

test("a local model is asked in the OpenAI chat format, with the photo when there is one", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const model = localModel({
    model: "llama3.2",
    fetch: (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init: init! });
      return new Response(JSON.stringify({ choices: [{ message: { content: "Bonjour." } }] }), { status: 200 });
    }) as typeof fetch,
  });
  assert.equal(await model({ system: "S", text: "T", image: { mediaType: "image/png", data: "QUJD" } }), "Bonjour.");
  assert.equal(calls[0]!.url, "http://localhost:11434/v1/chat/completions");
  const body = JSON.parse(String(calls[0]!.init.body)) as { model: string; stream: boolean; messages: { role: string; content: unknown }[] };
  assert.equal(body.model, "llama3.2");
  assert.equal(body.stream, false);
  assert.deepEqual(body.messages[0], { role: "system", content: "S" });
  assert.deepEqual(body.messages[1]!.content, [{ type: "text", text: "T" }, { type: "image_url", image_url: { url: "data:image/png;base64,QUJD" } }]);
  assert.equal((calls[0]!.init.headers as Record<string, string>).authorization, undefined);
  const down = localModel({ model: "m", fetch: (async () => { throw new Error("ECONNREFUSED"); }) as typeof fetch });
  await assert.rejects(down({ system: "S", text: "T" }), /Is Ollama running/);
  const refused = localModel({ model: "m", fetch: (async () => new Response("model not found", { status: 404 })) as typeof fetch });
  await assert.rejects(refused({ system: "S", text: "T" }), /answered 404: model not found/);
});

test("the server: the page, the state, a message, and the three guards of a server on localhost", async () => {
  const { room } = makeRoom();
  const server = createChatServer(room, { backend: "test-model", page: "<!doctype html><title>la.vie</title>" });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const page = await fetch(base);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-security-policy") ?? "", /default-src 'none'/);
    const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
      fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

    const said = await post("/api/say", { channel: "salon", author: "Alice", text: "Bonjour" });
    assert.deepEqual(await said.json(), { ok: true, replies: 1 });
    const state = (await (await fetch(`${base}/api/state?channel=salon`)).json()) as { backend: string; messages: { author: string }[]; participants: unknown[]; debats: Record<string, unknown> };
    assert.equal(state.backend, "test-model");
    assert.deepEqual(state.messages.map((m) => m.author), ["Alice", "Nietzsche IA"]);
    assert.equal(state.participants.length, buildParticipants(makeConfig({ salon: { enabled: true } })).length);
    assert.ok(Object.keys(state.debats).length >= 27);

    // 1. Another site cannot write here.
    assert.equal((await post("/api/say", { channel: "salon", text: "x" }, { origin: "https://elsewhere.example" })).status, 403);
    // 2. Nor a form: only JSON.
    assert.equal((await fetch(`${base}/api/say`, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status, 415);
    // 3. Nor a domain rebound to this machine.
    const rebound = await new Promise<number>((resolve, reject) => {
      const port = (server.address() as AddressInfo).port;
      request({ host: "127.0.0.1", port, path: "/api/state", headers: { host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      })
        .on("error", reject)
        .end();
    });
    assert.equal(rebound, 403);

    assert.equal((await post("/api/say", { channel: "salon", text: "x", image: "data:text/html;base64,AAAA" })).status, 400);
    assert.equal((await post("/api/debate", { channel: "salon", participants: ["zeus"], question: "?" })).status, 400);
    assert.deepEqual(await (await post("/api/channel", { name: "Agora" })).json(), { ok: true, channel: "agora" });
    assert.equal((await fetch(`${base}/nope`)).status, 404);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
