import type { WebClient } from "@slack/web-api";

export type ConversationType = "public_channel" | "private_channel" | "dm" | "group_dm";

export interface ConversationInfo {
  id: string;
  name?: string;
  type: ConversationType;
  /** Shared with another organisation (Slack Connect). */
  isExtShared: boolean;
  /** For a DM: the person on the other side. */
  dmUser?: string;
}

export interface UserInfo {
  id: string;
  name: string;
  title?: string;
  timezone?: string;
  isBot: boolean;
}

/** The fields of a Slack message this project reads. */
export interface RawMessage {
  ts?: string;
  user?: string;
  bot_id?: string;
  username?: string;
  text?: string;
  thread_ts?: string;
  subtype?: string;
  reply_count?: number;
  files?: { id?: string; name?: string | null }[];
}

interface Cached<T> {
  value: T;
  expires: number;
}

const MINUTE = 60_000;

export const slackErrorCode = (error: unknown): string | undefined =>
  (error as { data?: { error?: string } } | undefined)?.data?.error;

/**
 * The agent could not read a conversation because it is not one of its members: Slack answers
 * "not_in_channel" for a public channel, and "channel_not_found" for a private one the agent
 * was never added to.
 */
export const notAMember = (error: unknown): boolean => ["not_in_channel", "channel_not_found"].includes(slackErrorCode(error) ?? "");

/** What a turn carries in place of the earlier messages when the agent could not read them. */
export const UNREAD_LINE =
  '<earlier_messages unread="you are not a member of this conversation: what was said before this message could not be read"/>';

/**
 * Know where you are, for the agents that read one thread and nothing else (a guest of le salon,
 * the founder's persona, a fantôme). `who` is the account to add: they all post through it.
 */
export const whereYouAre = (who: string): string =>
  [
    "# Know where you are",
    "Each turn names the conversation you are in (a public channel, a private channel, a direct message, a group message) and " +
      "gives you what was said before. When it says the earlier messages could not be read, you are answering in a place " +
      `${who} is not a member of: you see the new message and nothing before it. Then you do not pretend. You answer what ` +
      "the message itself lets you answer, you say in one clause that you do not see what came before, and you ask that " +
      `${who} be added to the conversation so that it can be read (in Slack, someone types /invite and the name). You ask ` +
      "once per thread, and you never guess what was said before.",
  ].join("\n");

/** Cached lookups of people and conversations. */
export class SlackDirectory {
  private readonly users = new Map<string, Cached<UserInfo>>();
  private readonly conversations = new Map<string, Cached<ConversationInfo>>();
  private readonly memberSets = new Map<string, Cached<Set<string>>>();
  private allUsers?: Cached<UserInfo[]>;

  constructor(
    private readonly client: WebClient,
    /** Workspace URL from auth.test, e.g. https://example.slack.com/ */
    private readonly teamUrl: string,
    private readonly now: () => number = Date.now,
  ) {}

  private fresh<T>(entry: Cached<T> | undefined): T | undefined {
    return entry && entry.expires > this.now() ? entry.value : undefined;
  }

  async user(id: string): Promise<UserInfo> {
    const cached = this.fresh(this.users.get(id));
    if (cached) return cached;
    let info: UserInfo = { id, name: id, isBot: false };
    try {
      const res = await this.client.users.info({ user: id });
      const u = res.user;
      if (u) info = toUserInfo(u, id);
    } catch {
      // Unknown or deleted user: fall back to the ID.
    }
    this.users.set(id, { value: info, expires: this.now() + 60 * MINUTE });
    return info;
  }

  /** Everyone in the workspace, without bots and deactivated accounts. */
  async people(): Promise<UserInfo[]> {
    const cached = this.fresh(this.allUsers);
    if (cached) return cached;
    const people: UserInfo[] = [];
    let cursor: string | undefined;
    do {
      const res = await this.client.users.list({ limit: 200, cursor });
      for (const u of res.members ?? []) {
        if (!u.id || u.deleted || u.is_bot || u.id === "USLACKBOT") continue;
        people.push(toUserInfo(u, u.id));
      }
      cursor = res.response_metadata?.next_cursor || undefined;
    } while (cursor);
    this.allUsers = { value: people, expires: this.now() + 30 * MINUTE };
    return people;
  }

  async conversation(id: string): Promise<ConversationInfo> {
    const cached = this.fresh(this.conversations.get(id));
    if (cached) return cached;
    const res = await this.client.conversations.info({ channel: id });
    const c = res.channel ?? {};
    const type: ConversationType = c.is_im
      ? "dm"
      : c.is_mpim
        ? "group_dm"
        : c.is_private || c.is_group
          ? "private_channel"
          : "public_channel";
    const info: ConversationInfo = {
      id,
      name: c.name ?? undefined,
      type,
      isExtShared: Boolean(c.is_ext_shared || c.is_pending_ext_shared),
      // The API returns `user` for a DM; the published type omits it.
      dmUser: c.is_im ? (c as { user?: string }).user : undefined,
    };
    this.conversations.set(id, { value: info, expires: this.now() + 5 * MINUTE });
    return info;
  }

  async members(id: string): Promise<Set<string>> {
    const cached = this.fresh(this.memberSets.get(id));
    if (cached) return cached;
    const members = new Set<string>();
    let cursor: string | undefined;
    do {
      const res = await this.client.conversations.members({ channel: id, limit: 1000, cursor });
      for (const m of res.members ?? []) members.add(m);
      cursor = res.response_metadata?.next_cursor || undefined;
    } while (cursor);
    this.memberSets.set(id, { value: members, expires: this.now() + 5 * MINUTE });
    return members;
  }

  permalink(channel: string, ts: string, threadTs?: string): string {
    const base = `${this.teamUrl.replace(/\/$/, "")}/archives/${channel}/p${ts.replace(".", "")}`;
    return threadTs && threadTs !== ts ? `${base}?thread_ts=${threadTs}&cid=${channel}` : base;
  }
}

function toUserInfo(
  u: { real_name?: string; name?: string; is_bot?: boolean; tz?: string; profile?: { display_name?: string; real_name?: string; title?: string } },
  id: string,
): UserInfo {
  return {
    id,
    name: u.profile?.display_name || u.real_name || u.profile?.real_name || u.name || id,
    title: u.profile?.title || undefined,
    timezone: u.tz || undefined,
    isBot: Boolean(u.is_bot),
  };
}

export type VisibilityResult = { ok: true; info: ConversationInfo } | { ok: false; reason: string };

/**
 * One rule for everything the agent reads on someone's behalf: a person only gets, through
 * the agent, what that person could open in Slack themselves.
 */
export class Visibility {
  constructor(
    private readonly dir: SlackDirectory,
    private readonly options: { denyChannels: string[]; allowSharedChannels: boolean },
  ) {}

  async check(channelId: string, requesterId: string): Promise<VisibilityResult> {
    if (this.options.denyChannels.includes(channelId)) {
      return { ok: false, reason: "this conversation is off-limits to the agent" };
    }
    let info: ConversationInfo;
    try {
      info = await this.dir.conversation(channelId);
    } catch {
      return { ok: false, reason: "conversation not found, or the agent is not in it" };
    }
    if (info.isExtShared && !this.options.allowSharedChannels) {
      return { ok: false, reason: "channels shared with another organisation are off-limits" };
    }
    if (info.type === "public_channel") return { ok: true, info };
    if (info.type === "dm") {
      return info.dmUser === requesterId
        ? { ok: true, info }
        : { ok: false, reason: "this is someone else's direct conversation" };
    }
    try {
      const members = await this.dir.members(channelId);
      return members.has(requesterId)
        ? { ok: true, info }
        : { ok: false, reason: "the person asking is not a member of this private conversation" };
    } catch {
      return { ok: false, reason: "the agent is not a member of this private conversation" };
    }
  }
}

const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text);

function shortDate(ts: string, timezone: string): string {
  const date = new Date(Number(ts.split(".")[0]) * 1000);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Render Slack messages as transcript lines, oldest first. */
export async function renderTranscript(
  dir: SlackDirectory,
  messages: RawMessage[],
  options: { botUserId: string; timezone: string; maxChars?: number },
): Promise<string[]> {
  const lines: string[] = [];
  for (const m of messages) {
    if (!m.ts || m.subtype === "channel_join" || m.subtype === "channel_leave") continue;
    let author: string;
    if (m.user === options.botUserId) author = "You";
    else if (m.user) {
      const u = await dir.user(m.user);
      author = u.isBot ? `${u.name} (bot)` : u.name;
    } else author = `${m.username ?? "app"} (bot)`;
    const files = (m.files ?? [])
      .filter((f) => f.id)
      .map((f) => ` [file ${f.id} "${f.name ?? ""}"]`)
      .join("");
    lines.push(`[${shortDate(m.ts, options.timezone)}] ${author}: ${clip(m.text ?? "", options.maxChars ?? 1500)}${files}`);
  }
  return lines;
}

/**
 * Download a file hosted by Slack. The bot token is only ever sent to Slack's own file
 * host, and redirects are not followed.
 */
export async function downloadSlackFile(
  url: string,
  botToken: string,
  maxBytes: number,
): Promise<{ bytes: Buffer; contentType: string }> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== "files.slack.com") {
    throw new Error("not a Slack-hosted file");
  }
  const res = await fetch(parsed, {
    headers: { Authorization: `Bearer ${botToken}` },
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > maxBytes) throw new Error("file too large");
  return { bytes, contentType: res.headers.get("content-type") ?? "" };
}

/**
 * How the bytes of a shared file are fetched. Slack's way is `slackFiles`; another platform
 * brings its own, which sends its token to its own server and nowhere else.
 */
export type FileFetcher = (file: { id: string; url?: string }, maxBytes: number) => Promise<{ bytes: Buffer; contentType: string }>;

export const slackFiles =
  (botToken: string): FileFetcher =>
  async (file, maxBytes) => {
    if (!file.url) throw new Error("not a Slack-hosted file");
    return downloadSlackFile(file.url, botToken, maxBytes);
  };

/**
 * Can this type be read as text? Named types only: "xml" anywhere in the name would let a
 * Word or an Excel file through, which is a zip archive.
 */
export const readableAsText = (mimetype: string): boolean =>
  /^text\/|^application\/(json|x-ndjson|xml|csv|javascript|x-javascript|yaml|x-yaml|toml|x-sh|sql)\b|\+(json|xml)\b/.test(mimetype.toLowerCase());
