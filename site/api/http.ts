import type { IncomingMessage, ServerResponse } from "node:http";

/** What the functions of the site share: a JSON answer, a header, a bounded body, and who is asking. */
export const send = (res: ServerResponse, status: number, body: unknown, cache = "no-store"): void => {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", cache);
  res.setHeader("x-robots-tag", "noindex");
  res.end(JSON.stringify(body));
};

export const header = (req: IncomingMessage, name: string): string => {
  const value = req.headers[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
};

export class BadBody extends Error {}

/** The JSON a request carries, or BadBody when it is too large or is not JSON. */
export async function readJson(req: IncomingMessage, maxBytes: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const piece = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
    size += piece.length;
    if (size > maxBytes) throw new BadBody("too large");
    chunks.push(piece);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new BadBody("not JSON");
  }
}

/** A page of another site may not use a function of this one from its visitors' browsers. */
export function foreignOrigin(req: IncomingMessage): boolean {
  const origin = header(req, "origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== header(req, "host");
  } catch {
    return true;
  }
}

/** The address a request comes from, as the platform reports it. */
export const addressOf = (req: IncomingMessage): string =>
  header(req, "x-real-ip") || header(req, "x-forwarded-for").split(",")[0]!.trim() || req.socket.remoteAddress || "unknown";
