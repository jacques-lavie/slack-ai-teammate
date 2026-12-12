/**
 * Other chat platforms, behind the same agents.
 *
 * The agents of this project were written against Slack's Web API. Rather than rewrite them,
 * each other platform gets a small driver (read a thread, post a message, look someone up) and
 * this file presents that driver to the agents as the part of Slack's client they use. The rules
 * that hold in Slack hold here because the same code enforces them.
 *
 * Experimental: see the README for what each platform does and does not do yet.
 */
import { createHash } from "node:crypto";
import type { WebClient } from "@slack/web-api";
import type { Approvals } from "../approvals.js";
import type { IncomingMessage } from "../router.js";
import type { FileFetcher, RawMessage } from "../slack.js";
import type { JsonStore } from "../store.js";

export type ChannelKind = "public" | "private" | "dm" | "group";

export interface PlatformUser {
  id: string;
  name: string;
  title?: string;
  timezone?: string;
  isBot: boolean;
}

export interface PlatformChannel {
  id: string;
  name?: string;
  kind: ChannelKind;
  /** For a direct conversation: the person on the other side. */
  dmUser?: string;
}

/** A file attached to a message. */
export interface PlatformFile {
  id: string;
  name?: string;
  mimetype?: string;
  size?: number;
}

export interface PlatformMessage {
  id: string;
  channel: string;
  channelKind: ChannelKind;
  user?: string;
  isBot?: boolean;
  /** The name a message was posted under, when it is not its author's (a guest, a fantôme). */
  postedAs?: string;
  text: string;
  createdMs: number;
  /** The first message of the thread, when this one is a reply. */
  root?: string;
  /** The platform's own way of saying "this message calls the agent". */
  mentionsMe?: boolean;
  /** Joins, leaves, renames: never a turn. */
  system?: boolean;
  files?: PlatformFile[];
}

/** What a platform must be able to do. Optional methods are simply not offered when missing. */
export interface ChatDriver {
  readonly platform: string;
  me(): Promise<{ id: string; name: string; url: string }>;
  start(onMessage: (message: PlatformMessage) => Promise<void>): Promise<void>;
  stop(): Promise<void>;
  post(input: { channel: string; text: string; root?: string; as?: string }): Promise<{ id: string; createdMs: number }>;
  /** A thread, oldest first, its first message included. */
  thread(channel: string, root: string, limit: number): Promise<PlatformMessage[]>;
  /** The last messages of a conversation, newest first, replies in threads left out. */
  history(channel: string, options: { limit: number; before?: string }): Promise<PlatformMessage[]>;
  channel(id: string): Promise<PlatformChannel>;
  user(id: string): Promise<PlatformUser>;
  /** When a message was written, for a thread whose first message was never seen. */
  createdMs?(channel: string, message: string): Promise<number | undefined>;
  members?(channel: string): Promise<string[]>;
  people?(): Promise<PlatformUser[]>;
  openDm?(user: string): Promise<string>;
  react?(channel: string, message: string, emoji: string, on: boolean): Promise<void>;
  update?(channel: string, message: string, text: string): Promise<void>;
  /** A file and the conversation it was shared in, or nothing when it is not attached to a message. */
  file?(id: string): Promise<(PlatformFile & { channel: string }) | undefined>;
  /** The bytes of a file. Refuses before reading when the file is larger than `maxBytes`. */
  download?(id: string, maxBytes: number): Promise<{ bytes: Buffer; contentType: string }>;
}

/** An error the agents read like one of Slack's: `slackErrorCode(error)` gives the code. */
export const platformError = (code: string): Error => Object.assign(new Error(code), { data: { error: code } });

// ---------------------------------------------------------------- identifiers

interface IdTable {
  /** Slack-shaped ID -> the platform's own. */
  ids: Record<string, string>;
  /** "channel:ts" -> the platform's message ID. */
  ts: Record<string, string>;
  /** "channel|message" -> ts. */
  back: Record<string, string>;
}

const emptyTable = (): IdTable => ({ ids: {}, ts: {}, back: {} });
const PREFIX: Record<ChannelKind, string> = { public: "C", private: "G", dm: "D", group: "G" };
const ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ0123456789";
const MAX_MESSAGES = 20_000;
const MAX_FILES = 5_000;

/** Sixteen characters drawn from a hash: the same ID always gives the same code. */
function code(native: string): string {
  const hash = createHash("sha256").update(native).digest();
  let out = "";
  for (let i = 0; i < 16; i++) out += ALPHABET[hash[i]! % 32];
  return out;
}

/** The Slack-shaped user ID of a platform user. It never changes, so it can be written in the config. */
export const userIdFor = (native: string): string => `U${code(native)}`;
/** The Slack-shaped ID of a conversation. */
export const channelIdFor = (native: string, kind: ChannelKind): string => `${PREFIX[kind]}${code(native)}`;

/**
 * The config, the stores and the agents all speak in Slack-shaped IDs (U…, C…, and a "ts" per
 * message). This table translates both ways, and remembers which message a ts stands for.
 */
export class IdMap {
  private table: IdTable;
  private readonly byNative = new Map<string, string>();
  /** Slack-shaped file ID -> the platform's own. Kept in memory: a file is met again with its message. */
  private readonly files = new Map<string, string>();
  private dirty = false;
  private timer?: NodeJS.Timeout;

  constructor(private readonly store: JsonStore<IdTable>) {
    const read = store.read();
    this.table = { ids: read.ids ?? {}, ts: read.ts ?? {}, back: read.back ?? {} };
    for (const [synthetic, native] of Object.entries(this.table.ids)) this.byNative.set(native, synthetic);
  }

  private remember(synthetic: string, native: string): string {
    if (this.table.ids[synthetic] !== native) {
      this.table.ids[synthetic] = native;
      this.byNative.set(native, synthetic);
      this.touch();
    }
    return synthetic;
  }

  user(native: string): string {
    return this.remember(userIdFor(native), native);
  }

  channel(native: string, kind: ChannelKind): string {
    return this.byNative.get(native) ?? this.remember(channelIdFor(native, kind), native);
  }

  /** The platform's own ID behind a Slack-shaped one, if this process ever met it. */
  native(synthetic: string): string | undefined {
    return this.table.ids[synthetic];
  }

  /** The Slack-shaped ID of a file (F…), which the agent reads in a transcript and gives back to read it. */
  file(native: string): string {
    const synthetic = `F${code(native)}`;
    this.files.delete(synthetic);
    this.files.set(synthetic, native);
    if (this.files.size > MAX_FILES) this.files.delete(this.files.keys().next().value!);
    return synthetic;
  }

  nativeFile(synthetic: string): string | undefined {
    return this.files.get(synthetic);
  }

  /** The ts of a message: seconds, a dot, then the milliseconds and a counter that breaks ties. */
  ts(channel: string, message: string, createdMs: number): string {
    const known = this.table.back[`${channel}|${message}`];
    if (known) return known;
    const ms = Math.max(0, Math.floor(createdMs));
    const head = `${Math.floor(ms / 1000)}.${String(ms % 1000).padStart(3, "0")}`;
    let n = 0;
    let ts = `${head}000`;
    while (this.table.ts[`${channel}:${ts}`] !== undefined) ts = `${head}${String((n += 1)).padStart(3, "0")}`;
    this.table.ts[`${channel}:${ts}`] = message;
    this.table.back[`${channel}|${message}`] = ts;
    this.prune();
    this.touch();
    return ts;
  }

  knownTs(channel: string, message: string): string | undefined {
    return this.table.back[`${channel}|${message}`];
  }

  message(channel: string, ts: string): string | undefined {
    return this.table.ts[`${channel}:${ts}`];
  }

  private prune(): void {
    const keys = Object.keys(this.table.ts);
    if (keys.length <= MAX_MESSAGES) return;
    for (const key of keys.slice(0, keys.length - MAX_MESSAGES + 2000)) {
      const message = this.table.ts[key]!;
      delete this.table.ts[key];
      delete this.table.back[`${key.slice(0, key.indexOf(":"))}|${message}`];
    }
  }

  private touch(): void {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 1500);
    this.timer.unref();
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.dirty) return;
    this.dirty = false;
    this.store.write(this.table);
  }
}

export const newIdTable = emptyTable;

// ---------------------------------------------------------------- text

const unescape = (text: string): string => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Slack's own formatting, which the agents write, turned into the Markdown other platforms read. */
export async function slackToMarkdown(text: string, nameOf: (userId: string) => Promise<string | undefined>): Promise<string> {
  const names = new Map<string, string>();
  for (const [, id] of text.matchAll(/<@([A-Z0-9]+)>/g)) {
    if (id && !names.has(id)) names.set(id, (await nameOf(id).catch(() => undefined)) ?? "");
  }
  const segments = text.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return segments
    .map((segment, i) => {
      if (i % 2 === 1) return segment; // code: leave untouched
      return unescape(
        segment
          .replace(/<@([A-Z0-9]+)>/g, (_, id: string) => (names.get(id) ? `@${names.get(id)}` : ""))
          .replace(/<!(?:channel|here|everyone)>/g, "")
          .replace(/<(https?:\/\/[^|>\s]+)\|([^>\n]+)>/g, "[$2]($1)")
          .replace(/<(https?:\/\/[^|>\s]+)>/g, "$1")
          .replace(/(^|[^\w*])\*(?=\S)([^*\n]+?)\*(?![\w*])/g, "$1**$2**")
          .replace(/(^|[^\w~])~(?=\S)([^~\n]+?)~(?![\w~])/g, "$1~~$2~~")
          .replace(/^(\s*)•\s+/gm, "$1- "),
      );
    })
    .join("");
}

// ---------------------------------------------------------------- messages

const CHANNEL_TYPE: Record<ChannelKind, string> = { public: "channel", private: "group", dm: "im", group: "mpim" };

/** A platform message, as the agents expect to receive one. */
export async function toIncoming(driver: ChatDriver, ids: IdMap, botUserId: string, m: PlatformMessage): Promise<IncomingMessage> {
  const channel = ids.channel(m.channel, m.channelKind);
  let threadTs: string | undefined;
  if (m.root && m.root !== m.id) {
    threadTs = ids.knownTs(channel, m.root);
    if (!threadTs) {
      const created = await driver.createdMs?.(m.channel, m.root).catch(() => undefined);
      threadTs = ids.ts(channel, m.root, created ?? m.createdMs - 1);
    }
  }
  const tag = `<@${botUserId}>`;
  return {
    channel,
    channelType: CHANNEL_TYPE[m.channelKind],
    user: m.user ? ids.user(m.user) : undefined,
    text: m.mentionsMe && !m.text.includes(tag) ? `${tag} ${m.text}`.trim() : m.text,
    ts: ids.ts(channel, m.id, m.createdMs),
    threadTs,
    subtype: m.system ? "channel_join" : undefined,
    botId: m.isBot ? `B${code(m.user ?? m.id)}` : undefined,
    files: m.files?.length ? m.files.map((f) => ({ id: ids.file(f.id), name: f.name, mimetype: f.mimetype, size: f.size })) : undefined,
  };
}

function toRaw(ids: IdMap, channel: string, m: PlatformMessage): RawMessage {
  const ts = ids.ts(channel, m.id, m.createdMs);
  const root = m.root && m.root !== m.id ? ids.knownTs(channel, m.root) : undefined;
  const files = m.files?.length ? m.files.map((f) => ({ id: ids.file(f.id), name: f.name })) : undefined;
  const base: RawMessage = { ts, text: m.text, thread_ts: root, subtype: m.system ? "channel_join" : undefined, files };
  // A message posted under another name reads like Slack's: no author, a name, a bot.
  if (m.postedAs) return { ...base, username: m.postedAs, bot_id: `B${code(m.user ?? m.id)}`, subtype: "bot_message" };
  return { ...base, user: m.user ? ids.user(m.user) : undefined, bot_id: m.isBot ? `B${code(m.user ?? m.id)}` : undefined };
}

// ---------------------------------------------------------------- the client the agents see

type Args = Record<string, unknown>;
const str = (value: unknown): string | undefined => (typeof value === "string" && value ? value : undefined);

/**
 * The part of Slack's WebClient that the agents call, served by a driver. What a platform
 * cannot do fails with "not_supported", which the tools report as they report any Slack error.
 */
export function slackFacade(driver: ChatDriver, ids: IdMap): WebClient {
  const need = (synthetic: unknown, what: "channel" | "user"): string => {
    const native = typeof synthetic === "string" ? ids.native(synthetic) : undefined;
    if (!native) throw platformError(`${what}_not_found`);
    return native;
  };
  const nameOf = async (userId: string): Promise<string | undefined> => {
    const native = ids.native(userId);
    return native ? (await driver.user(native)).name : undefined;
  };
  const unsupported = async (): Promise<never> => {
    throw platformError("not_supported");
  };

  const client = {
    auth: {
      test: async () => {
        const me = await driver.me();
        return { ok: true, user_id: ids.user(me.id), user: me.name, url: me.url };
      },
    },
    chat: {
      postMessage: async (args: Args) => {
        const channel = String(args.channel);
        const native = need(channel, "channel");
        const threadTs = str(args.thread_ts);
        const root = threadTs ? ids.message(channel, threadTs) : undefined;
        if (threadTs && !root) throw platformError("thread_not_found");
        const text = await slackToMarkdown(String(args.text ?? ""), nameOf);
        const posted = await driver.post({ channel: native, text, root, as: str(args.username) });
        return { ok: true, channel, ts: ids.ts(channel, posted.id, posted.createdMs) };
      },
      update: async (args: Args) => {
        if (!driver.update) return unsupported();
        const channel = String(args.channel);
        const message = ids.message(channel, String(args.ts));
        if (!message) throw platformError("message_not_found");
        await driver.update(need(channel, "channel"), message, await slackToMarkdown(String(args.text ?? ""), nameOf));
        return { ok: true };
      },
      postEphemeral: unsupported,
      scheduleMessage: unsupported,
    },
    reactions: {
      add: async (args: Args) => react(args, true),
      remove: async (args: Args) => react(args, false),
    },
    conversations: {
      info: async (args: Args) => {
        const c = await driver.channel(need(args.channel, "channel"));
        const direct = c.kind === "dm";
        return {
          ok: true,
          channel: {
            id: String(args.channel),
            name: c.name,
            is_im: direct,
            is_mpim: c.kind === "group",
            // Membership is checked for every channel: on these platforms "public" means public
            // to one team, not to everyone who can write to the agent.
            is_private: !direct && c.kind !== "group",
            is_channel: false,
            user: direct && c.dmUser ? ids.user(c.dmUser) : undefined,
          },
        };
      },
      members: async (args: Args) => {
        if (!driver.members) return unsupported();
        const members = await driver.members(need(args.channel, "channel"));
        return { ok: true, members: members.map((m) => ids.user(m)) };
      },
      history: async (args: Args) => {
        const channel = String(args.channel);
        const latest = str(args.latest);
        const messages = await driver.history(need(channel, "channel"), {
          limit: typeof args.limit === "number" ? args.limit : 20,
          before: latest ? ids.message(channel, latest) : undefined,
        });
        return { ok: true, messages: messages.map((m) => toRaw(ids, channel, m)) };
      },
      replies: async (args: Args) => {
        const channel = String(args.channel);
        const root = ids.message(channel, String(args.ts));
        if (!root) throw platformError("thread_not_found");
        const messages = await driver.thread(need(channel, "channel"), root, typeof args.limit === "number" ? args.limit : 60);
        // The first message carries its own ts as the thread's, as in Slack.
        for (const m of messages) if (m.id === root) ids.ts(channel, m.id, m.createdMs);
        return { ok: true, messages: messages.map((m) => toRaw(ids, channel, m)) };
      },
      list: async () => ({ ok: true, channels: [] }),
      join: unsupported,
      open: async (args: Args) => {
        if (!driver.openDm) return unsupported();
        const native = await driver.openDm(need(args.users, "user"));
        return { ok: true, channel: { id: ids.channel(native, "dm") } };
      },
    },
    users: {
      info: async (args: Args) => {
        const u = await driver.user(need(args.user, "user"));
        return { ok: true, user: toSlackUser(ids, u) };
      },
      list: async () => ({ ok: true, members: ((await driver.people?.()) ?? []).map((u) => toSlackUser(ids, u)) }),
    },
    files: {
      // As Slack does, a file comes with the conversation it was shared in: the tool that reads
      // it checks that the person asking can see that conversation.
      info: async (args: Args) => {
        const native = typeof args.file === "string" ? ids.nativeFile(args.file) : undefined;
        const found = native && driver.file ? await driver.file(native) : undefined;
        if (!found) return { ok: true, file: undefined };
        const kind = (await driver.channel(found.channel)).kind;
        return {
          ok: true,
          file: { id: String(args.file), name: found.name, mimetype: found.mimetype, size: found.size, channels: [ids.channel(found.channel, kind)] },
        };
      },
    },
    search: { messages: unsupported },
  };

  async function react(args: Args, on: boolean): Promise<{ ok: boolean }> {
    if (!driver.react) return { ok: true };
    const channel = String(args.channel);
    const message = ids.message(channel, String(args.timestamp));
    if (!message) return { ok: false };
    await driver.react(need(channel, "channel"), message, String(args.name ?? ""), on);
    return { ok: true };
  }

  return client as unknown as WebClient;
}

function toSlackUser(ids: IdMap, u: PlatformUser): Record<string, unknown> {
  return { id: ids.user(u.id), real_name: u.name, is_bot: u.isBot, tz: u.timezone, profile: { display_name: u.name, title: u.title } };
}

/** Fetch a file through the driver, which sends its token to its own server only. */
export function platformFiles(driver: ChatDriver, ids: IdMap): FileFetcher | undefined {
  if (!driver.download) return undefined;
  return async (file, maxBytes) => {
    const native = ids.nativeFile(file.id);
    if (!native) throw new Error("file not found");
    return driver.download!(native, maxBytes);
  };
}

/**
 * Asking a human for a go-ahead is done with buttons in Slack. Until a platform has its own
 * way, a tool that needs one is refused there, and says why.
 */
export const NO_APPROVALS = {
  request: async () => "unavailable" as const,
  resolve: async () => ({}),
} as unknown as Approvals;
