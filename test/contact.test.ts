import assert from "node:assert/strict";
import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { test } from "node:test";
import handler from "../site/api/contact.js";
import { CONTACT_LIMITS, CONTACT_MAX, CONTACT_MIN_MESSAGE, ContactRefused, composeMail, parseContact, submitContact, type ContactLedger, type ContactMail } from "../src/contact.js";

/**
 * The contact form of the site (src/contact.ts, site/api/contact.ts). What these tests hold:
 * a message is sent once and not kept, nobody can fill the mailbox, nothing a visitor types can
 * add a header to the mail, and without its three settings the form says it is closed.
 */
const NOW = new Date("2026-12-13T10:00:00Z");
const good = { language: "en", name: "Jane Doe", email: "jane.doe@example.org", message: "A question about the salon and its guests." };

function memoryLedger(): ContactLedger & { rows: { day: string; visitor: string }[] } {
  const rows: { day: string; visitor: string }[] = [];
  return {
    rows,
    async list(day) {
      return rows.filter((r) => r.day === day).map((r) => r.visitor);
    },
    async add(day, _at, visitor) {
      rows.push({ day, visitor });
    },
  };
}

const refusal = async (run: () => unknown): Promise<string> => {
  try {
    await run();
  } catch (error) {
    assert.ok(error instanceof ContactRefused, String(error));
    return error.reason;
  }
  return "accepted";
};

test("a message is read as written: trimmed, the name on one line, line breaks kept in the text", () => {
  const parsed = parseContact({ ...good, name: "  Jane \t Doe ", email: " jane.doe@example.org ", message: "  First line.\r\nSecond line, long enough.  " });
  assert.deepEqual(parsed, { language: "en", name: "Jane Doe", email: "jane.doe@example.org", message: "First line.\nSecond line, long enough.", trapped: false });
});

test("what is missing, malformed or too long is refused", async () => {
  const cases: unknown[] = [
    null,
    "a string",
    { ...good, name: "   " },
    { ...good, name: "x".repeat(CONTACT_MAX.name + 1) },
    { ...good, email: "jane.doe" },
    { ...good, email: "jane.doe@example" },
    { ...good, email: "jane doe@example.org" },
    { ...good, email: "<jane.doe@example.org>" },
    { ...good, email: "jane.doe@example.org, sam@example.com" },
    { ...good, message: "x".repeat(CONTACT_MIN_MESSAGE - 1) },
    { ...good, message: "x".repeat(CONTACT_MAX.message + 1) },
    { ...good, language: "de" },
    { ...good, to: "sam@example.com" },
    { language: "en", name: "Jane Doe", email: "jane.doe@example.org" },
  ];
  for (const body of cases) assert.equal(await refusal(() => parseContact(body)), "invalid", JSON.stringify(body)?.slice(0, 80));
});

test("nothing a visitor types can add a header to the mail", async () => {
  const parsed = parseContact({ ...good, name: "Jane\r\nBcc: sam@example.com" });
  assert.equal(parsed.name, "Jane Bcc: sam@example.com");
  assert.doesNotMatch(composeMail(parsed).subject, /[\r\n]/);
  assert.equal(await refusal(() => parseContact({ ...good, email: "jane.doe@example.org\nBcc: sam@example.com" })), "invalid");
  assert.equal(parseContact({ ...good, message: "A bell \u0007 and a line\u2028separator in it." }).message, "A bell  and a lineseparator in it.");
});

test("the mail is plain text, and answering it answers the visitor", () => {
  const mail = composeMail(parseContact({ ...good, message: "<b>Hello</b>, a question about the salon." }));
  assert.equal(mail.replyTo, good.email);
  assert.equal(mail.subject, "la.vie · Jane Doe");
  assert.ok(mail.text.includes("<b>Hello</b>, a question about the salon."));
  assert.deepEqual(Object.keys(mail).sort(), ["replyTo", "subject", "text"]);
});

test("one message, one mail, and one line in the ledger with nothing of the message in it", async () => {
  const ledger = memoryLedger();
  const sent: ContactMail[] = [];
  const result = await submitContact({ ledger, send: async (mail) => void sent.push(mail), now: () => NOW }, good, "visitor-a");
  assert.deepEqual(result, { sent: true });
  assert.equal(sent.length, 1);
  assert.deepEqual(ledger.rows, [{ day: "2026-12-13", visitor: "visitor-a" }]);
});

test("a robot that fills the hidden field is answered yes, and nothing leaves", async () => {
  const ledger = memoryLedger();
  const sent: ContactMail[] = [];
  const result = await submitContact({ ledger, send: async (mail) => void sent.push(mail), now: () => NOW }, { ...good, website: "https://spam.example" }, "robot");
  assert.deepEqual(result, { sent: true });
  assert.equal(sent.length, 0);
  assert.equal(ledger.rows.length, 0);
});

test("nobody can fill the mailbox: a cap per visitor, and a cap for the day", async () => {
  const ledger = memoryLedger();
  const sent: ContactMail[] = [];
  const deps = { ledger, send: async (mail: ContactMail) => void sent.push(mail), now: () => NOW };
  for (let i = 0; i < CONTACT_LIMITS.perVisitorPerDay; i++) await submitContact(deps, good, "visitor-a");
  assert.equal(await refusal(() => submitContact(deps, good, "visitor-a")), "visitor");
  assert.deepEqual(await submitContact(deps, good, "visitor-b"), { sent: true });
  assert.equal(sent.length, CONTACT_LIMITS.perVisitorPerDay + 1);

  const small = { ...deps, limits: { perVisitorPerDay: 3, perDay: sent.length } };
  assert.equal(await refusal(() => submitContact(small, good, "visitor-c")), "cap");
  // The next day starts from nothing.
  const tomorrow = { ...small, now: () => new Date("2026-12-14T10:00:00Z") };
  assert.deepEqual(await submitContact(tomorrow, good, "visitor-a"), { sent: true });
});

test("a mail that does not leave is said, and still counts", async () => {
  const ledger = memoryLedger();
  const deps = {
    ledger,
    send: async (): Promise<void> => {
      throw new Error("mail service down");
    },
    now: () => NOW,
  };
  assert.equal(await refusal(() => submitContact(deps, good, "visitor-a")), "unavailable");
  assert.equal(ledger.rows.length, 1);
});

/** The function itself, called as the platform calls it. */
async function call(method: string, headers: Record<string, string>, body?: unknown): Promise<{ status: number; body: { sent?: boolean; refused?: string }; allow?: string }> {
  const req = Object.assign(Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]), { method, headers, socket: { remoteAddress: "203.0.113.7" } });
  const out: { status: number; text: string; headers: Record<string, string> } = { status: 0, text: "", headers: {} };
  const res = {
    set statusCode(code: number) {
      out.status = code;
    },
    setHeader(name: string, value: string) {
      out.headers[name.toLowerCase()] = value;
    },
    end(text: string) {
      out.text = text;
    },
  };
  await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse);
  return { status: out.status, body: JSON.parse(out.text), allow: out.headers.allow };
}

test("the function: closed without its settings, closed to other sites, and it only takes a POST", async () => {
  const saved = { key: process.env.RESEND_API_KEY, to: process.env.CONTACT_TO, from: process.env.CONTACT_FROM };
  delete process.env.RESEND_API_KEY;
  delete process.env.CONTACT_TO;
  delete process.env.CONTACT_FROM;
  try {
    const host = { host: "site.example" };
    assert.deepEqual(await call("POST", { ...host, origin: "https://site.example" }, good), { status: 503, body: { refused: "unavailable" }, allow: undefined });
    assert.equal((await call("POST", { ...host, origin: "https://elsewhere.example" }, good)).status, 403);
    const get = await call("GET", host);
    assert.equal(get.status, 405);
    assert.equal(get.allow, "POST");
  } finally {
    if (saved.key !== undefined) process.env.RESEND_API_KEY = saved.key;
    if (saved.to !== undefined) process.env.CONTACT_TO = saved.to;
    if (saved.from !== undefined) process.env.CONTACT_FROM = saved.from;
  }
});
