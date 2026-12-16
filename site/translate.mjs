#!/usr/bin/env node
/**
 * Translates the site, with an AI, into the languages that have no hand-written text.
 *
 *   npm run site:translate            translates what the dictionaries do not have yet
 *   npm run site:translate -- es ar   only these languages
 *   npm run site:translate -- --all   translates everything again
 *
 * The source is the English page: the words of content.mjs and what the page reads from the
 * README and from the code. Each language has one dictionary, site/locales/<code>.json, that
 * maps an English sentence to its translation; a sentence that is no longer on the page leaves
 * the dictionary. A translation that lost a tag, a {placeholder}, an address or a piece of code
 * is asked again, then left out: the page shows the English sentence instead.
 *
 * Needs ANTHROPIC_API_KEY. The model is the one of SITE_TRANSLATE_MODEL (claude-opus-5-5).
 */
import Anthropic from "@anthropic-ai/sdk";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gather, readDictionary, sources } from "./build.mjs";
import { TRANSLATED, unfaithful } from "./locales.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const MODEL = process.env.SITE_TRANSLATE_MODEL || "claude-opus-5-5";
const BATCH_CHARS = 4500;
const PARALLEL = 6;

const system = (language) => `You translate the pages of a website from English into ${language}. The site presents "la.vie", a free and open-source model of AI teammates for team chats (Slack): agents with a first name and a character, short debates between them, and "le salon", where an AI answers in the manner of an author.

You receive a JSON array of strings and you return a JSON array of the same length, in the same order: the translation of each string, and nothing else. No comment, no code fence.

How to translate:
- Write as a careful native writer of ${language} would: natural, plain and warm, never word for word. Keep the register of the source: short sentences, no marketing tone.
- Keep exactly as they are: HTML tags and their attributes, {placeholders} in braces, addresses, Markdown marks (backticks and what is between them, **bold**, *italics*, [label](address): translate the label, keep the address), commands, file names, and the separator " · ".
- Never translate: "la.vie", "C'est la.vie", "Fantôme IA", "le salon", "le courrier", "GitHub", "Slack", "Teams", "Mattermost", "README", "MBTI", the first names of the agents (LucIA, FlorIAn, BastIAn, LilIAn, AenlIA, MaximilIAn, CamélIA and the like: a first name with "IA" in capitals), and the names of invented people (Léa, Kim, Florian).
- A guest's name followed by "IA" ("Nietzsche IA", "Sun Tzu IA") keeps "IA"; the name itself takes its usual form in ${language}.
- French words the source quotes on purpose stay in French, in the same quotation marks: "thèse", "antithèse", "synthèse", "Débattez-en", "qu'en dirait Sun Tzu ?", "fantôme".
- Names of real authors, gods and characters, and titles of works, take the form a reader of ${language} knows; when a work has no usual title in ${language}, keep the original title.
- Job titles in English that are used as such (Chief Happiness Officer, Chief Chaos Officer, Chief Productivity Officer, Chief Plant Officer) stay in English.
- A string that is only a name, a code or a number comes back unchanged.`;

function batches(strings) {
  const out = [];
  let current = [];
  let size = 0;
  for (const s of strings) {
    if (current.length && (size + s.length > BATCH_CHARS || current.length >= 40)) {
      out.push(current);
      current = [];
      size = 0;
    }
    current.push(s);
    size += s.length;
  }
  if (current.length) out.push(current);
  return out;
}

const usage = { input: 0, output: 0, calls: 0 };

async function ask(client, language, strings) {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    system: system(language),
    messages: [{ role: "user", content: JSON.stringify(strings, null, 1) }],
  });
  usage.calls += 1;
  usage.input += response.usage.input_tokens;
  usage.output += response.usage.output_tokens;
  const text = response.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const from = text.indexOf("[");
  const to = text.lastIndexOf("]");
  if (from < 0 || to < from) throw new Error("no array in the answer");
  const list = JSON.parse(text.slice(from, to + 1));
  if (!Array.isArray(list) || list.length !== strings.length) throw new Error(`asked ${strings.length} strings, got ${Array.isArray(list) ? list.length : "something else"}`);
  return list;
}

/** One batch: translated together, cut in two when the answer does not line up, and each unfaithful sentence asked once more alone. */
async function translate(client, language, strings, found) {
  let list;
  try {
    list = await ask(client, language, strings);
  } catch (error) {
    if (strings.length === 1) return console.warn(`  left in English (${error.message}): ${strings[0].slice(0, 70)}`);
    const half = Math.ceil(strings.length / 2);
    await translate(client, language, strings.slice(0, half), found);
    await translate(client, language, strings.slice(half), found);
    return;
  }
  for (const [i, source] of strings.entries()) {
    const wrong = unfaithful(source, list[i]);
    if (!wrong) found.set(source, list[i]);
    else if (strings.length > 1) await translate(client, language, [source], found);
    else console.warn(`  left in English (${wrong}): ${source.slice(0, 70)}`);
  }
}

async function pool(tasks, size) {
  let next = 0;
  await Promise.all(Array.from({ length: size }, async () => {
    while (next < tasks.length) await tasks[next++]();
  }));
}

const args = process.argv.slice(2);
const again = args.includes("--all");
const wanted = args.filter((a) => !a.startsWith("--"));
const targets = TRANSLATED.filter((l) => wanted.length === 0 || wanted.includes(l.code));
if (targets.length === 0) throw new Error(`No such language. The translated ones: ${TRANSLATED.map((l) => l.code).join(", ")}.`);

const all = await gather();
const page = sources(all.en);
const client = new Anthropic({ maxRetries: 4, timeout: 600_000 });
await mkdir(path.join(here, "locales"), { recursive: true });

const jobs = [];
const work = [];
for (const loc of targets) {
  const old = again ? {} : await readDictionary(loc.code);
  const found = new Map(page.filter((s) => old[s] !== undefined && !unfaithful(s, old[s])).map((s) => [s, old[s]]));
  const todo = page.filter((s) => !found.has(s));
  work.push({ loc, found, todo: todo.length });
  for (const batch of batches(todo)) jobs.push(() => translate(client, loc.english, batch, found));
}
console.log(`${page.length} sentences on the page; ${work.map((w) => `${w.loc.code}: ${w.todo} to translate`).join(", ")}. Model: ${MODEL}.`);
await pool(jobs, PARALLEL);

for (const { loc, found } of work) {
  // In the order of the page, so that a change reads well in a diff.
  const dictionary = Object.fromEntries(page.filter((s) => found.has(s)).map((s) => [s, found.get(s)]));
  await writeFile(path.join(here, "locales", `${loc.code}.json`), JSON.stringify(dictionary, null, 1) + "\n");
  console.log(`${loc.code}: ${found.size} of ${page.length} sentences translated.`);
}
console.log(`${usage.calls} calls, ${usage.input} tokens read, ${usage.output} tokens written.`);
