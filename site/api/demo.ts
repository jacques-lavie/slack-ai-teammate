import Anthropic from "@anthropic-ai/sdk";
import { createHmac } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createAgentRunner } from "../../src/agent.js";
import { DemoRefused, demoRemaining, parisDay, runDemo, type Refusal } from "../../src/demo.js";
import { blobLedger } from "./ledger.js";

/**
 * The trial room of the site, as one serverless function.
 *
 *   GET  /api/demo   is the room open, and how much of the day's budget is left
 *   POST /api/demo   one reply, under the cap (src/demo.ts)
 *
 * Nothing a visitor writes is logged or stored. The only things written down are, in the
 * ledger, a time, an amount and a fingerprint of the visitor that is good for one day.
 */
const STATUS: Record<Refusal, number> = { invalid: 400, cap: 429, visitor: 429, busy: 429, unavailable: 503 };
const MAX_BODY_BYTES = 8_000;

const send = (res: ServerResponse, status: number, body: unknown, cache = "no-store"): void => {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", cache);
  res.setHeader("x-robots-tag", "noindex");
  res.end(JSON.stringify(body));
};

const header = (req: IncomingMessage, name: string): string => {
  const value = req.headers[name];
  return (Array.isArray(value) ? value[0] : value) ?? "";
};

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const piece = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
    size += piece.length;
    if (size > MAX_BODY_BYTES) throw new DemoRefused("invalid");
    chunks.push(piece);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new DemoRefused("invalid");
  }
}

/** A page of another site may not use the room from its visitors' browsers. */
function foreignOrigin(req: IncomingMessage): boolean {
  const origin = header(req, "origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== header(req, "host");
  } catch {
    return true;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (foreignOrigin(req)) return send(res, 403, { refused: "invalid" });
    const key = process.env.ANTHROPIC_API_KEY;
    const ledger = blobLedger();
    const now = new Date();

    if (req.method === "GET" || req.method === "HEAD") {
      const remaining = key ? await demoRemaining(ledger, now) : 0;
      // The same answer for everyone, so the network may keep it a few seconds: a crowd of readers costs one reading of the ledger.
      return send(res, 200, { open: remaining > 0, remaining }, "public, max-age=0, s-maxage=15");
    }
    if (req.method !== "POST") {
      res.setHeader("allow", "GET, POST");
      return send(res, 405, { refused: "invalid" });
    }
    if (!key) return send(res, STATUS.unavailable, { refused: "unavailable" });

    const body = await readJson(req);
    const address = header(req, "x-real-ip") || header(req, "x-forwarded-for").split(",")[0]!.trim() || req.socket.remoteAddress || "unknown";
    const visitor = createHmac("sha256", key).update(`${parisDay(now)}|${address}`).digest("hex").slice(0, 16);
    // No retry: a call that failed keeps what the ledger held for it, and no second call hides behind the first.
    const client = new Anthropic({ apiKey: key, maxRetries: 0, timeout: 50_000 });
    const reply = await runDemo({ runAgent: createAgentRunner(client), ledger, now: () => now }, body, visitor);
    return send(res, 200, reply);
  } catch (error) {
    if (error instanceof DemoRefused) return send(res, STATUS[error.reason], { refused: error.reason });
    console.error("demo: unexpected error", error instanceof Error ? error.name : typeof error);
    return send(res, 500, { refused: "unavailable" });
  }
}
