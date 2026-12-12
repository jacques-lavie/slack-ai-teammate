import { containsSecret, redactSecrets } from "./redact.js";
import { fold, wordsOf } from "./text.js";

/**
 * The privacy lint: what a persona card may not contain, checked by code after the model
 * wrote it and again each time the card is loaded. The prompt states the same rules; this
 * is the part that does not rely on the model having followed them.
 */
export type FindingKind =
  | "email"
  | "phone"
  | "url"
  | "amount"
  | "number"
  | "secret"
  | "name"
  | "quote"
  | "topic"
  | "dated"
  | "flaw"
  | "control"
  | "verbatim"
  | "source-name";

export interface Finding {
  kind: FindingKind;
  /** Where in the card, e.g. "convictions[2]". */
  path: string;
  /** The text that matched. */
  match: string;
  hint?: string;
}

export interface LintOptions {
  /** Capitalised words that are not private names, added to the built-in list. */
  allow?: readonly string[];
  path?: string;
}

/**
 * Capitalised words that are not somebody's name. Everything else that starts with a
 * capital in the middle of a sentence is treated as a proper noun.
 */
export const ALLOWED_WORDS: readonly string[] = [
  "I", "AI", "IA", "OK", "Slack",
  "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
  "English", "French", "Spanish", "German", "Italian", "Portuguese", "Dutch",
  "CEO", "CTO", "CFO", "COO", "HR", "RH", "FAQ", "PDF", "API", "KPI", "ROI", "B2B", "B2C", "FYI", "TBD",
];

const W = "[\\p{L}\\p{N}_]";
const CURRENCY = "(?:€|\\$|£|¥|EUR|USD|GBP|CHF|CAD|euros?|dollars?|pounds?|francs?)";
const MAGNITUDE = "(?:k|K|M|bn|Md|Mds|Mrd|thousand|millions?|billions?|milliards?|mille)";
const NUM = "\\d[\\d\\s.,'’]*";

/** Order matters: what an earlier pattern matched is blanked out before the next one runs. */
const SHAPES: { kind: FindingKind; pattern: RegExp; keep?: (match: string) => boolean }[] = [
  { kind: "email", pattern: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu },
  { kind: "url", pattern: /(?:https?:\/\/|www\.)[^\s<>"'|)]+/giu },
  // A bare domain: two lower-case labels around a dot, with no space after the dot.
  { kind: "url", pattern: /(?<![\p{L}\p{N}@.-])[a-z0-9][a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}(?![\p{L}\p{N}])(?:\/[^\s<>"'|)]*)?/gu },
  { kind: "amount", pattern: new RegExp(`${NUM}\\s?${MAGNITUDE}?\\s?${CURRENCY}(?!${W})`, "gu") },
  { kind: "amount", pattern: new RegExp(`${CURRENCY}\\s?${NUM}(?:\\s?${MAGNITUDE}(?!${W}))?`, "gu") },
  {
    kind: "phone",
    pattern: /(?<![\p{L}\p{N}])\+?\(?\d[\d\s().-]{6,}\d(?![\p{L}\p{N}])/gu,
    keep: (m) => {
      const digits = m.replace(/\D/g, "").length;
      return digits >= 8 && digits <= 15;
    },
  },
  { kind: "amount", pattern: new RegExp(`${NUM}\\s?${MAGNITUDE}(?!${W})`, "gu") },
  {
    kind: "amount",
    pattern: new RegExp(`(?<!${W})(?:thousand|millions?|billions?|milliards?)\\s+(?:d['’e]\\s*)?${CURRENCY}(?!${W})`, "giu"),
  },
  // What is left: any figure of two digits or more, a decimal, a percentage.
  { kind: "number", pattern: /\d+[.,]\d+|\d+\s?%|\d{2,}/gu },
];

/** Subjects a card stays away from. Matched on lower-cased text; the hint names the subject. */
const TOPICS: { hint: string; pattern: RegExp }[] = [
  {
    hint: "family",
    pattern:
      /(?<![\p{L}])(?:family|wife|husband|spouse|kids?|child|children|daughter|mother|father|parents?|brother|sister|girlfriend|boyfriend|wedding|divorced?|pregnan\w+|famille|épouse|epouse|époux|mari|enfants?|fille|mère|père|frère|sœur|soeur|mariage|bébé|conjointe?|compagne|compagnon)(?![\p{L}])/giu,
  },
  {
    hint: "health",
    pattern:
      /(?<![\p{L}])(?:health|illness|sick|disease|doctor|hospital|surgery|medical|therap\w+|medication|burn-?out|cancer|depress\w+|santé|sante|maladie|malade|médecin|medecin|médical\w*|hôpital|hopital|chirurgie|thérapie|médicaments?|dépression)(?![\p{L}])/giu,
  },
  {
    hint: "personal money",
    pattern:
      /(?<![\p{L}])(?:salary|salaries|mortgage|inheritance|net worth|personal finances?|savings|bank account|tax return|salaires?|patrimoine|héritage|impôts|prêt immobilier|crédit immobilier|compte bancaire|épargne)(?![\p{L}])/giu,
  },
  {
    hint: "travel",
    pattern:
      /(?<![\p{L}])(?:travel\w*|trips?|flights?|vacations?|holidays?|airports?|visa|voyages?|vacances|aéroports?|congés)(?![\p{L}])/giu,
  },
];

/** Words that point at something going on right now: a card describes habits, not this week. */
const DATED =
  /(?<![\p{L}])(?:yesterday|today|tomorrow|tonight|(?:last|next|this) (?:week|month|quarter|year)|currently negotiating|ongoing (?:deal|negotiation|lawsuit|sale)|hier|aujourd'hui|aujourd’hui|demain|ce soir|(?:la semaine|le mois|l'année|l’année) (?:dernière|dernier|prochaine|prochain)|cette (?:semaine|année)|ce (?:mois-ci|trimestre)|en cours de (?:négociation|signature|vente))(?![\p{L}])/giu;

/** A card lists working qualities. A flaw has no field, and no sentence either. */
const FLAWS =
  /(?<![\p{L}])(?:weakness(?:es)?|flaws?|shortcomings?|blind spots?|(?:bad|poor|terrible) at|struggles? (?:with|to)|(?<!never )fails? to|tends? to forget|impatient|stubborn|disorgani[sz]ed|procrastinat\w+|(?<!par )(?<!à )(?<!a )défauts?|faiblesses?|points? faibles?|lacunes?|mauvaise? en|a du mal|impatiente?|têtue?|désorganisée?|procrastin\w+)(?![\p{L}])/giu;

/**
 * Traits no agent of this repository may be built on: watching people, ranking them,
 * leaning on them. The agents are on the team's side (see principle.ts).
 */
const CONTROL =
  /(?<![\p{L}])(?:surveill\w+|micro-?manag\w+|flique\w*|keeps? (?:an eye|tabs) on|monitor(?:s|ing)? (?:people|employees|staff|the team|everyone|who|what each)|track(?:s|ing)? (?:people|employees|staff|who)|rank(?:s|ing)? (?:people|employees|staff|colleagues|the team)|stack[- ]rank\w*|rat(?:es?|ing) (?:people|employees|staff|colleagues)|compar(?:es?|ing) (?:people|employees|staff|colleagues)|name and shame|(?:puts?|keeps?|applies|apply|piles?) (?:the |on the )?pressure|pressur(?:es?|ing) (?:people|employees|staff|the team)|class(?:e|er|ent|ement)(?: de| des)? (?:les |ses |des )?(?:salarié|employé|collaborat|collègue)\w*|not(?:e|er|ent|ation)(?: de| des)? (?:les |ses |des )?(?:salarié|employé|collaborat|collègue)\w*|compar(?:e|er|ent) (?:les |ses |des )?(?:salarié|employé|collaborat|collègue)\w*|met(?:s|tre|tent)? (?:la |sous )pression|mise sous pression|fait la morale)(?![\p{L}])/giu;

const QUOTED = /["“”«»]\s*([^"“”«»]{12,}?)\s*["“”«»]/gu;

function allowSet(extra: readonly string[] = []): Set<string> {
  return new Set([...ALLOWED_WORDS, ...extra].map(fold));
}

const isCapitalised = (word: string): boolean => /^\p{Lu}/u.test(word);

/**
 * Words that start with a capital where grammar does not ask for one. A capital at the
 * start of a sentence proves nothing, so a first word only counts when a second capitalised
 * word follows it ("Jane Doe said").
 */
export function capitalisedRuns(text: string, allow: Set<string>): string[] {
  const runs: string[] = [];
  // A sentence starts at the beginning, after end punctuation or a colon, and on each new line or list item.
  const pieces = text.split(/(?<=[.!?…:])\s+|\n+|\s+[•–—-]\s+/u);
  for (const piece of pieces) {
    const tokens = piece.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*|[^\s\p{L}\p{N}]+/gu) ?? [];
    let run: string[] = [];
    let runStartsSentence = false;
    let seenWord = false;
    const flush = (): void => {
      if (run.length > 0 && !(runStartsSentence && run.length === 1)) runs.push(run.join(" "));
      run = [];
    };
    for (const token of tokens) {
      const isWord = /^[\p{L}\p{N}]/u.test(token);
      if (!isWord) {
        flush();
        continue;
      }
      // "L'Acme" and "d'Acme": judge what follows the elision.
      const bare = token.replace(/^[\p{L}]['’](?=\p{Lu})/u, "");
      // "I'm", "I've": judge what precedes the apostrophe too.
      const stem = bare.split(/['’]/)[0]!;
      if (isCapitalised(bare) && !allow.has(fold(bare)) && !allow.has(fold(stem))) {
        if (run.length === 0) runStartsSentence = !seenWord;
        run.push(bare);
      } else flush();
      seenWord = true;
    }
    flush();
  }
  return runs;
}

/** Everything in a text that a persona card may not carry. */
export function lintText(text: string, options: LintOptions = {}): Finding[] {
  const path = options.path ?? "text";
  const allow = allowSet(options.allow);
  const findings: Finding[] = [];
  const add = (kind: FindingKind, match: string, hint?: string): void => {
    const clean = match.trim();
    if (clean && !allow.has(fold(clean))) findings.push({ kind, path, match: clean, ...(hint ? { hint } : {}) });
  };

  if (containsSecret(text)) add("secret", "a credential-shaped string");
  for (const match of text.matchAll(QUOTED)) {
    if (wordsOf(match[1]!).length >= 3) add("quote", match[0]);
  }

  // Shapes first; each match is blanked so that a phone number is not reported again as a figure.
  let rest = redactSecrets(text);
  for (const shape of SHAPES) {
    rest = rest.replace(shape.pattern, (match) => {
      if (shape.keep && !shape.keep(match)) return match;
      add(shape.kind, match);
      return " ".repeat(match.length);
    });
  }

  for (const topic of TOPICS) for (const match of rest.matchAll(topic.pattern)) add("topic", match[0], topic.hint);
  for (const match of rest.matchAll(DATED)) add("dated", match[0]);
  for (const match of rest.matchAll(FLAWS)) add("flaw", match[0]);
  for (const match of rest.matchAll(CONTROL)) add("control", match[0]);
  for (const run of capitalisedRuns(rest, allow)) add("name", run);
  return findings;
}

export function formatFindings(findings: Finding[]): string {
  return findings
    .map((f) => `  - ${f.path}: ${f.kind}${f.hint ? ` (${f.hint})` : ""} "${f.match}"`)
    .join("\n");
}

// ---------------------------------------------------------------- work, and only work

/**
 * Private subjects beyond those of TOPICS. A Fantôme IA carries a person's work and their way of
 * working; it carries none of these, and a message that touches one never leaves the machine.
 */
const PRIVATE_TOPICS: { hint: string; pattern: RegExp }[] = [
  {
    hint: "religion",
    pattern:
      /(?<![\p{L}])(?:religio\w+|religieu\w+|pray(?:er|ers|ing)|prière|ramadan|shabbat|mosque|mosquée|synagogue|baptism|baptême)(?![\p{L}])/giu,
  },
  {
    hint: "politics",
    pattern:
      /(?<![\p{L}])(?:political (?:views?|opinions?|leanings?|party)|opinions? politiques?|parti politique|union member(?:ship)?|syndiquée?s?)(?![\p{L}])/giu,
  },
  {
    hint: "love life",
    pattern: /(?<![\p{L}])(?:love life|sexual\w*|sexuel\w*|vie (?:amoureuse|sentimentale)|honeymoon|lune de miel)(?![\p{L}])/giu,
  },
  {
    hint: "home",
    pattern:
      /(?<![\p{L}])(?:home address|i live (?:at|in)|(?:he|she) lives (?:at|in)|moving house|adresse (?:personnelle|du domicile)|j['’]habite|(?:il|elle) habite|déménage\w*)(?![\p{L}])/giu,
  },
  {
    hint: "identity",
    pattern:
      /(?<![\p{L}])(?:date of birth|born on|birthday|social security|passport|date de naissance|née? le|sécurité sociale|numéro de sécu\w*|passeport|iban)(?![\p{L}])/giu,
  },
];

/** How to reach a person: never part of what a fantôme knows. Stricter than SHAPES, so that a date is not a phone number. */
const CONTACTS: { kind: "email" | "phone"; label: string; pattern: RegExp }[] = [
  { kind: "email", label: "[email]", pattern: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu },
  {
    kind: "phone",
    label: "[phone]",
    pattern:
      /(?<![\p{L}\p{N}])(?:(?:\+|00)\d{1,3}[\s.-]?(?:\(0\)[\s.-]?)?\d(?:[\s.-]?\d){6,11}|0\d(?:[\s.-]?\d{2}){4}|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})(?![\p{L}\p{N}])/gu,
  },
];

/**
 * Does a message touch a private subject (family, health, personal money, holidays, religion,
 * politics, love life, home, identity papers)? Returns the subject, or undefined. This is the
 * sieve of a Fantôme IA: what it catches is dropped before any sample is built.
 */
export function isPrivate(text: string): string | undefined {
  // search() ignores the "g" flag and lastIndex, so the shared patterns stay stateless.
  return [...TOPICS, ...PRIVATE_TOPICS].find((topic) => text.search(topic.pattern) !== -1)?.hint;
}

/**
 * What a line of professional notes may not carry. Unlike a persona card, such a line may name
 * a product, a tool or a customer and give a figure: that is the work. It may not carry a way
 * to reach someone, a credential, a private subject, or anything about watching people.
 */
export function lintProfessional(text: string, options: LintOptions = {}): Finding[] {
  const path = options.path ?? "text";
  const allow = allowSet(options.allow);
  const findings: Finding[] = [];
  const add = (kind: FindingKind, match: string, hint?: string): void => {
    const clean = match.trim();
    if (clean && !allow.has(fold(clean))) findings.push({ kind, path, match: clean, ...(hint ? { hint } : {}) });
  };
  if (containsSecret(text)) add("secret", "a credential-shaped string");
  let rest = redactSecrets(text);
  for (const contact of CONTACTS) {
    rest = rest.replace(contact.pattern, (match) => {
      add(contact.kind, match);
      return " ".repeat(match.length);
    });
  }
  // Leave is part of a handover ("back on the 20th"), so the travel words pass here.
  const topics = [...TOPICS.filter((t) => t.hint !== "travel"), ...PRIVATE_TOPICS];
  for (const topic of topics) for (const match of rest.matchAll(topic.pattern)) add("topic", match[0], topic.hint);
  for (const match of rest.matchAll(CONTROL)) add("control", match[0]);
  return findings;
}

/** Mask how to reach people, and credentials, in a work message before it is sampled. Names and figures stay. */
export function maskContacts(text: string): string {
  let out = redactSecrets(text)
    .replace(/<@[^>]*>/g, "[someone]")
    .replace(/<![^>]*>/g, "")
    .replace(/<#[^|>]*\|([^>]*)>/g, "#$1")
    .replace(/<(?:https?:|mailto:)[^|>]*\|([^>]*)>/g, "$1");
  for (const contact of CONTACTS) out = out.replace(contact.pattern, contact.label);
  return out;
}

// ---------------------------------------------------------------- the source messages

export interface SourceIndex {
  /** Words that only ever appear capitalised in the messages, and at least once mid-sentence. */
  names: Set<string>;
  /** Every run of SHINGLE words found in the messages, folded. */
  shingles: Set<string>;
}

/** How many consecutive words a card may share with a message before it counts as a quote. */
export const SHINGLE = 6;

/**
 * What the founder's own messages contain that must not surface in the card: the proper
 * nouns they use, and their sentences word for word. Built locally, never sent anywhere.
 */
export function indexSource(messages: readonly string[], allow: readonly string[] = []): SourceIndex {
  const allowed = allowSet(allow);
  const capitalised = new Map<string, number>();
  const lower = new Set<string>();
  const shingles = new Set<string>();
  for (const message of messages) {
    for (const run of capitalisedRuns(message, allowed)) {
      for (const word of run.split(" ")) {
        // Long words in capitals are emphasis, not names. Short ones are acronyms and count.
        if (word.length > 5 && word === word.toUpperCase()) continue;
        if (word.length >= 2) capitalised.set(fold(word), (capitalised.get(fold(word)) ?? 0) + 1);
      }
    }
    const words = wordsOf(message);
    for (const word of words) if (!isCapitalised(word)) lower.add(fold(word));
    const folded = words.map(fold);
    for (let i = 0; i + SHINGLE <= folded.length; i += 1) shingles.add(folded.slice(i, i + SHINGLE).join(" "));
  }
  const names = new Set([...capitalised.keys()].filter((word) => !lower.has(word)));
  return { names, shingles };
}

/** A card checked against the messages it came from: no name of theirs, no sentence of theirs. */
export function lintAgainstSource(text: string, source: SourceIndex, options: LintOptions = {}): Finding[] {
  const path = options.path ?? "text";
  const allow = allowSet(options.allow);
  const findings: Finding[] = [];
  const words = wordsOf(text);
  const seen = new Set<string>();
  for (const word of words) {
    const key = fold(word);
    if (source.names.has(key) && !allow.has(key) && !seen.has(key)) {
      seen.add(key);
      findings.push({ kind: "source-name", path, match: word });
    }
  }
  const folded = words.map(fold);
  for (let i = 0; i + SHINGLE <= folded.length; i += 1) {
    if (source.shingles.has(folded.slice(i, i + SHINGLE).join(" "))) {
      findings.push({ kind: "verbatim", path, match: words.slice(i, i + SHINGLE).join(" ") });
      i += SHINGLE - 1;
    }
  }
  return findings;
}

/**
 * Mask what a message carries that the model has no use for, before a sample of messages
 * is sent for distillation: addresses, links, phone numbers, amounts, credentials, mentions,
 * and the proper nouns found in the messages.
 */
export function scrub(text: string, source?: SourceIndex, allow: readonly string[] = []): string {
  const allowed = allowSet(allow);
  let out = redactSecrets(text).replace(/<[@#!][^>]*>/g, "[name]");
  const labels: Partial<Record<FindingKind, string>> = { email: "[email]", url: "[link]", phone: "[phone]", amount: "[amount]" };
  for (const shape of SHAPES) {
    const label = labels[shape.kind];
    if (!label) continue;
    out = out.replace(shape.pattern, (match) => (shape.keep && !shape.keep(match) ? match : label));
  }
  // Longest runs first, so that "Jane Doe" becomes one "[name]".
  for (const run of capitalisedRuns(out, allowed).sort((a, b) => b.length - a.length)) {
    out = out.split(run).join("[name]");
  }
  if (source) {
    out = out.replace(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu, (word) =>
      source.names.has(fold(word)) && !allowed.has(fold(word)) ? "[name]" : word,
    );
  }
  return out.replace(/\[name\](?:\s+\[name\])+/g, "[name]");
}
