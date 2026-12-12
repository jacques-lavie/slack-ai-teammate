/**
 * Mattermost: REST API v4 to read and write, one WebSocket to listen.
 *
 * The agent is a bot account (System Console > Integrations > Bot Accounts) added to the
 * channels where it works. Nothing is exposed: the process connects out to the server.
 *
 * Experimental. Known differences with Slack:
 *  - a bot cannot post under another name (the server keeps that for incoming webhooks), so a
 *    guest or a fantôme posts as the agent, below the line that says who is speaking;
 *  - no buttons: a tool that needs a human go-ahead is refused;
 *  - the agent does not join a channel by itself.
 *
 * Attached files are read through the server's own files endpoint, with the bot's token: the
 * images of the message the agent answers, and a text file when the agent asks for it.
 */
import { slackErrorCode } from "../slack.js";
import type { ChannelKind, ChatDriver, PlatformChannel, PlatformFile, PlatformMessage, PlatformUser } from "./bridge.js";
import { platformError } from "./bridge.js";

/** The part of a WebSocket this driver uses. Node 22 and later provide one globally. */
export interface SocketLike {
  send(data: string): void;
  close(): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export interface MattermostOptions {
  /** https://chat.example.com */
  url: string;
  /** The bot account's access token. */
  token: string;
  connect?: (url: string) => SocketLike;
  fetch?: typeof fetch;
  log?: (event: string, fields: Record<string, unknown>) => void;
  /** Milliseconds before the first reconnection. Doubles up to thirty seconds. */
  retryMs?: number;
}

interface MmPost {
  id: string;
  create_at: number;
  user_id: string;
  channel_id: string;
  root_id?: string;
  message?: string;
  type?: string;
  props?: Record<string, unknown>;
  file_ids?: string[];
  metadata?: { files?: MmFileInfo[] };
}

interface MmFileInfo {
  id: string;
  name?: string;
  extension?: string;
  mime_type?: string;
  size?: number;
  post_id?: string;
  channel_id?: string;
  delete_at?: number;
}

interface MmUser {
  id: string;
  username: string;
  first_name?: string;
  last_name?: string;
  nickname?: string;
  position?: string;
  is_bot?: boolean;
  delete_at?: number;
  timezone?: { useAutomaticTimezone?: boolean | string; automaticTimezone?: string; manualTimezone?: string };
}

interface MmChannel {
  id: string;
  name?: string;
  display_name?: string;
  type: string;
}

const KIND: Record<string, ChannelKind> = { O: "public", P: "private", D: "dm", G: "group" };
/** A prop of ours, to remember under whose name a message was written. */
const POSTED_AS = "posted_as";

function defaultConnect(url: string): SocketLike {
  const Socket = (globalThis as { WebSocket?: new (url: string) => unknown }).WebSocket;
  if (!Socket) throw new Error("This Node has no WebSocket. Mattermost needs Node 22 or later.");
  return new Socket(url) as SocketLike;
}

export class MattermostDriver implements ChatDriver {
  readonly platform = "mattermost";
  private readonly base: string;
  private readonly http: typeof fetch;
  private self?: { id: string; name: string; username: string; url: string };
  private readonly channels = new Map<string, PlatformChannel>();
  private readonly users = new Map<string, PlatformUser>();
  private socket?: SocketLike;
  private stopped = false;
  private delay: number;

  constructor(private readonly options: MattermostOptions) {
    this.base = options.url.replace(/\/+$/, "");
    if (!/^https?:\/\//.test(this.base)) throw new Error("MATTERMOST_URL must start with https:// (or http:// on a private network).");
    this.http = options.fetch ?? fetch;
    this.delay = options.retryMs ?? 1000;
  }

  private async api<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.http(`${this.base}/api/v4${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.options.token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401) throw platformError("invalid_auth");
    if (res.status === 403) throw platformError("not_in_channel");
    if (res.status === 404) throw platformError("not_found");
    if (!res.ok) throw platformError(`mattermost_${res.status}`);
    return (await res.json()) as T;
  }

  async me(): Promise<{ id: string; name: string; url: string }> {
    if (!this.self) {
      const u = await this.api<MmUser>("GET", "/users/me");
      this.self = { id: u.id, name: displayName(u), username: u.username, url: `${this.base}/` };
    }
    return this.self;
  }

  async user(id: string): Promise<PlatformUser> {
    const cached = this.users.get(id);
    if (cached) return cached;
    const user = toUser(await this.api<MmUser>("GET", `/users/${encodeURIComponent(id)}`));
    this.users.set(id, user);
    return user;
  }

  async people(): Promise<PlatformUser[]> {
    const people: PlatformUser[] = [];
    for (let page = 0; page < 50; page++) {
      const batch = await this.api<MmUser[]>("GET", `/users?per_page=200&page=${page}&active=true`);
      for (const u of batch) if (!u.is_bot && !u.delete_at) people.push(toUser(u));
      if (batch.length < 200) break;
    }
    return people;
  }

  async channel(id: string): Promise<PlatformChannel> {
    const cached = this.channels.get(id);
    if (cached) return cached;
    const c = await this.api<MmChannel>("GET", `/channels/${encodeURIComponent(id)}`);
    const kind = KIND[c.type] ?? "private";
    const me = await this.me();
    const info: PlatformChannel = {
      id,
      name: kind === "dm" || kind === "group" ? undefined : c.display_name || c.name,
      kind,
      // A direct channel is named after its two members.
      dmUser: kind === "dm" ? (c.name ?? "").split("__").find((part) => part && part !== me.id) : undefined,
    };
    this.channels.set(id, info);
    return info;
  }

  async members(channel: string): Promise<string[]> {
    const members: string[] = [];
    for (let page = 0; page < 50; page++) {
      const batch = await this.api<{ user_id: string }[]>("GET", `/channels/${encodeURIComponent(channel)}/members?per_page=200&page=${page}`);
      members.push(...batch.map((m) => m.user_id));
      if (batch.length < 200) break;
    }
    return members;
  }

  async post(input: { channel: string; text: string; root?: string; as?: string }): Promise<{ id: string; createdMs: number }> {
    const post = await this.api<MmPost>("POST", "/posts", {
      channel_id: input.channel,
      message: input.text,
      ...(input.root ? { root_id: input.root } : {}),
      ...(input.as ? { props: { [POSTED_AS]: input.as } } : {}),
    });
    return { id: post.id, createdMs: post.create_at };
  }

  async update(_channel: string, message: string, text: string): Promise<void> {
    await this.api("PUT", `/posts/${encodeURIComponent(message)}/patch`, { message: text });
  }

  async thread(channel: string, root: string, limit: number): Promise<PlatformMessage[]> {
    const list = await this.api<{ order?: string[]; posts?: Record<string, MmPost> }>("GET", `/posts/${encodeURIComponent(root)}/thread`);
    const kind = (await this.channel(channel)).kind;
    const posts = Object.values(list.posts ?? {}).sort((a, b) => a.create_at - b.create_at);
    const first = posts.find((p) => p.id === root);
    const rest = posts.filter((p) => p.id !== root).slice(-Math.max(1, limit - 1));
    return [...(first ? [first] : []), ...rest].map((p) => this.toMessage(p, kind));
  }

  async history(channel: string, options: { limit: number; before?: string }): Promise<PlatformMessage[]> {
    const before = options.before ? `&before=${encodeURIComponent(options.before)}` : "";
    // Replies come mixed with the rest: ask for more, keep the messages that start something.
    const perPage = Math.min(200, options.limit * 3);
    const list = await this.api<{ order?: string[]; posts?: Record<string, MmPost> }>(
      "GET",
      `/channels/${encodeURIComponent(channel)}/posts?per_page=${perPage}${before}`,
    );
    const kind = (await this.channel(channel)).kind;
    return (list.order ?? [])
      .map((id) => list.posts?.[id])
      .filter((p): p is MmPost => Boolean(p) && !p!.root_id)
      .slice(0, options.limit)
      .map((p) => this.toMessage(p, kind));
  }

  async createdMs(_channel: string, message: string): Promise<number | undefined> {
    return (await this.api<MmPost>("GET", `/posts/${encodeURIComponent(message)}`)).create_at;
  }

  async openDm(user: string): Promise<string> {
    const me = await this.me();
    return (await this.api<MmChannel>("POST", "/channels/direct", [me.id, user])).id;
  }

  async react(_channel: string, message: string, emoji: string, on: boolean): Promise<void> {
    const me = await this.me();
    if (on) await this.api("POST", "/reactions", { user_id: me.id, post_id: message, emoji_name: emoji });
    else await this.api("DELETE", `/users/${me.id}/posts/${encodeURIComponent(message)}/reactions/${encodeURIComponent(emoji)}`);
  }

  async file(id: string): Promise<(PlatformFile & { channel: string }) | undefined> {
    let info: MmFileInfo;
    try {
      info = await this.api<MmFileInfo>("GET", `/files/${encodeURIComponent(id)}/info`);
    } catch (error) {
      // Gone, or shared where the bot is not: for the agent, there is no such file.
      if (["not_found", "not_in_channel"].includes(slackErrorCode(error) ?? "")) return undefined;
      throw error;
    }
    if (info.delete_at) return undefined;
    // An older server does not say where a file was shared: its post does.
    const channel = info.channel_id || (info.post_id ? (await this.api<MmPost>("GET", `/posts/${encodeURIComponent(info.post_id)}`)).channel_id : undefined);
    return channel ? { ...toFile(info), channel } : undefined;
  }

  /** The token goes to the configured server and nowhere else: a redirect is not followed. */
  async download(id: string, maxBytes: number): Promise<{ bytes: Buffer; contentType: string }> {
    const res = await this.http(`${this.base}/api/v4/files/${encodeURIComponent(id)}`, {
      headers: { Authorization: `Bearer ${this.options.token}` },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`download failed (${res.status})`);
    const reader = res.body?.getReader();
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = Number(res.headers.get("content-length") ?? 0) > maxBytes;
    // Stop as soon as the limit is passed, whatever the server announced.
    while (reader && !tooLarge) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      tooLarge = size > maxBytes;
      chunks.push(Buffer.from(value));
    }
    if (tooLarge) {
      await reader?.cancel().catch(() => undefined);
      throw new Error("file too large");
    }
    return { bytes: Buffer.concat(chunks), contentType: res.headers.get("content-type") ?? "" };
  }

  /** A post may name its files by ID only: ask what they are, so that an image can be looked at. */
  private async described(message: PlatformMessage): Promise<PlatformMessage> {
    if (!message.files?.some((f) => !f.mimetype)) return message;
    const files = await Promise.all(
      message.files.slice(0, 10).map(async (f) => {
        if (f.mimetype) return f;
        const info = await this.api<MmFileInfo>("GET", `/files/${encodeURIComponent(f.id)}/info`).catch(() => undefined);
        return info ? toFile(info) : f;
      }),
    );
    return { ...message, files };
  }

  private toMessage(post: MmPost, kind: ChannelKind): PlatformMessage {
    const props = post.props ?? {};
    const username = this.self?.username;
    const text = post.message ?? "";
    const called = username ? new RegExp(`(^|[^\\w.-])@${escapeRegExp(username)}(?![\\w-])`, "i") : undefined;
    const mine = post.user_id === this.self?.id;
    return {
      id: post.id,
      channel: post.channel_id,
      channelKind: kind,
      user: post.user_id,
      isBot: props.from_bot === "true" || props.from_webhook === "true",
      postedAs: mine && typeof props[POSTED_AS] === "string" ? (props[POSTED_AS] as string) : undefined,
      text: called ? text.replace(called, "$1").trim() : text,
      createdMs: post.create_at,
      root: post.root_id || undefined,
      mentionsMe: called ? called.test(text) : false,
      system: Boolean(post.type && post.type.startsWith("system_")),
      files: filesOf(post),
    };
  }

  async start(onMessage: (message: PlatformMessage) => Promise<void>): Promise<void> {
    await this.me();
    this.stopped = false;
    this.open(onMessage);
  }

  private open(onMessage: (message: PlatformMessage) => Promise<void>): void {
    const log = this.options.log ?? (() => undefined);
    const socket = (this.options.connect ?? defaultConnect)(`${this.base.replace(/^http/, "ws")}/api/v4/websocket`);
    this.socket = socket;
    socket.onopen = () => {
      this.delay = this.options.retryMs ?? 1000;
      socket.send(JSON.stringify({ seq: 1, action: "authentication_challenge", data: { token: this.options.token } }));
      log("mattermost_connected", {});
    };
    socket.onmessage = (event) => {
      let frame: { event?: string; data?: Record<string, unknown> };
      try {
        frame = JSON.parse(String(event.data)) as typeof frame;
      } catch {
        return;
      }
      if (frame.event !== "posted" || typeof frame.data?.post !== "string") return;
      let post: MmPost;
      try {
        post = JSON.parse(frame.data.post) as MmPost;
      } catch {
        return;
      }
      const kind = KIND[String(frame.data.channel_type ?? "")] ?? "private";
      void this.described(this.toMessage(post, kind))
        .then(onMessage)
        .catch((error: unknown) =>
          log("mattermost_handler_error", { error: error instanceof Error ? error.message : String(error) }),
        );
    };
    socket.onerror = () => undefined;
    socket.onclose = () => {
      if (this.stopped || this.socket !== socket) return;
      const wait = this.delay;
      this.delay = Math.min(30_000, this.delay * 2);
      log("mattermost_disconnected", { retryInMs: wait });
      const timer = setTimeout(() => {
        if (!this.stopped) this.open(onMessage);
      }, wait);
      timer.unref?.();
    };
  }

  async stop(): Promise<void> {
    this.stopped = true;
    this.socket?.close();
    this.socket = undefined;
  }
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Text files a server may not know the type of: it names a type by the extension, when it knows it. */
const BY_EXTENSION: Record<string, string> = {
  txt: "text/plain",
  log: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  yaml: "application/yaml",
  yml: "application/yaml",
  xml: "application/xml",
};

function toFile(info: MmFileInfo): PlatformFile {
  const extension = (info.extension || info.name?.split(".").pop() || "").replace(/^\./, "").toLowerCase();
  // "text/plain; charset=utf-8" is "text/plain".
  const named = (info.mime_type ?? "").split(";")[0]!.trim().toLowerCase();
  return { id: info.id, name: info.name, mimetype: named || BY_EXTENSION[extension], size: info.size };
}

/** The files of a post: described in its metadata when the server sends it, by ID only otherwise. */
function filesOf(post: MmPost): PlatformFile[] | undefined {
  const described = (post.metadata?.files ?? []).filter((f) => f && typeof f.id === "string" && !f.delete_at);
  if (described.length > 0) return described.map(toFile);
  const ids = (post.file_ids ?? []).filter((id) => typeof id === "string" && id);
  return ids.length > 0 ? ids.map((id) => ({ id })) : undefined;
}

function displayName(u: MmUser): string {
  return u.nickname || [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username;
}

function toUser(u: MmUser): PlatformUser {
  const tz = u.timezone;
  const automatic = tz?.useAutomaticTimezone === true || tz?.useAutomaticTimezone === "true";
  return {
    id: u.id,
    name: displayName(u),
    title: u.position || undefined,
    timezone: (automatic ? tz?.automaticTimezone : tz?.manualTimezone) || undefined,
    isBot: Boolean(u.is_bot),
  };
}
