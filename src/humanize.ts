import type { JsonStore } from "./store.js";

/** What the model's final text means once its control markers are read. */
export interface Decision {
  /** The model answered with the [[silent]] marker. */
  silent: boolean;
  /** 0-100, present when the model answered a message that was not addressed to it. */
  confidence?: number;
  /** The reply, markers removed. Empty when silent, or when the model wrote nothing. */
  text: string;
}

const SILENT = /\[\[\s*silent\s*\]\]/i;
const CONFIDENCE = /\[\[\s*confidence\s*:\s*(\d{1,3})\s*\]\]/i;

export function parseDecision(raw: string): Decision {
  const confidenceMatch = raw.match(CONFIDENCE);
  const confidence = confidenceMatch ? Math.min(100, Number(confidenceMatch[1])) : undefined;
  const silent = SILENT.test(raw);
  const text = silent ? "" : raw.replace(CONFIDENCE, "").trim();
  return { silent, confidence, text };
}

/**
 * Keep a reply within the length the team agreed on, cutting at the end of a sentence
 * rather than mid-word. The limit is also stated in the prompt; this is the backstop.
 */
const TITLE_BEFORE_DOT = /(?:^|[\s(«"“'’-])(?:MM?|Mr|Mrs|Ms|Mme|Mlle|Dr|Pr|Prof|St|Ste|Sr|Mgr|Me|cf|vs|\p{Lu})$/u;

export function clampReply(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  // The last end of a sentence. "M. Pasteur", "Dr. Jung" or an initial is not one: cutting there leaves an orphan "M.".
  let sentenceEnd = head.lastIndexOf("\n");
  for (const match of head.matchAll(/[.!?](?=\s)/g)) {
    if (match[0] === "." && TITLE_BEFORE_DOT.test(head.slice(0, match.index))) continue;
    sentenceEnd = Math.max(sentenceEnd, match.index);
  }
  if (sentenceEnd >= max * 0.5) return head.slice(0, sentenceEnd + 1).trimEnd();
  const wordEnd = head.lastIndexOf(" ");
  return `${head.slice(0, wordEnd > 0 ? wordEnd : max).trimEnd()}…`;
}

/**
 * Cut a text at the end of a sentence, never inside one, so that what remains reads as
 * if it had been written that short. Stricter than clampReply: a line break is not a
 * sentence end. With no sentence end in reach, falls back to a word boundary and "…".
 * The result never exceeds `max`.
 */
export function cutAtSentence(text: string, max: number): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  // One extra character, to see whether a full stop sitting at the limit really ends a sentence.
  const head = clean.slice(0, max + 1);
  let cut = -1;
  for (const match of head.matchAll(/[.!?…]+["'”’»)\]*_~]*(?=\s|$)/gu)) {
    const end = match.index + match[0].length;
    if (end <= max) cut = end;
  }
  if (cut > 0) return clean.slice(0, cut).trimEnd();
  const room = clean.slice(0, Math.max(1, max - 1));
  // If the room ends exactly where a word does, that word is kept.
  const wordEnd = /\s/.test(clean.charAt(room.length)) ? room.length : room.lastIndexOf(" ");
  return `${room.slice(0, wordEnd > 0 ? wordEnd : room.length).replace(/[\s,;:]+$/u, "")}…`;
}

/** Turn the Markdown habits that slip through into Slack's own formatting. */
export function toSlackMrkdwn(text: string): string {
  const segments = text.split(/(```[\s\S]*?```|`[^`\n]*`)/g);
  return segments
    .map((segment, i) => {
      if (i % 2 === 1) return segment; // code: leave untouched
      return segment
        .replace(/^#{1,6}\s+(.+)$/gm, "*$1*") // headings -> bold line
        .replace(/\*\*(.+?)\*\*/g, "*$1*") // **bold** -> *bold*
        .replace(/__(.+?)__/g, "*$1*")
        .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, "<$2|$1>") // [label](url) -> <url|label>
        .replace(/^(\s*)[-*]\s+/gm, "$1• "); // list markers
    })
    .join("");
}

/** Counts events per key inside a sliding window. Caps unprompted replies. */
export class RateCap {
  private readonly hits = new Map<string, number[]>();
  constructor(
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  count(key: string): number {
    const cutoff = this.now() - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    this.hits.set(key, recent);
    return recent.length;
  }

  hit(key: string): void {
    this.hits.set(key, [...(this.hits.get(key) ?? []), this.now()]);
  }
}

/**
 * Counts events per key and per day (UTC), in a store: a restart does not give the day back.
 * Caps what the agents do on their own: unprompted remarks, debates.
 */
export class DailyCap {
  constructor(
    private readonly store: JsonStore<Record<string, Record<string, number>>>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }

  count(key: string): number {
    return this.store.read()[this.today()]?.[key] ?? 0;
  }

  hit(key: string): void {
    const today = this.today();
    // Only today is kept: yesterday's counters are of no use.
    this.store.update((days) => ({ [today]: { ...(days[today] ?? {}), [key]: (days[today]?.[key] ?? 0) + 1 } }));
  }
}
