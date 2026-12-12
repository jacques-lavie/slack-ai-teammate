/**
 * Microsoft Teams, through the Bot Framework's REST protocol and nothing else: no SDK.
 *
 * Teams calls the bot over HTTPS (POST /api/messages, signed by the Bot Framework); the bot
 * answers by calling the service URL that came with the message. So this one needs a public
 * HTTPS address in front of it, which Slack and Mattermost do not.
 *
 * Experimental. Known differences with Slack:
 *  - in a channel, Teams gives a bot the messages that mention it, and nothing else unless the
 *    app was granted the resource-specific consent to read channel messages;
 *  - a bot cannot read history: the agent knows what it received since it started, no more;
 *  - a bot posts under its own name only: a guest or a fantôme is named by the first line;
 *  - no buttons yet, no reactions, no files, and no thread in a personal chat.
 */
import { createPublicKey, verify as verifySignature } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { ChannelKind, ChatDriver, PlatformChannel, PlatformMessage, PlatformUser } from "./bridge.js";
import { platformError } from "./bridge.js";

export interface TeamsOptions {
  /** The bot's Microsoft App ID, and its client secret. */
  appId: string;
  appPassword: string;
  /** The tenant of a single-tenant bot. Left out: the Bot Framework's own, for a multi-tenant bot. */
  tenantId?: string;
  /** The name Teams shows for the bot. */
  botName: string;
  port?: number;
  path?: string;
  /** Overrides for tests. */
  openIdUrl?: string;
  loginUrl?: string;
  allowInsecureServiceUrl?: boolean;
  fetch?: typeof fetch;
  now?: () => number;
  log?: (event: string, fields: Record<string, unknown>) => void;
}

export interface Activity {
  type?: string;
  id?: string;
  timestamp?: string;
  serviceUrl?: string;
  channelId?: string;
  from?: { id?: string; name?: string };
  recipient?: { id?: string; name?: string };
  conversation?: { id?: string; conversationType?: string; name?: string };
  text?: string;
  entities?: { type?: string; text?: string; mentioned?: { id?: string; name?: string } }[];
  channelData?: { channel?: { id?: string; name?: string }; team?: { id?: string; name?: string } };
}

interface Jwk {
  kid?: string;
  kty?: string;
  n?: string;
  e?: string;
  endorsements?: string[];
}

const OPEN_ID = "https://login.botframework.com/v1/.well-known/openidconfiguration";
const LOGIN = "https://login.microsoftonline.com";
const ISSUER = "https://api.botframework.com";
const SCOPE = "https://api.botframework.com/.default";
const SKEW_S = 300;
const MAX_SEEN = 400;
const MAX_CONVERSATIONS = 500;

const KIND: Record<string, ChannelKind> = { personal: "dm", groupChat: "group", channel: "public" };

/** "19:abc@thread.tacv2;messageid=1700000000123" -> the channel, and the message that opened the thread. */
export function splitConversation(id: string): { channel: string; root?: string } {
  const at = id.indexOf(";messageid=");
  return at === -1 ? { channel: id } : { channel: id.slice(0, at), root: id.slice(at + ";messageid=".length) || undefined };
}

/** The text a person wrote, without Teams' markup, and whether it calls the bot. */
export function readText(activity: Activity, botId: string): { text: string; mentionsMe: boolean } {
  let text = activity.text ?? "";
  let mentionsMe = false;
  for (const entity of activity.entities ?? []) {
    if (entity.type !== "mention" || entity.mentioned?.id !== botId) continue;
    mentionsMe = true;
    if (entity.text) text = text.split(entity.text).join(" ");
  }
  text = text
    .replace(/<at>(.*?)<\/at>/g, "@$1")
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .trim();
  return { text, mentionsMe };
}

const fromBase64Url = (part: string): Buffer => Buffer.from(part, "base64url");

export class TeamsDriver implements ChatDriver {
  readonly platform = "teams";
  private readonly http: typeof fetch;
  private readonly now: () => number;
  private readonly botId: string;
  private server?: Server;
  private onMessage?: (message: PlatformMessage) => Promise<void>;
  private keys?: { byKid: Map<string, Jwk>; fetchedAt: number };
  private bearer?: { value: string; expires: number };
  /** Where to answer each conversation: the service URL that came with its last message. */
  private readonly serviceUrls = new Map<string, string>();
  private readonly channels = new Map<string, PlatformChannel>();
  private readonly users = new Map<string, PlatformUser>();
  /** What the bot received and wrote, per conversation. Teams gives a bot no other history. */
  private readonly seen = new Map<string, PlatformMessage[]>();

  constructor(private readonly options: TeamsOptions) {
    if (!options.appId || !options.appPassword) throw new Error("Teams needs MICROSOFT_APP_ID and MICROSOFT_APP_PASSWORD.");
    this.http = options.fetch ?? fetch;
    this.now = options.now ?? Date.now;
    this.botId = `28:${options.appId}`;
    this.users.set(this.botId, { id: this.botId, name: options.botName, isBot: true });
  }

  async me(): Promise<{ id: string; name: string; url: string }> {
    return { id: this.botId, name: this.options.botName, url: "https://teams.microsoft.com/" };
  }

  // ------------------------------------------------------------ what Teams sends

  private async signingKey(kid: string): Promise<Jwk | undefined> {
    const stale = !this.keys || this.now() - this.keys.fetchedAt > 24 * 3_600_000;
    const unknown = this.keys && !this.keys.byKid.has(kid) && this.now() - this.keys.fetchedAt > 5 * 60_000;
    if (stale || unknown) {
      const meta = (await (await this.http(this.options.openIdUrl ?? OPEN_ID, { signal: AbortSignal.timeout(15_000) })).json()) as { jwks_uri?: string };
      if (!meta.jwks_uri) throw new Error("no jwks_uri in the OpenID metadata");
      const jwks = (await (await this.http(meta.jwks_uri, { signal: AbortSignal.timeout(15_000) })).json()) as { keys?: Jwk[] };
      this.keys = { byKid: new Map((jwks.keys ?? []).filter((k) => k.kid).map((k) => [k.kid!, k])), fetchedAt: this.now() };
    }
    return this.keys?.byKid.get(kid);
  }

  /** Is this request really from the Bot Framework, for this bot, about this service URL? Throws when not. */
  async authenticate(authorization: string | undefined, activity: Activity): Promise<void> {
    const token = authorization?.startsWith("Bearer ") ? authorization.slice(7).trim() : undefined;
    const parts = token?.split(".") ?? [];
    if (parts.length !== 3) throw new Error("no bearer token");
    const [head, payload, signature] = parts as [string, string, string];
    const header = JSON.parse(fromBase64Url(head).toString("utf8")) as { alg?: string; kid?: string };
    const claims = JSON.parse(fromBase64Url(payload).toString("utf8")) as Record<string, unknown>;
    if (header.alg !== "RS256" || !header.kid) throw new Error("unexpected token algorithm");
    const key = await this.signingKey(header.kid);
    if (!key?.n || !key.e || key.kty !== "RSA") throw new Error("unknown signing key");
    const publicKey = createPublicKey({ key: { kty: "RSA", n: key.n, e: key.e }, format: "jwk" });
    if (!verifySignature("RSA-SHA256", Buffer.from(`${head}.${payload}`), publicKey, fromBase64Url(signature))) {
      throw new Error("bad token signature");
    }
    const seconds = this.now() / 1000;
    if (claims.iss !== ISSUER) throw new Error("unexpected token issuer");
    if (claims.aud !== this.options.appId) throw new Error("token for another bot");
    if (typeof claims.exp !== "number" || claims.exp + SKEW_S < seconds) throw new Error("token expired");
    if (typeof claims.nbf === "number" && claims.nbf - SKEW_S > seconds) throw new Error("token not valid yet");
    // The bot's own credentials are sent to the service URL: it must be the one the token vouches for.
    if (typeof claims.serviceurl !== "string" || !activity.serviceUrl || claims.serviceurl !== activity.serviceUrl) {
      throw new Error("service URL not vouched for by the token");
    }
    if (activity.channelId !== "msteams") throw new Error("not a Teams activity");
    if (key.endorsements && !key.endorsements.includes("msteams")) throw new Error("signing key not endorsed for Teams");
  }

  /** One request from Teams. Returns the HTTP status to answer with. */
  async receive(authorization: string | undefined, activity: Activity): Promise<number> {
    const log = this.options.log ?? (() => undefined);
    try {
      await this.authenticate(authorization, activity);
    } catch (error) {
      log("teams_rejected", { reason: error instanceof Error ? error.message : String(error) });
      return 401;
    }
    const serviceUrl = activity.serviceUrl!.replace(/\/+$/, "");
    if (!this.options.allowInsecureServiceUrl && !serviceUrl.startsWith("https://")) return 400;
    if (activity.type !== "message" || !activity.id || !activity.conversation?.id || !activity.from?.id) return 200;
    if (activity.recipient?.id && activity.recipient.id !== this.botId) return 200;

    const { channel, root } = splitConversation(activity.conversation.id);
    const kind = KIND[activity.conversation.conversationType ?? ""] ?? "group";
    this.serviceUrls.delete(channel);
    this.serviceUrls.set(channel, serviceUrl);
    if (this.serviceUrls.size > MAX_CONVERSATIONS) {
      const oldest = this.serviceUrls.keys().next().value as string;
      this.serviceUrls.delete(oldest);
      this.seen.delete(oldest);
      this.channels.delete(oldest);
    }
    this.users.set(activity.from.id, { id: activity.from.id, name: activity.from.name || activity.from.id, isBot: false });
    this.channels.set(channel, {
      id: channel,
      name: activity.channelData?.channel?.name ?? activity.conversation.name ?? undefined,
      kind,
      dmUser: kind === "dm" ? activity.from.id : undefined,
    });

    const { text, mentionsMe } = readText(activity, this.botId);
    const message: PlatformMessage = {
      id: activity.id,
      channel,
      channelKind: kind,
      user: activity.from.id,
      text,
      createdMs: Date.parse(activity.timestamp ?? "") || this.now(),
      // A personal chat has no threads.
      root: kind === "public" && root && root !== activity.id ? root : undefined,
      mentionsMe,
    };
    this.remember(message);
    const handler = this.onMessage;
    if (handler) {
      void handler(message).catch((error: unknown) => log("teams_handler_error", { error: error instanceof Error ? error.message : String(error) }));
    }
    return 200;
  }

  private remember(message: PlatformMessage): void {
    const list = this.seen.get(message.channel) ?? [];
    if (list.some((m) => m.id === message.id)) return;
    list.push(message);
    if (list.length > MAX_SEEN) list.splice(0, list.length - MAX_SEEN);
    this.seen.set(message.channel, list);
  }

  // ------------------------------------------------------------ what the bot sends

  private async token(): Promise<string> {
    if (this.bearer && this.bearer.expires > this.now() + 60_000) return this.bearer.value;
    const tenant = this.options.tenantId || "botframework.com";
    const res = await this.http(`${(this.options.loginUrl ?? LOGIN).replace(/\/+$/, "")}/${encodeURIComponent(tenant)}/oauth2/v2.0/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: this.options.appId,
        client_secret: this.options.appPassword,
        scope: SCOPE,
      }).toString(),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw platformError("invalid_auth");
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw platformError("invalid_auth");
    this.bearer = { value: body.access_token, expires: this.now() + (body.expires_in ?? 3600) * 1000 };
    return this.bearer.value;
  }

  private async connector<T>(channel: string, method: string, path: string, body?: unknown): Promise<T> {
    const serviceUrl = this.serviceUrls.get(channel);
    if (!serviceUrl) throw platformError("channel_not_found");
    const res = await this.http(`${serviceUrl}/v3/conversations/${path}`, {
      method,
      headers: { Authorization: `Bearer ${await this.token()}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    if (res.status === 401 || res.status === 403) throw platformError("not_in_channel");
    if (!res.ok) throw platformError(`teams_${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : {}) as T;
  }

  async post(input: { channel: string; text: string; root?: string; as?: string }): Promise<{ id: string; createdMs: number }> {
    const kind = this.channels.get(input.channel)?.kind ?? "group";
    const root = kind === "public" ? input.root : undefined;
    const conversation = root ? `${input.channel};messageid=${root}` : input.channel;
    const sent = await this.connector<{ id?: string }>(input.channel, "POST", `${encodeURIComponent(conversation)}/activities`, {
      type: "message",
      text: input.text,
      textFormat: "markdown",
      from: { id: this.botId, name: this.options.botName },
    });
    const createdMs = this.now();
    const id = sent.id ?? String(createdMs);
    this.remember({ id, channel: input.channel, channelKind: kind, user: this.botId, isBot: true, postedAs: input.as, text: input.text, createdMs, root });
    return { id, createdMs };
  }

  async update(channel: string, message: string, text: string): Promise<void> {
    await this.connector(channel, "PUT", `${encodeURIComponent(channel)}/activities/${encodeURIComponent(message)}`, {
      type: "message",
      id: message,
      text,
      textFormat: "markdown",
    });
  }

  async members(channel: string): Promise<string[]> {
    const members: string[] = [];
    let token: string | undefined;
    for (let page = 0; page < 20; page++) {
      const query = `pageSize=500${token ? `&continuationToken=${encodeURIComponent(token)}` : ""}`;
      const res = await this.connector<{ members?: { id?: string; name?: string }[]; continuationToken?: string }>(
        channel,
        "GET",
        `${encodeURIComponent(channel)}/pagedmembers?${query}`,
      );
      for (const m of res.members ?? []) {
        if (!m.id) continue;
        members.push(m.id);
        if (m.name && !this.users.has(m.id)) this.users.set(m.id, { id: m.id, name: m.name, isBot: false });
      }
      token = res.continuationToken || undefined;
      if (!token) break;
    }
    return members;
  }

  // ------------------------------------------------------------ what the bot remembers

  async thread(channel: string, root: string, limit: number): Promise<PlatformMessage[]> {
    const list = this.seen.get(channel) ?? [];
    const kind = this.channels.get(channel)?.kind;
    const thread = kind === "public" ? list.filter((m) => m.id === root || m.root === root) : list;
    return thread.slice(-limit);
  }

  async history(channel: string, options: { limit: number; before?: string }): Promise<PlatformMessage[]> {
    const list = (this.seen.get(channel) ?? []).filter((m) => !m.root);
    const end = options.before ? list.findIndex((m) => m.id === options.before) : -1;
    return (end === -1 ? list : list.slice(0, end)).slice(-options.limit).reverse();
  }

  async channel(id: string): Promise<PlatformChannel> {
    const known = this.channels.get(id);
    if (!known) throw platformError("channel_not_found");
    return known;
  }

  async user(id: string): Promise<PlatformUser> {
    return this.users.get(id) ?? { id, name: id, isBot: false };
  }

  /** In a Teams channel, the ID of a message is the time it was written, in milliseconds. */
  async createdMs(_channel: string, message: string): Promise<number | undefined> {
    return /^\d{13}$/.test(message) ? Number(message) : undefined;
  }

  // ------------------------------------------------------------ the HTTP endpoint

  async start(onMessage: (message: PlatformMessage) => Promise<void>): Promise<void> {
    this.onMessage = onMessage;
    const path = this.options.path ?? "/api/messages";
    this.server = createServer((req, res) => {
      if (req.method !== "POST" || (req.url ?? "").split("?")[0] !== path) {
        res.writeHead(404).end();
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      req.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > 1_000_000) req.destroy();
        else chunks.push(chunk);
      });
      req.on("end", () => {
        let activity: Activity;
        try {
          activity = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Activity;
        } catch {
          res.writeHead(400).end();
          return;
        }
        void this.receive(req.headers.authorization, activity).then(
          (status) => res.writeHead(status).end(),
          () => res.writeHead(500).end(),
        );
      });
    });
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(this.options.port ?? 3978, resolve);
    });
  }

  /** The port the endpoint listens on (useful when it was asked for port 0). */
  get port(): number | undefined {
    const address = this.server?.address();
    return address && typeof address === "object" ? address.port : undefined;
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}
