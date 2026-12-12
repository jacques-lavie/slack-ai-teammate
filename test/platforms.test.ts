import assert from "node:assert/strict";
import { generateKeyPairSync, sign as signWith } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createServer, type IncomingMessage as HttpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { emptyUsage } from "../src/budget.js";
import type { Config } from "../src/config.js";
import { channelIdFor, IdMap, newIdTable, slackFacade, slackToMarkdown, toIncoming, userIdFor, type ChatDriver, type PlatformMessage } from "../src/platforms/bridge.js";
import { MattermostDriver, type SocketLike } from "../src/platforms/mattermost.js";
import { runOn } from "../src/platforms/run.js";
import { readText, splitConversation, TeamsDriver, type Activity } from "../src/platforms/teams.js";
import { readableAsText, slackErrorCode, type RawMessage } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { makeConfig } from "./helpers.js";

const newIds = () => new IdMap(new MemoryStore(newIdTable));

async function waitFor(condition: () => boolean, what: string, ms = 3000): Promise<void> {
  const until = Date.now() + ms;
  while (!condition()) {
    if (Date.now() > until) assert.fail(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

interface Hit {
  method: string;
  path: string;
  auth?: string;
  body: unknown;
}

/** A local HTTP server that records what it is asked and answers from a table of routes. */
async function fakeServer(
  routes: (hit: Hit) => { status?: number; json?: unknown; bytes?: Buffer; type?: string } | undefined,
): Promise<{ url: string; hits: Hit[]; close: () => Promise<void> }> {
  const hits: Hit[] = [];
  const read = (req: HttpRequest) =>
    new Promise<string>((resolve) => {
      let data = "";
      req.on("data", (chunk: Buffer) => (data += chunk.toString("utf8")));
      req.on("end", () => resolve(data));
    });
  const server: Server = createServer((req, res) => {
    void read(req).then((raw) => {
      let body: unknown = raw;
      try {
        body = raw ? JSON.parse(raw) : undefined;
      } catch {
        // a form: keep the text
      }
      const hit: Hit = { method: req.method ?? "", path: req.url ?? "", auth: req.headers.authorization, body };
      hits.push(hit);
      const answer = routes(hit);
      if (answer?.bytes) {
        res.writeHead(answer.status ?? 200, { "Content-Type": answer.type ?? "application/octet-stream" });
        res.end(answer.bytes);
        return;
      }
      res.writeHead(answer?.status ?? (answer ? 200 : 404), { "Content-Type": "application/json" });
      res.end(JSON.stringify(answer?.json ?? {}));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, hits, close: () => new Promise((resolve) => server.close(() => resolve())) };
}

function fakeAgent(reply: string | ((input: AgentInput) => string)) {
  const inputs: AgentInput[] = [];
  const runAgent = async (input: AgentInput): Promise<AgentResult> => {
    inputs.push(input);
    return { text: typeof reply === "function" ? reply(input) : reply, usage: { ...emptyUsage(), input: 1000, output: 100 }, stopReason: "end_turn", iterations: 1 };
  };
  return { inputs, runAgent };
}

const dataDir = () => mkdtempSync(path.join(tmpdir(), "platforms-"));
const quiet = () => undefined;

// ---------------------------------------------------------------- identifiers and text

test("a platform's IDs become Slack-shaped ones, always the same, and come back", () => {
  const ids = newIds();
  const user = ids.user("x7qk3m9p4tbd8fj5wzr1ah6yoe");
  assert.match(user, /^U[A-Z0-9]{16}$/);
  assert.equal(user, userIdFor("x7qk3m9p4tbd8fj5wzr1ah6yoe"));
  assert.equal(ids.native(user), "x7qk3m9p4tbd8fj5wzr1ah6yoe");
  assert.match(ids.channel("19:abc@thread.tacv2", "public"), /^C[A-Z0-9]{16}$/);
  assert.match(channelIdFor("a:1personal", "dm"), /^D/);
  assert.match(channelIdFor("priv", "private"), /^G/);
  // A conversation keeps the ID it was first given, whatever kind it is later called.
  assert.equal(ids.channel("19:abc@thread.tacv2", "private"), ids.channel("19:abc@thread.tacv2", "public"));
  assert.equal(ids.native("UNKNOWN0000000000"), undefined);
  // The config accepts them as they are.
  makeConfig({ access: { admins: [user], denyChannels: [channelIdFor("19:abc@thread.tacv2", "public")] } });
});

test("a message gets a ts that reads like Slack's, unique in its conversation", () => {
  const ids = newIds();
  const first = ids.ts("C1", "post-a", 1_700_000_000_123);
  assert.equal(first, "1700000000.123000");
  assert.equal(ids.ts("C1", "post-a", 1_700_000_000_123), first);
  assert.equal(ids.ts("C1", "post-b", 1_700_000_000_123), "1700000000.123001");
  assert.equal(ids.ts("C2", "post-c", 1_700_000_000_123), "1700000000.123000");
  assert.equal(ids.message("C1", "1700000000.123001"), "post-b");
  assert.equal(ids.knownTs("C1", "post-b"), "1700000000.123001");
  assert.equal(ids.message("C1", "1700000000.999000"), undefined);
  assert.equal(new Date(Number(first.split(".")[0]) * 1000).toISOString(), "2023-11-14T22:13:20.000Z");
});

test("the table survives a restart", () => {
  const store = new MemoryStore(newIdTable);
  const before = new IdMap(store);
  const channel = before.channel("town-square", "public");
  const ts = before.ts(channel, "post-a", 1_700_000_000_000);
  before.flush();
  const after = new IdMap(store);
  assert.equal(after.native(channel), "town-square");
  assert.equal(after.message(channel, ts), "post-a");
});

test("what the agents write in Slack's format is posted as Markdown", async () => {
  const names: Record<string, string> = { U0CAMILLE0: "Camille Roy" };
  const md = (text: string) => slackToMarkdown(text, async (id) => names[id]);
  assert.equal(await md("*Deux points* et _une nuance_"), "**Deux points** et _une nuance_");
  assert.equal(await md("Voir <https://example.com/a?b=1|la page> ou <https://example.com>"), "Voir [la page](https://example.com/a?b=1) ou https://example.com");
  assert.equal(await md("• un\n• deux"), "- un\n- deux");
  assert.equal(await md("<@U0CAMILLE0> a raison, <@U0UNKNOWN0> aussi <!channel>"), "@Camille Roy a raison,  aussi ");
  assert.equal(await md("~non~ oui, 3 &lt; 5 &amp; 2 * 3 * 4"), "~~non~~ oui, 3 < 5 & 2 * 3 * 4");
  assert.equal(await md("`*pas touché*` et ```<@U0CAMILLE0>```"), "`*pas touché*` et ```<@U0CAMILLE0>```");
});

// ---------------------------------------------------------------- the client the agents see

function memoryDriver(messages: PlatformMessage[] = []): ChatDriver & { posts: { channel: string; text: string; root?: string; as?: string }[] } {
  const posts: { channel: string; text: string; root?: string; as?: string }[] = [];
  return {
    platform: "memory",
    posts,
    me: async () => ({ id: "bot", name: "LucIA", url: "https://chat.example.com/" }),
    start: async () => undefined,
    stop: async () => undefined,
    post: async (input) => {
      posts.push(input);
      return { id: `sent-${posts.length}`, createdMs: 1_700_000_100_000 + posts.length };
    },
    thread: async (_channel, root) => messages.filter((m) => m.id === root || m.root === root),
    history: async (_channel, options) => messages.filter((m) => !m.root).slice(-options.limit).reverse(),
    channel: async (id) => (id === "dm-1" ? { id, kind: "dm", dmUser: "camille" } : { id, name: "strategie", kind: "public" }),
    user: async (id) => ({ id, name: id === "camille" ? "Camille Roy" : id, isBot: id === "bot" }),
    members: async () => ["camille", "bot"],
  };
}

test("the agents see a Slack client: threads, history, people, and errors they already understand", async () => {
  const root: PlatformMessage = { id: "p1", channel: "ch", channelKind: "public", user: "camille", text: "On refond l'offre ?", createdMs: 1_700_000_000_000 };
  const reply: PlatformMessage = { id: "p2", channel: "ch", channelKind: "public", user: "bot", isBot: true, postedAs: "Nietzsche IA", text: "Un oui, ou un non ?", createdMs: 1_700_000_001_000, root: "p1" };
  const driver = memoryDriver([root, reply]);
  const ids = newIds();
  const slack = slackFacade(driver, ids);

  const me = await slack.auth.test();
  assert.equal(me.user_id, userIdFor("bot"));
  const incoming = await toIncoming(driver, ids, me.user_id!, { ...reply, id: "p3", postedAs: undefined, isBot: false, user: "camille", text: "et toi ?", mentionsMe: true, createdMs: 1_700_000_002_000 });
  assert.equal(incoming.channelType, "channel");
  assert.equal(incoming.text, `<@${me.user_id}> et toi ?`);
  assert.equal(incoming.user, userIdFor("camille"));
  // The thread's first message was never seen: it still gets a ts, and the thread can be read.
  assert.ok(incoming.threadTs);

  const thread = await slack.conversations.replies({ channel: incoming.channel, ts: incoming.threadTs! });
  assert.deepEqual(
    (thread.messages as RawMessage[] | undefined)?.map((m) => [m.user, m.username, m.subtype, m.text]),
    [
      [userIdFor("camille"), undefined, undefined, "On refond l'offre ?"],
      [undefined, "Nietzsche IA", "bot_message", "Un oui, ou un non ?"],
    ],
  );
  const history = await slack.conversations.history({ channel: incoming.channel, limit: 5 });
  assert.equal(history.messages?.length, 1);

  // Every channel is treated as private: membership is checked before anything is read for someone.
  const info = await slack.conversations.info({ channel: incoming.channel });
  assert.equal(info.channel?.is_private, true);
  assert.equal(info.channel?.name, "strategie");
  const dm = await slack.conversations.info({ channel: ids.channel("dm-1", "dm") });
  assert.equal(dm.channel?.is_im, true);
  assert.equal((dm.channel as { user?: string }).user, userIdFor("camille"));
  assert.deepEqual((await slack.conversations.members({ channel: incoming.channel })).members, [userIdFor("camille"), userIdFor("bot")]);
  assert.equal((await slack.users.info({ user: userIdFor("camille") })).user?.real_name, "Camille Roy");

  const posted = await slack.chat.postMessage({ channel: incoming.channel, thread_ts: incoming.threadTs, text: "*Vu.* <https://example.com|ici>", username: "Gandhi IA" });
  assert.deepEqual(driver.posts, [{ channel: "ch", text: "**Vu.** [ici](https://example.com)", root: "p1", as: "Gandhi IA" }]);
  assert.equal(ids.message(incoming.channel, posted.ts!), "sent-1");

  const code = async (run: () => Promise<unknown>) => run().then(() => undefined, slackErrorCode);
  assert.equal(await code(() => slack.chat.postMessage({ channel: "C0NOWHERE00", text: "x" })), "channel_not_found");
  assert.equal(await code(() => slack.chat.postMessage({ channel: incoming.channel, thread_ts: "1.000000", text: "x" })), "thread_not_found");
  assert.equal(await code(() => slack.chat.scheduleMessage({ channel: incoming.channel, text: "x", post_at: 1 })), "not_supported");
  assert.equal(await code(() => slack.conversations.open({ users: userIdFor("camille") })), "not_supported");
  assert.equal(await code(() => slack.conversations.join({ channel: incoming.channel })), "not_supported");
  // No reactions on this platform: asking for one is not an error.
  assert.deepEqual(await slack.reactions.add({ channel: incoming.channel, timestamp: incoming.ts, name: "eyes" }), { ok: true });
});

// ---------------------------------------------------------------- Mattermost

const BOT = "botbotbotbotbotbotbotbot01";
const CAMILLE = "camillecamillecamille00001";
const TOWN = "townsquaretownsquare000001";
const BOARD = "boardboardboardboardboard1";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** The files of the fake server: what `/files/{id}/info` says, and the bytes `/files/{id}` gives. */
const FILES: Record<string, { info: Record<string, unknown>; bytes: Buffer; type: string }> = {
  imageimageimageimageimage1: { info: { name: "capture.png", extension: "png", mime_type: "image/png", size: PNG.length, channel_id: TOWN }, bytes: PNG, type: "image/png" },
  notesnotesnotesnotesnotes1: {
    // The server does not know this extension, and says where the file was shared through its post only.
    info: { name: "notes.md", extension: "md", mime_type: "", size: 31, post_id: "root00000000000000000000001" },
    bytes: Buffer.from("# Offre\nLe prix passe à 90 €.\n"),
    type: "application/octet-stream",
  },
  wordwordwordwordwordword01: {
    info: { name: "offre.docx", extension: "docx", mime_type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 9000, channel_id: TOWN },
    bytes: Buffer.from("PK"),
    type: "application/octet-stream",
  },
  bigbigbigbigbigbigbigbig01: { info: { name: "affiche.png", extension: "png", mime_type: "image/png", size: 4_000_000, channel_id: TOWN }, bytes: Buffer.alloc(4_000_000), type: "image/png" },
  boardboardboardboardfile01: { info: { name: "salaires.csv", extension: "csv", mime_type: "text/csv", size: 12, channel_id: BOARD }, bytes: Buffer.from("nom;salaire\n"), type: "text/csv" },
};

function fakeSocket() {
  const sent: string[] = [];
  const sockets: SocketLike[] = [];
  const connect = (url: string): SocketLike => {
    const socket: SocketLike & { url: string } = { url, send: (data) => sent.push(data), close: () => undefined, onopen: null, onmessage: null, onclose: null, onerror: null };
    sockets.push(socket);
    return socket;
  };
  const say = (post: Record<string, unknown>, channelType = "O") =>
    sockets.at(-1)!.onmessage?.({ data: JSON.stringify({ event: "posted", data: { channel_type: channelType, post: JSON.stringify(post) }, seq: 2 }) });
  return { sent, sockets, connect, say };
}

async function mattermost(config: Config, reply: string | ((input: AgentInput) => string) = "Le dossier part **jeudi**.") {
  const posts: Record<string, Record<string, unknown>> = {
    root00000000000000000000001: { id: "root00000000000000000000001", create_at: 1_700_000_000_000, user_id: CAMILLE, channel_id: TOWN, message: "On refond l'offre ?" },
  };
  let n = 0;
  const server = await fakeServer((hit) => {
    const p = hit.path.replace("/api/v4", "").split("?")[0]!;
    if (hit.auth !== "Bearer mm-token") return { status: 401 };
    if (hit.method === "GET" && p === "/users/me") return { json: { id: BOT, username: "lucia", first_name: "LucIA", is_bot: true } };
    if (hit.method === "GET" && p === `/users/${CAMILLE}`) return { json: { id: CAMILLE, username: "camille", first_name: "Camille", last_name: "Roy", position: "Sales" } };
    if (hit.method === "GET" && p === `/users/${BOT}`) return { json: { id: BOT, username: "lucia", first_name: "LucIA", is_bot: true } };
    if (hit.method === "GET" && p === `/channels/${TOWN}`) return { json: { id: TOWN, name: "town-square", display_name: "Town Square", type: "O" } };
    if (hit.method === "GET" && p === `/channels/${TOWN}/members`) return { json: [{ user_id: CAMILLE }, { user_id: BOT }] };
    if (hit.method === "GET" && p === `/channels/${BOARD}`) return { json: { id: BOARD, name: "board", display_name: "Board", type: "P" } };
    if (hit.method === "GET" && p === `/channels/${BOARD}/members`) return { json: [{ user_id: BOT }] };
    const file = hit.method === "GET" ? /^\/files\/([a-z0-9]+)(\/info)?$/.exec(p) : null;
    if (file) {
      const found = FILES[file[1]!];
      if (!found) return { status: 404 };
      return file[2] ? { json: { id: file[1], ...found.info } } : { bytes: found.bytes, type: found.type };
    }
    if (hit.method === "GET" && p === `/channels/${TOWN}/posts`) return { json: { order: Object.keys(posts), posts } };
    if (hit.method === "GET" && p.endsWith("/thread")) return { json: { order: Object.keys(posts), posts } };
    if (hit.method === "GET" && p.startsWith("/posts/")) return { json: posts[p.slice("/posts/".length)] ?? {}, status: posts[p.slice("/posts/".length)] ? 200 : 404 };
    if (hit.method === "POST" && p === "/posts") return { json: { ...(hit.body as object), id: `sent${String((n += 1)).padStart(22, "0")}`, create_at: 1_700_000_100_000 + n, user_id: BOT }, status: 201 };
    if (p.includes("/reactions")) return { json: {} };
    return undefined;
  });
  const socket = fakeSocket();
  const agent = fakeAgent(reply);
  const driver = new MattermostDriver({ url: server.url, token: "mm-token", connect: socket.connect, retryMs: 5, log: quiet });
  const running = await runOn(driver, { config, dataDir: dataDir(), runAgent: agent.runAgent, log: quiet });
  const sentPosts = () => server.hits.filter((h) => h.method === "POST" && h.path === "/api/v4/posts").map((h) => h.body as Record<string, unknown>);
  const stop = async () => {
    await running.stop();
    await server.close();
  };
  return { server, socket, agent, running, sentPosts, stop, posts };
}

test("Mattermost: the socket authenticates, a mention is answered in the thread, in Markdown", async () => {
  const mm = await mattermost(makeConfig());
  try {
    const [socket] = mm.socket.sockets as (SocketLike & { url: string })[];
    assert.match(socket!.url, /^ws:\/\/127\.0\.0\.1:\d+\/api\/v4\/websocket$/);
    socket!.onopen?.({});
    assert.deepEqual(JSON.parse(mm.socket.sent[0]!), { seq: 1, action: "authentication_challenge", data: { token: "mm-token" } });

    mm.socket.say({ id: "ask00000000000000000000001", create_at: 1_700_000_050_000, user_id: CAMILLE, channel_id: TOWN, message: "@lucia où en est le dossier ?" });
    await waitFor(() => mm.sentPosts().length === 1, "the reply");
    assert.deepEqual(mm.sentPosts()[0], { channel_id: TOWN, message: "Le dossier part **jeudi**.", root_id: "ask00000000000000000000001" });
    // The agent was given the question without the platform's mention, and who asked.
    const turn = JSON.stringify(mm.agent.inputs[0]?.content);
    assert.ok(turn.includes("où en est le dossier ?"));
    assert.ok(turn.includes("Camille Roy"));
    assert.ok(!turn.includes("@lucia"));
  } finally {
    await mm.stop();
  }
});

test("Mattermost: bots and system messages start nothing, and neither does a message that calls nobody", async () => {
  const mm = await mattermost(makeConfig());
  try {
    mm.socket.say({ id: "bot00000000000000000000001", create_at: 1, user_id: "otherbot", channel_id: TOWN, message: "@lucia ping", props: { from_bot: "true" } });
    mm.socket.say({ id: "sys00000000000000000000001", create_at: 2, user_id: CAMILLE, channel_id: TOWN, message: "@lucia joined", type: "system_join_channel" });
    mm.socket.say({ id: "own00000000000000000000001", create_at: 3, user_id: BOT, channel_id: TOWN, message: "@lucia moi-même" });
    mm.socket.say({ id: "amb00000000000000000000001", create_at: 4, user_id: CAMILLE, channel_id: TOWN, message: "On déjeune où ?" });
    mm.socket.sockets[0]!.onmessage?.({ data: "not json" });
    mm.socket.sockets[0]!.onmessage?.({ data: JSON.stringify({ event: "typing", data: {} }) });
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(mm.agent.inputs.length, 0);
    assert.equal(mm.sentPosts().length, 0);
  } finally {
    await mm.stop();
  }
});

test("Mattermost: a guest answers below the line that names it, since a bot cannot post under another name", async () => {
  const mm = await mattermost(makeConfig({ salon: { enabled: true } }), "Est-ce un oui, ou seulement un non ?");
  try {
    mm.socket.say({ id: "inv00000000000000000000001", create_at: 1_700_000_060_000, user_id: CAMILLE, channel_id: TOWN, message: "Deux concurrents ont refondu leur offre. Qu'en dirait Nietzsche ?" });
    await waitFor(() => mm.sentPosts().length === 1, "the guest's reply");
    const post = mm.sentPosts()[0]!;
    assert.equal(post.root_id, "inv00000000000000000000001");
    assert.deepEqual(post.props, { posted_as: "Nietzsche IA" });
    const [first, ...rest] = String(post.message).split("\n");
    assert.match(first!, /^_Nietzsche IA · an AI reading this through the works of Nietzsche\./);
    assert.equal(rest.join("\n"), "Est-ce un oui, ou seulement un non ?");
    assert.ok(mm.agent.inputs[0]?.system.includes('You are "Nietzsche IA"'));
  } finally {
    await mm.stop();
  }
});

test("Mattermost: a reply in a thread whose start was never seen is still answered in that thread", async () => {
  const mm = await mattermost(makeConfig());
  try {
    mm.socket.say({ id: "rep00000000000000000000001", create_at: 1_700_000_070_000, user_id: CAMILLE, channel_id: TOWN, root_id: "root00000000000000000000001", message: "@lucia ton avis ?" });
    await waitFor(() => mm.sentPosts().length === 1, "the reply");
    assert.equal(mm.sentPosts()[0]!.root_id, "root00000000000000000000001");
    assert.ok(mm.server.hits.some((h) => h.method === "GET" && h.path === "/api/v4/posts/root00000000000000000000001/thread"));
    assert.ok(JSON.stringify(mm.agent.inputs[0]?.content).includes("On refond l'offre ?"));
  } finally {
    await mm.stop();
  }
});

type Block = { type: string; text?: string; source?: { media_type?: string; data?: string } };
const blocksOf = (input: AgentInput | undefined): Block[] => (input?.content ?? []) as unknown as Block[];
const readFile = async (input: AgentInput | undefined, fileId: string): Promise<string> => {
  const tool = input?.toolbox.tools.find((t) => (t as { name?: string }).name === "slack_read_file") as { run: (args: { file_id: string }) => Promise<string> };
  return tool.run({ file_id: fileId });
};

test("Mattermost: an image attached to the message is shown to the agent, fetched from the server with the bot's token", async () => {
  const mm = await mattermost(makeConfig());
  try {
    mm.socket.say({
      id: "img00000000000000000000001",
      create_at: 1_700_000_070_000,
      user_id: CAMILLE,
      channel_id: TOWN,
      message: "@lucia que dit cette capture ?",
      file_ids: ["imageimageimageimageimage1", "bigbigbigbigbigbigbigbig01"],
      metadata: { files: [{ id: "imageimageimageimageimage1", ...FILES.imageimageimageimageimage1!.info }, { id: "bigbigbigbigbigbigbigbig01", ...FILES.bigbigbigbigbigbigbigbig01!.info }] },
    });
    await waitFor(() => mm.sentPosts().length === 1, "the reply");
    const blocks = blocksOf(mm.agent.inputs[0]);
    // One image reaches the model: the other is over the limit, and is only listed.
    const images = blocks.filter((b) => b.type === "image");
    assert.equal(images.length, 1);
    assert.equal(images[0]!.source?.media_type, "image/png");
    assert.equal(images[0]!.source?.data, PNG.toString("base64"));
    const turn = blocks.find((b) => b.type === "text")!.text!;
    assert.match(turn, /- F[A-Z0-9]{16} "capture\.png" \(image\/png, 1 kB\)/);
    assert.match(turn, /- F[A-Z0-9]{16} "affiche\.png"/);
    // The platform's own IDs stay out of what the model reads.
    assert.ok(!turn.includes("imageimageimage"));
    const fetched = mm.server.hits.filter((h) => h.path === "/api/v4/files/imageimageimageimageimage1");
    assert.equal(fetched.length, 1);
    assert.equal(fetched[0]!.auth, "Bearer mm-token");
  } finally {
    await mm.stop();
  }
});

test("Mattermost: a post that names its files by ID only is completed, and a text file is read on request", async () => {
  const mm = await mattermost(makeConfig());
  try {
    mm.socket.say({
      id: "txt00000000000000000000001",
      create_at: 1_700_000_080_000,
      user_id: CAMILLE,
      channel_id: TOWN,
      message: "@lucia résume ces notes",
      file_ids: ["notesnotesnotesnotesnotes1", "wordwordwordwordwordword01"],
    });
    await waitFor(() => mm.sentPosts().length === 1, "the reply");
    const input = mm.agent.inputs[0];
    const turn = blocksOf(input).find((b) => b.type === "text")!.text!;
    const notes = /- (F[A-Z0-9]{16}) "notes\.md" \(text\/markdown/.exec(turn)?.[1];
    const word = /- (F[A-Z0-9]{16}) "offre\.docx"/.exec(turn)?.[1];
    assert.ok(notes && word);

    const read = JSON.parse(await readFile(input, notes)) as { name: string; content: string; truncated: boolean };
    assert.deepEqual(read, { name: "notes.md", truncated: false, content: "# Offre\nLe prix passe à 90 €.\n" });
    // A Word file is an archive, not text: it is not fetched at all.
    assert.match(await readFile(input, word), /Not readable/);
    assert.equal(mm.server.hits.filter((h) => h.path === "/api/v4/files/wordwordwordwordwordword01").length, 0);
    assert.match(await readFile(input, "F0000000000000000"), /file not found/);
  } finally {
    await mm.stop();
  }
});

test("Mattermost: a file shared where the person asking is not a member is not read for them", async () => {
  const mm = await mattermost(makeConfig());
  try {
    mm.socket.say({ id: "ask00000000000000000000002", create_at: 1_700_000_090_000, user_id: CAMILLE, channel_id: TOWN, message: "@lucia lis le fichier des salaires" });
    await waitFor(() => mm.sentPosts().length === 1, "the reply");
    // The agent met this file in a private channel Camille is not in.
    mm.running.ids.channel(BOARD, "private");
    const id = mm.running.ids.file("boardboardboardboardfile01");
    assert.match(await readFile(mm.agent.inputs[0], id), /cannot see where this file was shared/);
    assert.equal(mm.server.hits.filter((h) => h.path === "/api/v4/files/boardboardboardboardfile01").length, 0);
  } finally {
    await mm.stop();
  }
});

test("only named text types are read as text: an office document is not", () => {
  for (const type of ["text/plain", "text/markdown", "text/csv", "application/json", "application/xml", "application/yaml", "image/svg+xml", "application/ld+json"]) {
    assert.ok(readableAsText(type), type);
  }
  for (const type of [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/pdf",
    "image/png",
    "application/zip",
    "",
  ]) {
    assert.ok(!readableAsText(type), type);
  }
});

test("Mattermost: a dropped socket is opened again, and not after stop", async () => {
  const mm = await mattermost(makeConfig());
  mm.socket.sockets[0]!.onclose?.({});
  await waitFor(() => mm.socket.sockets.length === 2, "the reconnection");
  await mm.stop();
  mm.socket.sockets[1]!.onclose?.({});
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(mm.socket.sockets.length, 2);
});

test("Mattermost: the address must be a URL, and a refused token reads as invalid_auth", async () => {
  assert.throws(() => new MattermostDriver({ url: "chat.example.com", token: "x" }), /must start with https/);
  const server = await fakeServer(() => ({ status: 401 }));
  try {
    const driver = new MattermostDriver({ url: `${server.url}/`, token: "wrong" });
    assert.equal(await driver.me().then(() => undefined, slackErrorCode), "invalid_auth");
  } finally {
    await server.close();
  }
});

// ---------------------------------------------------------------- Teams

const APP = "11111111-2222-3333-4444-555555555555";
const TEAMS_BOT = `28:${APP}`;
const CHANNEL = "19:abcdef@thread.tacv2";
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const { publicKey: otherPublic, privateKey: otherPrivate } = generateKeyPairSync("rsa", { modulusLength: 2048 });
void otherPublic;
const b64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString("base64url");

function bearer(claims: Record<string, unknown>, options: { kid?: string; key?: typeof privateKey; alg?: string } = {}): string {
  const head = b64({ alg: options.alg ?? "RS256", typ: "JWT", kid: options.kid ?? "key-1" });
  const payload = b64(claims);
  const signature = signWith("RSA-SHA256", Buffer.from(`${head}.${payload}`), options.key ?? privateKey).toString("base64url");
  return `Bearer ${head}.${payload}.${signature}`;
}

async function teams(config: Config = makeConfig(), reply = "Le dossier part **jeudi**.") {
  const jwk = publicKey.export({ format: "jwk" });
  let n = 0;
  const server = await fakeServer((hit) => {
    if (hit.path === "/openid") return { json: { issuer: "https://api.botframework.com", jwks_uri: `${server.url}/keys` } };
    if (hit.path === "/keys") return { json: { keys: [{ ...jwk, kid: "key-1", endorsements: ["msteams"] }, { ...jwk, kid: "key-speech", endorsements: ["directlinespeech"] }] } };
    if (hit.path === "/tenant-1/oauth2/v2.0/token") return { json: { access_token: "connector-token", expires_in: 3600 } };
    if (hit.method === "POST" && hit.path.startsWith("/svc/v3/conversations/") && hit.path.endsWith("/activities")) return { json: { id: `170000010000${(n += 1)}` } };
    if (hit.method === "GET" && hit.path.includes("/pagedmembers")) return { json: { members: [{ id: "29:camille", name: "Camille Roy" }, { id: TEAMS_BOT, name: "LucIA" }] } };
    return undefined;
  });
  const now = 1_700_000_000_000;
  const agent = fakeAgent(reply);
  const driver = new TeamsDriver({
    appId: APP,
    appPassword: "secret",
    tenantId: "tenant-1",
    botName: "LucIA",
    port: 0,
    openIdUrl: `${server.url}/openid`,
    loginUrl: server.url,
    allowInsecureServiceUrl: true,
    now: () => now,
    log: quiet,
  });
  const serviceUrl = `${server.url}/svc/`;
  const claims = (over: Record<string, unknown> = {}) => ({ iss: "https://api.botframework.com", aud: APP, exp: now / 1000 + 600, nbf: now / 1000 - 60, serviceurl: serviceUrl, ...over });
  const activity = (over: Partial<Activity> = {}): Activity => ({
    type: "message",
    id: "1700000000456",
    timestamp: "2023-11-14T22:13:20.456Z",
    serviceUrl,
    channelId: "msteams",
    from: { id: "29:camille", name: "Camille Roy" },
    recipient: { id: TEAMS_BOT, name: "LucIA" },
    conversation: { id: `${CHANNEL};messageid=1700000000456`, conversationType: "channel" },
    text: "<at>LucIA</at> où en est le dossier ?",
    entities: [{ type: "mention", text: "<at>LucIA</at>", mentioned: { id: TEAMS_BOT, name: "LucIA" } }],
    ...over,
  });
  const running = await runOn(driver, { config, dataDir: dataDir(), runAgent: agent.runAgent, log: quiet });
  const sent = () => server.hits.filter((h) => h.method === "POST" && h.path.startsWith("/svc/v3/conversations/"));
  const stop = async () => {
    await running.stop();
    await server.close();
  };
  return { server, driver, agent, claims, activity, sent, stop, serviceUrl };
}

test("Teams: the text is read without its markup, and a conversation ID gives the channel and the thread", () => {
  assert.deepEqual(splitConversation(`${CHANNEL};messageid=1700000000456`), { channel: CHANNEL, root: "1700000000456" });
  assert.deepEqual(splitConversation("a:1personal"), { channel: "a:1personal" });
  assert.deepEqual(
    readText({ text: "<at>LucIA</at> 3 &lt; 5 &amp; <at>Camille</at>&nbsp;?<br>Merci", entities: [{ type: "mention", text: "<at>LucIA</at>", mentioned: { id: TEAMS_BOT } }, { type: "mention", text: "<at>Camille</at>", mentioned: { id: "29:camille" } }] }, TEAMS_BOT),
    { text: "3 < 5 & @Camille ?\nMerci", mentionsMe: true },
  );
  assert.deepEqual(readText({ text: "Bonjour" }, TEAMS_BOT), { text: "Bonjour", mentionsMe: false });
});

test("Teams: a signed mention in a channel is answered in its thread, with the bot's own token", async () => {
  const t = await teams();
  try {
    assert.equal(await t.driver.receive(bearer(t.claims()), t.activity()), 200);
    await waitFor(() => t.sent().length === 1, "the reply");
    const [hit] = t.sent();
    assert.equal(hit!.path, `/svc/v3/conversations/${encodeURIComponent(`${CHANNEL};messageid=1700000000456`)}/activities`);
    assert.equal(hit!.auth, "Bearer connector-token");
    assert.deepEqual(hit!.body, { type: "message", text: "Le dossier part **jeudi**.", textFormat: "markdown", from: { id: TEAMS_BOT, name: "LucIA" } });
    const token = t.server.hits.find((h) => h.path === "/tenant-1/oauth2/v2.0/token");
    assert.match(String(token?.body), /grant_type=client_credentials/);
    assert.match(String(token?.body), /scope=https%3A%2F%2Fapi\.botframework\.com%2F\.default/);
    const turn = JSON.stringify(t.agent.inputs[0]?.content);
    assert.ok(turn.includes("où en est le dossier ?") && turn.includes("Camille Roy") && !turn.includes("<at>"));

    // A second message reuses the token, and the agent now knows the first exchange.
    await t.driver.receive(bearer(t.claims()), t.activity({ id: "1700000000789", text: "<at>LucIA</at> et le devis ?" }));
    await waitFor(() => t.sent().length === 2, "the second reply");
    assert.equal(t.server.hits.filter((h) => h.path === "/tenant-1/oauth2/v2.0/token").length, 1);
    assert.ok(JSON.stringify(t.agent.inputs[1]?.content).includes("Le dossier part **jeudi**."));
  } finally {
    await t.stop();
  }
});

test("Teams: a personal chat has no thread, and is always for the agent", async () => {
  const t = await teams();
  try {
    const status = await t.driver.receive(
      bearer(t.claims()),
      t.activity({ id: "f:1", conversation: { id: "a:1personal", conversationType: "personal" }, text: "Bonjour, où en est le dossier ?", entities: [] }),
    );
    assert.equal(status, 200);
    await waitFor(() => t.sent().length === 1, "the reply");
    assert.equal(t.sent()[0]!.path, `/svc/v3/conversations/${encodeURIComponent("a:1personal")}/activities`);
  } finally {
    await t.stop();
  }
});

test("Teams: anything not signed by the Bot Framework for this bot and this service URL is refused", async () => {
  const t = await teams();
  try {
    const refused = async (authorization: string | undefined, activity: Activity = t.activity()) => assert.equal(await t.driver.receive(authorization, activity), 401);
    await refused(undefined);
    await refused("Bearer not.a.token");
    await refused(bearer(t.claims(), { key: otherPrivate }));
    await refused(bearer(t.claims({ aud: "another-app" })));
    await refused(bearer(t.claims({ iss: "https://evil.example" })));
    await refused(bearer(t.claims({ exp: 1_700_000_000 - 3600 })));
    await refused(bearer(t.claims({ nbf: 1_700_000_000 + 3600 })));
    await refused(bearer(t.claims({ serviceurl: "https://elsewhere.example/" })));
    await refused(bearer(t.claims({ serviceurl: undefined })));
    await refused(bearer(t.claims(), { kid: "key-unknown" }));
    await refused(bearer(t.claims(), { kid: "key-speech" }));
    await refused(bearer(t.claims(), { alg: "none" }));
    await refused(bearer(t.claims()), t.activity({ channelId: "webchat" }));
    // The service URL the token vouches for is the only place the bot's token is ever sent.
    await refused(bearer(t.claims()), t.activity({ serviceUrl: "https://elsewhere.example/" }));
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(t.agent.inputs.length, 0);
    assert.equal(t.sent().length, 0);
    assert.equal(t.server.hits.filter((h) => h.path.includes("/oauth2/")).length, 0);
  } finally {
    await t.stop();
  }
});

test("Teams: what is not a message for this bot is acknowledged and ignored", async () => {
  const t = await teams();
  try {
    assert.equal(await t.driver.receive(bearer(t.claims()), t.activity({ type: "conversationUpdate" })), 200);
    assert.equal(await t.driver.receive(bearer(t.claims()), t.activity({ recipient: { id: "28:another-bot" } })), 200);
    // In a channel, a message that does not mention the bot goes to the agent only as ambient talk.
    assert.equal(await t.driver.receive(bearer(t.claims()), t.activity({ id: "1700000000999", text: "On déjeune où ?", entities: [] })), 200);
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(t.agent.inputs.length, 0);
    assert.equal(t.sent().length, 0);
  } finally {
    await t.stop();
  }
});

test("Teams: a guest answers in the thread, named by its first line", async () => {
  const t = await teams(makeConfig({ salon: { enabled: true } }), "Est-ce un oui, ou seulement un non ?");
  try {
    await t.driver.receive(bearer(t.claims()), t.activity({ text: "<at>LucIA</at> deux concurrents ont refondu leur offre. Qu'en dirait Nietzsche ?" }));
    await waitFor(() => t.sent().length === 1, "the guest's reply");
    const text = (t.sent()[0]!.body as { text: string }).text;
    assert.match(text, /^_Nietzsche IA · an AI reading this through the works of Nietzsche\./);
    assert.ok(text.endsWith("Est-ce un oui, ou seulement un non ?"));
  } finally {
    await t.stop();
  }
});

test("Teams: the endpoint answers POST /api/messages and nothing else", async () => {
  const t = await teams();
  try {
    const base = `http://127.0.0.1:${t.driver.port}`;
    assert.equal((await fetch(`${base}/api/messages`)).status, 404);
    assert.equal((await fetch(`${base}/elsewhere`, { method: "POST", body: "{}" })).status, 404);
    assert.equal((await fetch(`${base}/api/messages`, { method: "POST", body: "not json" })).status, 400);
    assert.equal((await fetch(`${base}/api/messages`, { method: "POST", body: JSON.stringify(t.activity()) })).status, 401);
    const ok = await fetch(`${base}/api/messages`, { method: "POST", headers: { Authorization: bearer(t.claims()) }, body: JSON.stringify(t.activity()) });
    assert.equal(ok.status, 200);
    await waitFor(() => t.sent().length === 1, "the reply");
  } finally {
    await t.stop();
  }
});
