import { z } from "zod";
import { parisDay } from "./demo.js";
import { SITE_LANGUAGES, SITE_LANGUAGE_CODES, type SiteLanguage } from "./languages.js";

/**
 * The contact form of the site: one message from a visitor, sent by mail.
 *
 * The address the mail goes to is on no page and in no file of this repository: the function that
 * sends it reads it from its environment. What a visitor writes is sent and not kept. The only
 * thing written down is, in a ledger, a time and a fingerprint of the visitor that is good for one
 * day, so that one person cannot fill the mailbox and the form cannot be used to send mail at will.
 */
export type ContactLanguage = SiteLanguage;

export interface ContactLimits {
  /** Messages one visitor may send in a day. */
  perVisitorPerDay: number;
  /** Messages the form sends in a day, all visitors together. */
  perDay: number;
}

export const CONTACT_LIMITS: ContactLimits = { perVisitorPerDay: 3, perDay: 150 };
export const CONTACT_MAX = { name: 120, email: 200, message: 4000 } as const;
export const CONTACT_MIN_MESSAGE = 10;

export type ContactRefusal = "invalid" | "visitor" | "cap" | "unavailable";

export class ContactRefused extends Error {
  constructor(readonly reason: ContactRefusal) {
    super(reason);
    this.name = "ContactRefused";
  }
}

const requestSchema = z.strictObject({
  language: z.enum(SITE_LANGUAGE_CODES),
  name: z.string().max(CONTACT_MAX.name * 2),
  email: z.string().max(CONTACT_MAX.email * 2),
  message: z.string().max(CONTACT_MAX.message * 2),
  /** A field no person sees or fills. A robot that fills it is answered yes, and nothing is sent. */
  website: z.string().max(400).optional(),
});

export interface ContactMessage {
  language: ContactLanguage;
  name: string;
  email: string;
  message: string;
  trapped: boolean;
}

// Control characters have no place in a name, an address or a message; line breaks and tabs stay in the message.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u2028\u2029]/g;
const clean = (s: string): string => s.replace(CONTROL, "").trim();
const oneLine = (s: string): string => clean(s).replace(/\s+/g, " ");
const EMAIL = /^[^\s@<>"',;()[\]\\]+@[^\s@<>"',;()[\]\\]+\.[^\s@<>"',;()[\]\\.]{2,}$/;

export function parseContact(body: unknown): ContactMessage {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) throw new ContactRefused("invalid");
  const { language, website } = parsed.data;
  const name = oneLine(parsed.data.name);
  const email = oneLine(parsed.data.email);
  const message = clean(parsed.data.message.replace(/\r\n?/g, "\n"));
  const trapped = Boolean(website && website.trim());
  if (trapped) return { language, name, email, message, trapped };
  if (!name || name.length > CONTACT_MAX.name) throw new ContactRefused("invalid");
  if (email.length > CONTACT_MAX.email || !EMAIL.test(email)) throw new ContactRefused("invalid");
  if (message.length < CONTACT_MIN_MESSAGE || message.length > CONTACT_MAX.message) throw new ContactRefused("invalid");
  return { language, name, email, message, trapped };
}

export interface ContactMail {
  subject: string;
  text: string;
  /** The visitor's address: answering the mail answers the visitor. */
  replyTo: string;
}

/** Plain text only: nothing a visitor wrote is ever read as markup. */
export function composeMail(message: ContactMessage): ContactMail {
  return {
    subject: `la.vie · ${message.name}`,
    text: `${message.name} <${message.email}>\n${message.language === "fr" ? "Page française" : `${SITE_LANGUAGES[message.language]} page`}\n\n${message.message}\n`,
    replyTo: message.email,
  };
}

export interface ContactLedger {
  /** The visitor of each message of the day. */
  list(day: string): Promise<string[]>;
  add(day: string, at: number, visitor: string): Promise<void>;
}

export interface ContactDeps {
  ledger: ContactLedger;
  send: (mail: ContactMail) => Promise<void>;
  now: () => Date;
  limits?: ContactLimits;
}

export async function submitContact(deps: ContactDeps, body: unknown, visitor: string): Promise<{ sent: true }> {
  const message = parseContact(body);
  if (message.trapped) return { sent: true };
  const limits = deps.limits ?? CONTACT_LIMITS;
  const now = deps.now();
  const day = parisDay(now);
  const visitors = await deps.ledger.list(day);
  if (visitors.length >= limits.perDay) throw new ContactRefused("cap");
  if (visitors.filter((v) => v === visitor).length >= limits.perVisitorPerDay) throw new ContactRefused("visitor");
  // Written down before the mail leaves: a send that fails still counts, so a broken mail service cannot be hammered.
  await deps.ledger.add(day, now.getTime(), visitor);
  try {
    await deps.send(composeMail(message));
  } catch {
    throw new ContactRefused("unavailable");
  }
  return { sent: true };
}
