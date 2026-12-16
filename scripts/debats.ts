/**
 * Deux penseurs par discipline: list the pairs, or have them debate and keep the transcripts.
 *
 *   npm run debats                                  the 27 disciplines, their two guests and the question (no API call)
 *   npm run debats -- run                           every debate, in French and in English, written to examples/debats/
 *   npm run debats -- run philosophie droit         only these
 *   npm run debats -- run --lang fr --rounds 1      one language, one round
 *
 * `run` calls the Claude API (ANTHROPIC_API_KEY): four replies per debate at two rounds.
 * Options: --lang fr|en|both (both), --rounds 1-4 (2), --out <folder> (examples/debats), --parallel <n> (4).
 * The transcripts are written as the model gave them: no line is edited afterwards.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner } from "../src/agent.js";
import { claudeModel } from "../src/chat/models.js";
import { ChatRoom, emptyChatState, type ChatMessage, type ChatState } from "../src/chat/room.js";
import { loadDotEnv, parseConfig } from "../src/config.js";
import { DEBATS_PAR_DISCIPLINE, findGuest, type DebatDeDiscipline } from "../src/invites/index.js";
import { MemoryStore } from "../src/store.js";

loadDotEnv();

type Lang = "fr" | "en";
const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] ? args.splice(at, 2)[1]! : fallback;
};
const langs: Lang[] = ((l) => (l === "both" ? ["fr", "en"] : [l as Lang]))(option("lang", "both"));
const rounds = Number(option("rounds", "2"));
const out = option("out", path.join("examples", "debats"));
const parallel = Math.max(1, Number(option("parallel", "4")));
const command = args[0];
const wanted = args.slice(1);

const all = Object.entries(DEBATS_PAR_DISCIPLINE);
const name = (slug: string): string => findGuest(slug)?.name ?? slug;

if (command !== "run") {
  for (const [slug, d] of all) console.log(`${slug.padEnd(28)} ${name(d.guests[0])} × ${name(d.guests[1])}\n${" ".repeat(29)}${d.question.fr}\n${" ".repeat(29)}${d.question.en}`);
  console.log(`\n${all.length} disciplines. To hold the debates: npm run debats -- run`);
  process.exit(0);
}

if (!process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY to hold the debates.");
  process.exit(1);
}
const unknown = wanted.filter((slug) => !DEBATS_PAR_DISCIPLINE[slug]);
if (unknown.length > 0) {
  console.error(`Unknown discipline: ${unknown.join(", ")}. See: npm run debats`);
  process.exit(1);
}

const runAgent = createAgentRunner(new Anthropic());
const today = new Date();
const dated = (lang: Lang): string => new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(today);

const TEXT = {
  fr: {
    question: "Question.",
    note: (a: string, b: string, model: string, n: number) =>
      `*Un débat entre deux IA, chacune lisant la question à travers l'œuvre d'un auteur. Des pastiches, jamais des citations : rien de ce qui suit n'a été écrit par ${a} ni par ${b}. Modèle : ${model}, le ${dated("fr")}, ${n} tour${n > 1 ? "s" : ""}, sans une ligne retouchée.*`,
    again: (discipline: string) => `Pour le refaire chez vous, ou changer la question : \`npm run chat\`, bouton *Débat*, « ${discipline} ».`,
    other: "English version",
  },
  en: {
    question: "Question.",
    note: (a: string, b: string, model: string, n: number) =>
      `*A debate between two AIs, each reading the question through an author's work. Pastiches, never quotations: nothing below was written by ${a} or by ${b}. Model: ${model}, ${dated("en")}, ${n} round${n > 1 ? "s" : ""}, not one line edited.*`,
    again: (discipline: string) => `To hold it again yourself, or change the question: \`npm run chat\`, the *Debate* button, "${discipline}".`,
    other: "Version française",
  },
} as const;

function markdown(slug: string, d: DebatDeDiscipline, lang: Lang, model: string, messages: ChatMessage[]): string {
  const t = TEXT[lang];
  const [a, b] = [name(d.guests[0]), name(d.guests[1])];
  const replies = messages.filter((m) => m.kind === "guest" || m.kind === "agent");
  // The signature is a template, not a reply: in French, "de Einstein" is written "d'Einstein".
  const signed = (signature: string): string => (lang === "fr" ? signature.replace(/ de (?=[AEIOUÉÈaeiouéè])/g, " d'") : signature);
  const quoted = replies.map((m) => [`> **${m.author}** ${signed(m.signature ?? "")}\\`, ...m.text.split("\n").map((line) => `> ${line}`.trimEnd())].join("\n")).join("\n>\n");
  return [
    `# ${d.discipline[lang]}${lang === "fr" ? " : " : ": "}${a} × ${b}`,
    "",
    `*[${t.other}](${slug}.${lang === "fr" ? "en" : "fr"}.md)*`,
    "",
    `**${t.question}** ${d.question[lang]}`,
    "",
    t.note(a, b, model, rounds),
    "",
    quoted,
    "",
    t.again(d.discipline[lang]),
    "",
  ].join("\n");
}

async function hold(slug: string, d: DebatDeDiscipline, lang: Lang): Promise<void> {
  const config = parseConfig({
    agent: { role: "A teammate.", whenToAsk: "Ask me.", character: "calm", voice: "Plain." },
    language: lang === "fr" ? "French" : "English",
    salon: { enabled: true, profile: "academic" },
    ...(lang === "fr" ? { messages: { salonSignature: "_{name} IA · une IA qui lit ce sujet à travers l'œuvre de {name}. Un pastiche, jamais une citation._" } } : {}),
  });
  const room = new ChatRoom({ config, model: claudeModel(runAgent, config), store: new MemoryStore<ChatState>(emptyChatState) });
  const messages = await room.debate({ channel: slug, author: "la.vie", participants: [d.guests[0], d.guests[1]], question: d.question[lang], rounds });
  const failed = messages.find((m) => m.kind === "room" && !m.text.startsWith(config.messages.motDeLaFin));
  const replies = messages.filter((m) => m.kind === "guest").length;
  if (failed || replies < rounds * 2) throw new Error(`${slug}.${lang}: ${failed?.text ?? `${replies} replies out of ${rounds * 2}`}`);
  writeFileSync(path.join(out, `${slug}.${lang}.md`), markdown(slug, d, lang, config.model.id, messages));
  console.log(`✓ ${slug}.${lang}.md`);
}

function index(): string {
  const rows = all.map(([slug, d]) => `| ${d.discipline.fr} · ${d.discipline.en} | ${name(d.guests[0])} × ${name(d.guests[1])} | ${d.question.fr}<br>${d.question.en} | [fr](${slug}.fr.md) · [en](${slug}.en.md) |`);
  return [
    "# Deux penseurs par discipline · Two thinkers per discipline",
    "",
    "Vingt-sept disciplines, deux invités du salon pour chacune, une question d'aujourd'hui. Chaque débat a été tenu par deux IA, en deux tours, et il est publié tel que le modèle l'a donné. Ce sont des pastiches, jamais des citations : aucun de ces auteurs n'a écrit ces lignes.",
    "",
    "Twenty-seven disciplines, two guests of le salon for each, one question of today. Each debate was held by two AIs, in two rounds, and is published as the model gave it. These are pastiches, never quotations: none of these authors wrote these lines.",
    "",
    "| Discipline | Invités · Guests | Question | |",
    "|---|---|---|---|",
    ...rows,
    "",
    "Pour les refaire, ou en tenir d'autres · To hold them again, or others:",
    "",
    "```bash",
    "npm run debats -- run philosophie",
    "```",
    "",
    "```bash",
    "npm run chat",
    "```",
    "",
  ].join("\n");
}

mkdirSync(out, { recursive: true });
const jobs = all.filter(([slug]) => wanted.length === 0 || wanted.includes(slug)).flatMap(([slug, d]) => langs.map((lang) => ({ slug, d, lang })));
const failures: string[] = [];
let next = 0;
await Promise.all(
  Array.from({ length: Math.min(parallel, jobs.length) }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++]!;
      try {
        await hold(job.slug, job.d, job.lang);
      } catch (error) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
    }
  }),
);
writeFileSync(path.join(out, "README.md"), index());
console.log(`${jobs.length - failures.length} debates written to ${out}${failures.length ? `, ${failures.length} failed:\n${failures.join("\n")}` : ""}`);
if (failures.length > 0) process.exit(1);
