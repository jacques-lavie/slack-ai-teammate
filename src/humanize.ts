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
export function clampReply(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const sentenceEnd = Math.max(
    head.lastIndexOf(". "),
    head.lastIndexOf("! "),
    head.lastIndexOf("? "),
    head.lastIndexOf(".\n"),
    head.lastIndexOf("\n"),
  );
  if (sentenceEnd >= max * 0.5) return head.slice(0, sentenceEnd + 1).trimEnd();
  const wordEnd = head.lastIndexOf(" ");
  return `${head.slice(0, wordEnd > 0 ? wordEnd : max).trimEnd()}…`;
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
