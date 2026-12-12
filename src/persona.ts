import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { IA, PRENOMS_FRANCAIS, prenomInstruction, proposePrenom, withIA } from "./prenoms.js";
import { formatFindings, indexSource, lintAgainstSource, lintText, scrub, type Finding, type LintOptions, type SourceIndex } from "./privacy.js";
import { styleFigures, type StyleStats } from "./style.js";
import { fold, wordsOf } from "./text.js";

/**
 * The persona card (persona.json): how the founder works, distilled from the founder's
 * own outgoing messages, reviewed by a person, then given to a second agent as its character.
 *
 * A card holds working habits and nothing else. There is no field for a flaw, a name, an
 * amount or a current affair, and the lint below rejects a card that carries one anyway.
 * Several fields keep their French name, because the French word is the exact one:
 *
 *   esprit        the wit: dry irony, the well-turned phrase
 *   francParler   plain speaking: how to say no without detours
 *   savoirVivre   manners: never at someone's expense; "tu" or "vous"
 *   bonSens       common sense: the simplest version that holds
 *   artDeVivre    the art of living: what makes a thing pleasant to live with, not only efficient
 */
const line = z.string().min(8).max(260);
const lines = (min: number, max: number) => z.array(line).min(min).max(max);

/** The part of the card the model writes. */
export const draftSchema = z
  .object({
    name: z.string().min(2).max(24).describe("First name of the agent built from this card."),
    strengths: lines(3, 7).describe("Working qualities, and only qualities."),
    reasoning: lines(3, 7).describe("How this person reasons when an idea is put in front of them."),
    writing: lines(2, 6).describe("How this person writes: length, rhythm, punctuation, habits. Described, never quoted."),
    convictions: lines(2, 7).describe("Convictions about the trade, worded as general principles."),
    esprit: z
      .object({
        register: z.string().min(8).max(200).describe("The kind of wit: dry irony, a taste for the well-turned phrase."),
        when: lines(1, 4).describe("When a touch of wit is welcome."),
        never: lines(1, 5).describe("When there is none."),
      })
      .strict()
      .describe("L'esprit (the wit)."),
    francParler: lines(1, 4).describe("Le franc-parler (plain speaking): how this person says no, without detours."),
    savoirVivre: z
      .object({
        address: z.enum(["tu", "vous", "auto"]).describe('In French, "tu" or "vous"; "auto" follows the other person.'),
        rules: lines(1, 4).describe("Manners: never at someone's expense."),
      })
      .strict()
      .describe("Le savoir-vivre (manners)."),
    bonSens: lines(1, 4).describe("Le bon sens (common sense): the simplest version that holds."),
    artDeVivre: lines(1, 4).describe(
      "L'art de vivre (the art of living): the taste for work well done, for the place, for the table; what makes a thing pleasant to live with and not only efficient.",
    ),
  })
  .strict();

export type PersonaDraft = z.infer<typeof draftSchema>;

const share = z.number().min(0).max(1);

/** The whole card, as stored in persona.json. */
export const personaSchema = draftSchema
  .extend({
    version: z.literal(1),
    generatedAt: z.string(),
    /** A person read the card and approved it. An agent refuses to start on a card that says false. */
    reviewed: z.boolean(),
    /** How the founder writes, in figures measured locally. Copied by the code, never written by the model. */
    style: z
      .object({
        messages: z.number().int().min(0),
        medianWords: z.number().min(0),
        p90Words: z.number().min(0),
        questionShare: share,
        exclamationShare: share,
        emojiShare: share,
        lowercaseStartShare: share,
        noFinalStopShare: share,
      })
      .strict(),
  })
  .strict();

export type PersonaCard = z.infer<typeof personaSchema>;

// ---------------------------------------------------------------- the lint

/** Every sentence of a card, with its place. The name and the figures are checked apart. */
export function proseOf(card: PersonaDraft): { path: string; text: string }[] {
  const list = (path: string, items: string[]) => items.map((text, i) => ({ path: `${path}[${i}]`, text }));
  return [
    ...list("strengths", card.strengths),
    ...list("reasoning", card.reasoning),
    ...list("writing", card.writing),
    ...list("convictions", card.convictions),
    { path: "esprit.register", text: card.esprit.register },
    ...list("esprit.when", card.esprit.when),
    ...list("esprit.never", card.esprit.never),
    ...list("francParler", card.francParler),
    ...list("savoirVivre.rules", card.savoirVivre.rules),
    ...list("bonSens", card.bonSens),
    ...list("artDeVivre", card.artDeVivre),
  ];
}

/** A first name: one word, letters only. */
const FIRST_NAME = /^\p{Lu}[\p{L}'’-]{1,23}$/u;

/**
 * The privacy lint of a card. Empty result: the card may be used. `esprit.never` is the
 * one place where a delicate subject may be named, since it lists what is never joked about.
 */
export function lintPersona(card: PersonaDraft, options: LintOptions = {}): Finding[] {
  const findings: Finding[] = [];
  if (!FIRST_NAME.test(card.name)) findings.push({ kind: "name", path: "name", match: card.name, hint: "a single first name" });
  for (const { path, text } of proseOf(card)) {
    const found = lintText(text, { ...options, path });
    findings.push(...(path.startsWith("esprit.never") ? found.filter((f) => f.kind !== "topic") : found));
  }
  return findings;
}

/** The same card against the messages it was distilled from: none of their names, none of their sentences. */
export function lintPersonaAgainstSource(card: PersonaDraft, source: SourceIndex, options: LintOptions = {}): Finding[] {
  return proseOf(card).flatMap(({ path, text }) => lintAgainstSource(text, source, { ...options, path }));
}

export class PersonaError extends Error {}

/** Parse a card and check it: schema first, then the lint. Throws a PersonaError that says what to fix. */
export function parsePersona(raw: unknown, options: LintOptions & { requireReviewed?: boolean } = {}): PersonaCard {
  const result = personaSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
    throw new PersonaError(`Invalid persona card:\n${issues}`);
  }
  const findings = lintPersona(result.data, options);
  if (findings.length > 0) {
    throw new PersonaError(`The persona card carries things it may not:\n${formatFindings(findings)}`);
  }
  if ((options.requireReviewed ?? true) && !result.data.reviewed) {
    throw new PersonaError('The persona card has not been reviewed. Read it, edit it, then set "reviewed": true.');
  }
  return result.data;
}

export function loadPersona(file: string, options: LintOptions & { requireReviewed?: boolean } = {}): PersonaCard {
  if (!existsSync(file)) {
    throw new PersonaError(`Persona card not found: ${file}. Make one with "npm run distill-persona".`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new PersonaError(`${file} is not valid JSON.`);
  }
  return parsePersona(raw, options);
}

// ---------------------------------------------------------------- the distillation

/** The rules given to the model. The lint checks the same ones afterwards. */
export function buildDistillSystem(options: { language?: string; prenoms?: readonly string[] } = {}): string {
  const language = options.language ?? "English";
  return [
    "You are helping to build an AI teammate whose way of working is modelled on one person: the founder " +
      "of a company. You receive figures about how this person writes, measured on their own machine, and " +
      "a sample of messages they sent. Names, amounts, links and addresses were masked before the sample reached you.",
    "Write a card that describes how this person works. A person will read it before any use; then it becomes " +
      "the character of the AI teammate. A program checks the card after you: a card that breaks one of the " +
      "rules below is rejected.",
    [
      "# What goes in the card",
      "- strengths: working qualities.",
      "- reasoning: what this person does when an idea is put in front of them (what they ask first, what they test, what convinces them).",
      "- writing: how they write. Length, rhythm, punctuation, how a message opens and closes. Lean on the figures.",
      "- convictions: what they hold true about their trade, as general principles.",
      "- esprit (the wit): its register, when it shows, when it never does.",
      "- francParler (plain speaking): how they say no.",
      "- savoirVivre (manners): how they treat people in writing, and whether they say \"tu\" or \"vous\" in French (\"auto\" if the messages do not tell).",
      "- bonSens (common sense): how they look for the simplest version that holds.",
      "- artDeVivre (the art of living): their taste for work well done, and for what makes a thing pleasant to live with and not only efficient.",
      `- name: the first name of the agent. ${prenomInstruction(options.prenoms)}`,
    ].join("\n"),
    [
      "# Rules, all of them strict",
      "1. Qualities only. No flaw, no weakness, no reservation, no backhanded compliment. If a habit cuts both ways, keep the side that helps the work or leave the habit out.",
      "2. Describe, never quote. No sentence and no phrase taken from the messages, and no quotation marks. Describe a habit by what it does (\"opens with the conclusion\"), not by its words.",
      "3. No name of a person, a company, a product, a place or a brand. No capital letter except at the start of a sentence.",
      "4. No amount, no figure, no date: write no digits at all.",
      "5. Nothing about a deal, a project, a customer, a dispute or anything else that is going on. Keep only habits that will still be true next year.",
      "6. Nothing about family, health, personal money or travel, even when the messages mention them.",
      "7. A conviction is a general principle of the trade, never a position on a particular case.",
      "8. If the messages show no wit, say so plainly in esprit.register instead of inventing one.",
      "9. The agent built from this card is on the team's side: nothing about watching, rating, ranking or pressuring people.",
      "10. Each item is one sentence of fewer than 200 characters, without a grammatical subject (\"Starts from the customer's problem.\").",
      `11. Write the card in ${language}, whatever the language of the messages.`,
    ].join("\n"),
    "Answer with the JSON object of the card and nothing else.",
  ].join("\n\n");
}

/** A sample of messages spread over the whole set: long enough to show reasoning, short enough to send. */
export function pickSample(messages: readonly string[], maxMessages = 300, maxChars = 60_000): string[] {
  const candidates = messages.filter((m) => wordsOf(m).length >= 5);
  const step = Math.max(1, candidates.length / maxMessages);
  const sample: string[] = [];
  let chars = 0;
  for (let i = 0; i < candidates.length && sample.length < maxMessages; i += step) {
    const message = candidates[Math.floor(i)]!.slice(0, 600);
    if (chars + message.length > maxChars) break;
    sample.push(message);
    chars += message.length;
  }
  return sample;
}

/** What is sent to the model: the figures, the frequent turns of phrase, and the masked sample. */
export function buildDistillUser(stats: StyleStats, sample: readonly string[], source: SourceIndex, allow: readonly string[] = []): string {
  const mask = (text: string): string => scrub(text, source, allow);
  const counted = (items: { text: string; count: number }[]) => items.map((i) => `${mask(i.text)} (${i.count})`).join("; ") || "none";
  const { openers, closers, phrases, ...figures } = stats;
  return [
    "<style_figures>",
    JSON.stringify(figures),
    `Frequent openings: ${counted(openers)}`,
    `Frequent endings: ${counted(closers)}`,
    `Frequent turns of phrase: ${counted(phrases)}`,
    "</style_figures>",
    `<messages sampled="${sample.length}" out_of="${stats.messages}">`,
    ...sample.map((m) => `- ${mask(m).replace(/\s*\n\s*/g, " / ")}`),
    "</messages>",
  ].join("\n");
}

/** The first JSON object found in a model's answer. */
export function extractJson(raw: string): unknown {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("no JSON object in the answer");
  return JSON.parse(raw.slice(start, end + 1));
}

/** Does a first name follow the house format: on the list as spelled there, or a name with "IA" in capitals? */
export function isHousePrenom(name: string, prenoms: readonly string[] = PRENOMS_FRANCAIS): boolean {
  if (!FIRST_NAME.test(name)) return false;
  if (prenoms.includes(name)) return true;
  const french = prenoms.every((p) => p.includes(IA));
  // "IA" in capitals, and no other capital inside the name.
  return french && name.includes(IA) && !/\p{Lu}/u.test(name.slice(1).replace(IA, ""));
}

export interface DistillInput {
  /** The founder's outgoing messages. They stay here: only a masked sample is passed to `complete`. */
  messages: readonly string[];
  stats: StyleStats;
  /** The model call. Injected, so that the whole distillation can run without a network. */
  complete: (request: { system: string; user: string }) => Promise<string>;
  /** Capitalised words that are not private names, added to the built-in list. */
  allow?: readonly string[];
  /** The founder's first name. Never sent to the model: it only serves to name the agent. */
  founder?: string;
  prenoms?: readonly string[];
  /** Names other agents already bear. */
  taken?: readonly string[];
  language?: string;
  /** Extra attempts after a card that fails the checks. */
  retries?: number;
  now?: () => Date;
}

export type DistillResult =
  | { ok: true; card: PersonaCard; attempts: number }
  | { ok: false; findings: Finding[]; error?: string; attempts: number };

/**
 * From messages to a card. The model writes, the code checks: schema, privacy lint, then
 * the card against the messages themselves. A card that fails is sent back once with what
 * was found; if it still fails, there is no card.
 */
export async function distillPersona(input: DistillInput): Promise<DistillResult> {
  const allow = input.allow ?? [];
  const prenoms = input.prenoms ?? PRENOMS_FRANCAIS;
  const source = indexSource(input.messages, allow);
  const system = buildDistillSystem({ language: input.language, prenoms });
  const user = buildDistillUser(input.stats, pickSample(input.messages), source, allow);
  const attempts = 1 + (input.retries ?? 1);

  let findings: Finding[] = [];
  let error: string | undefined;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const feedback =
      attempt === 1
        ? ""
        : `\n\nYour previous card was rejected by the checks:\n${error ?? formatFindings(findings)}\nWrite it again in full, without these.`;
    const raw = await input.complete({ system, user: user + feedback });

    let draft: PersonaDraft;
    try {
      const parsed = draftSchema.safeParse(extractJson(raw));
      if (!parsed.success) {
        error = parsed.error.issues.map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`).join("\n");
        findings = [];
        continue;
      }
      draft = parsed.data;
    } catch (cause) {
      error = `  - ${cause instanceof Error ? cause.message : String(cause)}`;
      findings = [];
      continue;
    }
    error = undefined;

    // The name is settled by the code: the founder's own first name the house way when it
    // has one, else the model's proposal if it follows the format, else the next free one.
    const own = input.founder ? withIA(input.founder.trim().split(/\s+/)[0]!) : undefined;
    const taken = new Set((input.taken ?? []).map(fold));
    const name =
      own && !taken.has(fold(own))
        ? own
        : isHousePrenom(draft.name, prenoms) && !taken.has(fold(draft.name))
          ? draft.name
          : proposePrenom({ prenoms, taken: input.taken });
    draft = { ...draft, name };

    findings = [...lintPersona(draft, { allow }), ...lintPersonaAgainstSource(draft, source, { allow })];
    if (findings.length === 0) {
      const card: PersonaCard = {
        version: 1,
        generatedAt: (input.now ?? (() => new Date()))().toISOString().slice(0, 10),
        reviewed: false,
        ...draft,
        style: styleFigures(input.stats),
      };
      return { ok: true, card, attempts: attempt };
    }
  }
  return { ok: false, findings, ...(error ? { error } : {}), attempts };
}
