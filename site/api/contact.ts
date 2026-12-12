import { list, put } from "@vercel/blob";
import { createHmac, randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { ContactRefused, submitContact, type ContactLedger, type ContactMail, type ContactRefusal } from "../../src/contact.js";
import { parisDay } from "../../src/demo.js";
import { addressOf, BadBody, foreignOrigin, readJson, send } from "./http.js";

/**
 * The contact form of the site, as one serverless function.
 *
 *   POST /api/contact   one message, sent by mail (src/contact.ts)
 *
 * Three settings, all read from the environment and none written in this repository:
 *   CONTACT_TO       the address the messages go to. It is on no page.
 *   CONTACT_FROM     the sender the mail service is allowed to use, e.g. "la.vie <hello@your-domain.example>"
 *   RESEND_API_KEY   the key of the mail service (Resend)
 * Without them the form answers that it is closed. What a visitor writes is sent and not kept:
 * the ledger holds a time and a fingerprint of the visitor that is good for one day.
 */
const STATUS: Record<ContactRefusal, number> = { invalid: 400, visitor: 429, cap: 429, unavailable: 503 };
const MAX_BODY_BYTES = 24_000;
const NAME = /^contact\/\d{4}-\d{2}-\d{2}\/\d{13}-([a-f0-9]{16})-[a-f0-9]{8}$/;
const MAX_PAGES = 3;

/** One small blob per message, with nothing of the message in it: contact/<day>/<time>-<visitor>-<random>. */
function blobContactLedger(): ContactLedger {
  return {
    async list(day) {
      const visitors: string[] = [];
      let cursor: string | undefined;
      for (let page = 0; page < MAX_PAGES; page++) {
        const result = await list({ prefix: `contact/${day}/`, limit: 1000, ...(cursor ? { cursor } : {}) });
        for (const blob of result.blobs) {
          const m = NAME.exec(blob.pathname);
          if (m) visitors.push(m[1]!);
        }
        if (!result.hasMore || !result.cursor) return visitors;
        cursor = result.cursor;
      }
      throw new Error("The ledger of the day is longer than the form allows.");
    },
    async add(day, at, visitor) {
      const name = `contact/${day}/${String(at).padStart(13, "0")}-${visitor}-${randomBytes(4).toString("hex")}`;
      await put(name, "1", { access: "private", addRandomSuffix: false, contentType: "text/plain" });
    },
  };
}

const byMail = (key: string, from: string, to: string) => async (mail: ContactMail): Promise<void> => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to: [to], reply_to: mail.replyTo, subject: mail.subject, text: mail.text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`The mail service answered ${response.status}.`);
};

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    if (foreignOrigin(req)) return send(res, 403, { refused: "invalid" });
    if (req.method !== "POST") {
      res.setHeader("allow", "POST");
      return send(res, 405, { refused: "invalid" });
    }
    const key = process.env.RESEND_API_KEY;
    const to = process.env.CONTACT_TO;
    const from = process.env.CONTACT_FROM;
    if (!key || !to || !from) return send(res, STATUS.unavailable, { refused: "unavailable" });

    const body = await readJson(req, MAX_BODY_BYTES);
    const now = new Date();
    const visitor = createHmac("sha256", key).update(`contact|${parisDay(now)}|${addressOf(req)}`).digest("hex").slice(0, 16);
    await submitContact({ ledger: blobContactLedger(), send: byMail(key, from, to), now: () => now }, body, visitor);
    return send(res, 200, { sent: true });
  } catch (error) {
    if (error instanceof BadBody) return send(res, STATUS.invalid, { refused: "invalid" });
    if (error instanceof ContactRefused) return send(res, STATUS[error.reason], { refused: error.reason });
    console.error("contact: unexpected error", error instanceof Error ? error.name : typeof error);
    return send(res, 500, { refused: "unavailable" });
  }
}
