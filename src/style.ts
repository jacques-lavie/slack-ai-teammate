import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fold, wordsOf } from "./text.js";

/**
 * How someone writes, measured on their own outgoing messages. Everything here runs on
 * the machine that holds the exports: nothing is sent anywhere by this file.
 */
export interface StyleStats {
  messages: number;
  /** Length of a typical message, and of a long one, in words. */
  medianWords: number;
  p90Words: number;
  medianChars: number;
  /** Share of messages (0 to 1) that contain at least one question mark. */
  questionShare: number;
  exclamationShare: number;
  /** Share of messages with at least one emoji (Unicode or :shortcode:). */
  emojiShare: number;
  /** Share of messages that start with a lower-case letter. */
  lowercaseStartShare: number;
  /** Share of messages that end without . ! ? or … */
  noFinalStopShare: number;
  /** Punctuation marks per 100 words. */
  punctuationPer100Words: Record<"comma" | "period" | "question" | "exclamation" | "ellipsis" | "colon" | "semicolon" | "dash" | "parenthesis", number>;
  /** The most frequent ways to start and to end a message. */
  openers: Counted[];
  closers: Counted[];
  /** The most frequent turns of phrase, two to four words long. */
  phrases: Counted[];
}

export interface Counted {
  text: string;
  count: number;
}

/** The figures a persona card keeps. No text: a turn of phrase is a quote. */
export type StyleFigures = Pick<
  StyleStats,
  "messages" | "medianWords" | "p90Words" | "questionShare" | "exclamationShare" | "emojiShare" | "lowercaseStartShare" | "noFinalStopShare"
>;

export const styleFigures = (stats: StyleStats): StyleFigures => ({
  messages: stats.messages,
  medianWords: stats.medianWords,
  p90Words: stats.p90Words,
  questionShare: stats.questionShare,
  exclamationShare: stats.exclamationShare,
  emojiShare: stats.emojiShare,
  lowercaseStartShare: stats.lowercaseStartShare,
  noFinalStopShare: stats.noFinalStopShare,
});

// ---------------------------------------------------------------- reading the exports

export interface ReadOptions {
  /** Keep only the messages of this author, in exports that name the author of each message. */
  author?: string;
}

const TEXT_KEYS = ["text", "body", "content", "message", "msg"];
const AUTHOR_KEYS = ["from", "author", "sender", "user_name", "username", "user", "name"];
const EXTENSIONS = new Set([".txt", ".md", ".json", ".csv"]);

/** "12/03/2024, 10:22 - Sam: text", "[10:22] Sam: text", "2024-03-12 10:22 Sam: text". */
const CHAT_LINE = /^\[?\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{1,4})?[^\p{L}]*?(?:\d{1,2}[:h]\d{2}(?::\d{2})?(?:\s?[AP]M)?)?\]?\s*(?:[-–]\s*)?([^:\n]{1,40}?):\s+(.*)$/iu;
const REPLY_HEADER = /^(?:On .{5,80} wrote:|Le .{5,80} a écrit\s*:|-{2,}\s*(?:Original Message|Message d'origine|Forwarded message|Message transféré)\s*-{2,})$/i;
const MAIL_HEADER = /^(?:From|To|Cc|Bcc|Subject|Date|Sent|De|À|A|Objet|Envoyé)\s?:\s/i;

const sameAuthor = (a: string, b: string): boolean => fold(a).trim() === fold(b).trim() || fold(a).includes(fold(b).trim());

function fromText(content: string, options: ReadOptions): string[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  // A chat export: one message per line, each with its date and its author.
  const chatLines = lines.filter((line) => CHAT_LINE.test(line)).length;
  if (chatLines >= 3 && chatLines >= lines.filter((l) => l.trim()).length / 2) {
    const messages: string[] = [];
    let keep = false;
    for (const line of lines) {
      const match = line.match(CHAT_LINE);
      if (match) {
        keep = !options.author || sameAuthor(match[1]!, options.author);
        if (keep) messages.push(match[2]!);
      } else if (keep && line.trim() && messages.length > 0) {
        messages[messages.length - 1] += `\n${line}`; // a message that runs over several lines
      }
    }
    return messages;
  }
  // Otherwise: one message per block of text, blocks separated by an empty line (or one per line).
  const kept: string[] = [];
  let inHeaders = true;
  for (const line of lines) {
    if (inHeaders && MAIL_HEADER.test(line)) continue; // "From:", "Subject:" at the top of a saved e-mail
    inHeaders = false;
    if (REPLY_HEADER.test(line.trim())) break; // what follows was written by someone else
    if (line.trimStart().startsWith(">")) continue; // quoted reply
    if (/^\s*(?:#{1,6}\s|-{3,}\s*$|={3,}\s*$)/.test(line)) continue; // Markdown headings and rules
    kept.push(line);
  }
  const body = kept.join("\n");
  return /\n\s*\n/.test(body.trim()) ? body.split(/\n\s*\n+/) : kept;
}

function fromRecords(records: unknown[], options: ReadOptions): string[] {
  const messages: string[] = [];
  for (const record of records) {
    if (typeof record === "string") {
      messages.push(record);
      continue;
    }
    if (!record || typeof record !== "object") continue;
    const row = record as Record<string, unknown>;
    const textKey = TEXT_KEYS.find((k) => typeof row[k] === "string");
    if (!textKey) continue;
    if (options.author) {
      const authorKey = AUTHOR_KEYS.find((k) => typeof row[k] === "string");
      if (authorKey && !sameAuthor(row[authorKey] as string, options.author)) continue;
    }
    messages.push(row[textKey] as string);
  }
  return messages;
}

function fromJson(content: string, options: ReadOptions): string[] {
  const data: unknown = JSON.parse(content);
  if (Array.isArray(data)) return fromRecords(data, options);
  if (data && typeof data === "object") {
    const holder = data as Record<string, unknown>;
    for (const key of ["messages", "items", "data", "emails"]) {
      if (Array.isArray(holder[key])) return fromRecords(holder[key] as unknown[], options);
    }
  }
  return [];
}

/** A small CSV reader: quoted fields, doubled quotes, line breaks inside quotes, comma or semicolon. */
export function parseCsv(content: string): string[][] {
  const text = content.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field);
      field = "";
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((cell) => cell !== "")) rows.push(row);
  return rows;
}

function fromCsv(content: string, options: ReadOptions): string[] {
  const [header, ...rows] = parseCsv(content);
  if (!header) return [];
  const names = header.map((h) => fold(h).trim());
  const textAt = names.findIndex((n) => TEXT_KEYS.includes(n));
  if (textAt === -1) return [];
  const authorAt = names.findIndex((n) => AUTHOR_KEYS.includes(n));
  return rows
    .filter((row) => !options.author || authorAt === -1 || sameAuthor(row[authorAt] ?? "", options.author))
    .map((row) => row[textAt] ?? "");
}

/** The messages of one export file. The extension decides how it is read. */
export function parseExport(filename: string, content: string, options: ReadOptions = {}): string[] {
  const ext = path.extname(filename).toLowerCase();
  const raw = ext === ".json" ? fromJson(content, options) : ext === ".csv" ? fromCsv(content, options) : fromText(content, options);
  return raw.map((m) => m.trim()).filter((m) => m.length > 0);
}

/** Every message found in a folder of exports (.txt, .md, .json, .csv), sub-folders included. */
export function readExports(dir: string, options: ReadOptions = {}): { messages: string[]; files: string[] } {
  const messages: string[] = [];
  const files: string[] = [];
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder).sort()) {
      if (entry.startsWith(".")) continue;
      const full = path.join(folder, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (EXTENSIONS.has(path.extname(entry).toLowerCase())) {
        const found = parseExport(entry, readFileSync(full, "utf8"), options);
        if (found.length > 0) files.push(path.relative(dir, full));
        messages.push(...found);
      }
    }
  };
  walk(dir);
  return { messages, files };
}

// ---------------------------------------------------------------- the figures

const STOPWORDS = new Set(
  ("a an the of to in on at for and or but is are was be it this that with as by from i you we they he she " +
    "le la les un une des de du d l et ou mais est sont a au aux en dans sur pour par que qui ce se sa son ses " +
    "je tu il elle on nous vous ils elles ne pas y").split(" "),
);
const EMOJI = /\p{Extended_Pictographic}|:[a-z0-9_+-]{2,}:/u;

const round = (value: number, digits = 2): number => Number(value.toFixed(digits));

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
}

function top(counts: Map<string, number>, limit: number, min: number): Counted[] {
  return [...counts.entries()]
    .filter(([, count]) => count >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([text, count]) => ({ text, count }));
}

/** The style of a set of messages, in figures and in frequent turns of phrase. */
export function styleStats(messages: readonly string[]): StyleStats {
  const n = messages.length;
  const share = (count: number): number => (n === 0 ? 0 : round(count / n));
  const wordCounts: number[] = [];
  const charCounts: number[] = [];
  const marks = { comma: 0, period: 0, question: 0, exclamation: 0, ellipsis: 0, colon: 0, semicolon: 0, dash: 0, parenthesis: 0 };
  let questions = 0;
  let exclamations = 0;
  let emojis = 0;
  let lowerStarts = 0;
  let noStops = 0;
  let totalWords = 0;
  const openers = new Map<string, number>();
  const closers = new Map<string, number>();
  const phrases = new Map<string, number>();

  for (const message of messages) {
    const words = wordsOf(message).map(fold);
    wordCounts.push(words.length);
    charCounts.push(message.length);
    totalWords += words.length;
    if (message.includes("?")) questions += 1;
    if (message.includes("!")) exclamations += 1;
    if (EMOJI.test(message)) emojis += 1;
    if (/^\p{Ll}/u.test(message)) lowerStarts += 1;
    if (!/[.!?…]["'”’»)\]]*$/u.test(message.trimEnd())) noStops += 1;

    const ellipses = message.match(/\.{3}|…/g)?.length ?? 0;
    marks.ellipsis += ellipses;
    marks.period += (message.match(/\./g)?.length ?? 0) - 3 * (message.match(/\.{3}/g)?.length ?? 0);
    marks.comma += message.match(/,/g)?.length ?? 0;
    marks.question += message.match(/\?/g)?.length ?? 0;
    marks.exclamation += message.match(/!/g)?.length ?? 0;
    marks.colon += message.match(/:(?!\/\/)/g)?.length ?? 0;
    marks.semicolon += message.match(/;/g)?.length ?? 0;
    marks.dash += message.match(/\s[-–—]\s/g)?.length ?? 0;
    marks.parenthesis += message.match(/\(/g)?.length ?? 0;

    if (words.length >= 1) openers.set(words.slice(0, 2).join(" "), (openers.get(words.slice(0, 2).join(" ")) ?? 0) + 1);
    if (words.length >= 3) closers.set(words.slice(-2).join(" "), (closers.get(words.slice(-2).join(" ")) ?? 0) + 1);
    // Each turn of phrase counts once per message, so one long message cannot make a habit.
    const seen = new Set<string>();
    for (let size = 2; size <= 4; size += 1) {
      for (let i = 0; i + size <= words.length; i += 1) {
        const gram = words.slice(i, i + size);
        if (gram.every((w) => STOPWORDS.has(w) || /^\d+$/.test(w))) continue;
        seen.add(gram.join(" "));
      }
    }
    for (const gram of seen) phrases.set(gram, (phrases.get(gram) ?? 0) + 1);
  }

  const min = Math.max(3, Math.ceil(n * 0.01));
  const ranked = top(phrases, 60, min);
  // A phrase contained in a longer one that is about as frequent says nothing more: drop it.
  const kept = ranked.filter(
    (short) => !ranked.some((long) => long.text !== short.text && long.text.includes(short.text) && long.count >= short.count * 0.8),
  );
  const sortedWords = wordCounts.slice().sort((a, b) => a - b);
  const sortedChars = charCounts.slice().sort((a, b) => a - b);
  const per100 = (count: number): number => (totalWords === 0 ? 0 : round((count / totalWords) * 100, 1));

  return {
    messages: n,
    medianWords: percentile(sortedWords, 0.5),
    p90Words: percentile(sortedWords, 0.9),
    medianChars: percentile(sortedChars, 0.5),
    questionShare: share(questions),
    exclamationShare: share(exclamations),
    emojiShare: share(emojis),
    lowercaseStartShare: share(lowerStarts),
    noFinalStopShare: share(noStops),
    punctuationPer100Words: {
      comma: per100(marks.comma),
      period: per100(marks.period),
      question: per100(marks.question),
      exclamation: per100(marks.exclamation),
      ellipsis: per100(marks.ellipsis),
      colon: per100(marks.colon),
      semicolon: per100(marks.semicolon),
      dash: per100(marks.dash),
      parenthesis: per100(marks.parenthesis),
    },
    openers: top(openers, 8, min),
    closers: top(closers, 8, min),
    phrases: kept.slice(0, 15),
  };
}
