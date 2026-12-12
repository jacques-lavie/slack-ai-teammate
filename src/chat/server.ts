import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { ChatImage, ChatRoom } from "./room.js";

/**
 * The chat's server: one page, and five small routes. It listens on this computer only
 * (127.0.0.1) unless you say otherwise, because whoever reaches it can spend your model's
 * tokens: there is no login. Three guards for a server on localhost:
 *  - the Host header must name this machine (a web page elsewhere cannot rebind a domain to it);
 *  - a request that writes must come from the page itself (Origin), as JSON;
 *  - a body is at most six megabytes, a photo included.
 */
const MAX_BODY = 6_000_000;
const DATA_URL = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface ChatServerOptions {
  /** Default 127.0.0.1. "0.0.0.0" opens the room to your network: anyone on it can then use your model. */
  host?: string;
  /** What the page shows under its title: which model answers. */
  backend: string;
  page?: string;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const hostName = (header: string | undefined): string => (header ?? "").replace(/:\d+$/, "").toLowerCase();

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  if (!(req.headers["content-type"] ?? "").startsWith("application/json")) throw new HttpError(415, "Send JSON.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw new HttpError(413, "Too large: six megabytes at most, the photo included.");
    chunks.push(chunk as Buffer);
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Falls through.
  }
  throw new HttpError(400, "The body is not a JSON object.");
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function image(value: unknown): ChatImage | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const match = DATA_URL.exec(value);
  if (!match) throw new HttpError(400, "An image is a PNG, a JPEG, a GIF or a WebP.");
  return { mediaType: match[1] as ChatImage["mediaType"], data: match[2]! };
}

export function createChatServer(room: ChatRoom, options: ChatServerOptions): Server {
  const page = options.page ?? readFileSync(new URL("./page.html", import.meta.url), "utf8");
  const local = LOOPBACK.has(options.host ?? "127.0.0.1") || (options.host ?? "127.0.0.1") === "::1";

  const send = (res: ServerResponse, status: number, body: unknown): void => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(JSON.stringify(body));
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (local && !LOOPBACK.has(hostName(req.headers.host))) throw new HttpError(403, "This room listens on this computer only.");
    const url = new URL(req.url ?? "/", "http://localhost");

    if (req.method === "GET") {
      if (url.pathname === "/") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "x-frame-options": "DENY",
          "referrer-policy": "no-referrer",
          "content-security-policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'",
        });
        res.end(page);
        return;
      }
      if (url.pathname === "/api/state") {
        const channel = url.searchParams.get("channel") ?? "";
        const messages = room.state().messages.filter((m) => !channel || m.channel === channel);
        send(res, 200, { ...room.describe(), backend: options.backend, messages: messages.slice(-300) });
        return;
      }
      if (url.pathname === "/api/events") {
        res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", connection: "keep-alive" });
        res.write(": la.vie\n\n");
        const off = room.onMessage((message) => res.write(`data: ${JSON.stringify(message)}\n\n`));
        const beat = setInterval(() => res.write(": .\n\n"), 25_000);
        req.on("close", () => {
          off();
          clearInterval(beat);
        });
        return;
      }
      throw new HttpError(404, "Not found.");
    }

    if (req.method !== "POST") throw new HttpError(405, "GET or POST.");
    // A page on another site cannot write here: the browser names where a request comes from.
    const origin = req.headers.origin;
    if (origin && hostName(new URL(origin).host) !== hostName(req.headers.host)) throw new HttpError(403, "Requests come from the page itself.");
    const body = await readJson(req);

    if (url.pathname === "/api/say") {
      const out = await room.say({ channel: text(body.channel), author: text(body.author), text: text(body.text), image: image(body.image) });
      send(res, 200, { ok: true, replies: out.length - 1 });
      return;
    }
    if (url.pathname === "/api/debate") {
      const pair = Array.isArray(body.participants) ? body.participants.map(text) : [];
      if (pair.length !== 2) throw new HttpError(400, "A debate takes two participants.");
      const out = await room.debate({
        channel: text(body.channel),
        author: text(body.author),
        participants: [pair[0]!, pair[1]!],
        question: text(body.question),
        rounds: typeof body.rounds === "number" ? body.rounds : undefined,
      });
      send(res, 200, { ok: true, replies: out.length - 1 });
      return;
    }
    if (url.pathname === "/api/channel") {
      send(res, 200, { ok: true, channel: room.openChannel(text(body.name)) });
      return;
    }
    throw new HttpError(404, "Not found.");
  };

  return createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      if (res.headersSent) return void res.end();
      const status = error instanceof HttpError ? error.status : 400;
      send(res, status, { ok: false, error: error instanceof Error ? error.message : String(error) });
    });
  });
}
