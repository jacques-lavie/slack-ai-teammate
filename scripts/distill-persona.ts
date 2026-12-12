/**
 * Build a persona card (persona.json) from the founder's own outgoing messages.
 *
 *   npm run distill-persona -- --in exports/                      read, measure, ask the model, check, write
 *   npm run distill-persona -- --in exports/ --stats-only         measure only: no model call, nothing leaves the machine
 *   npm run distill-persona -- --in exports/ --show-request       print what would be sent to the model, and stop
 *
 * Options:
 *   --in <dir>          folder of exports (.txt, .md, .json, .csv), read recursively
 *   --out <file>        where to write the card (default: config/persona.json)
 *   --author <name>     in exports that carry an author, keep only this person's messages
 *   --founder <name>    the founder's first name: the agent is named after it when it has an "ia" (Florian, FlorIAn)
 *   --allow <a,b,c>     capitalised words that are not private names (a trade term, a tool)
 *   --language <name>   language of the card (default: English)
 *   --config <file>     agent config, for the list of first names and the model (default: config/agent.yaml if present)
 *
 * What stays on this machine: the exports, and every figure measured on them. What is
 * sent to the Claude API: the figures, and a sample of messages in which names, amounts,
 * links, addresses and phone numbers were masked first. The card that comes back is
 * checked by code; a card that fails the checks is not written, and the command exits with 1.
 * A card that passes is written with "reviewed": false: read it, edit it, then set it to true.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { loadConfig, loadDotEnv } from "../src/config.js";
import { buildDistillSystem, buildDistillUser, distillPersona, draftSchema, pickSample } from "../src/persona.js";
import { formatFindings, indexSource } from "../src/privacy.js";
import { readExports, styleStats } from "../src/style.js";

loadDotEnv();
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const has = (name: string): boolean => args.includes(name);

const dir = option("--in");
if (!dir) {
  console.error("Usage: npm run distill-persona -- --in <folder of exports> [--out config/persona.json] [--stats-only]");
  process.exit(2);
}
const out = option("--out") ?? "config/persona.json";
const allow = (option("--allow") ?? "").split(",").map((w) => w.trim()).filter(Boolean);
const configFile = option("--config") ?? (existsSync("config/agent.yaml") ? "config/agent.yaml" : undefined);
const config = configFile ? loadConfig(configFile) : undefined;
const founder = option("--founder") ?? config?.persona?.founder;

const { messages, files } = readExports(dir, { author: option("--author") });
if (messages.length < 30) {
  console.error(`Only ${messages.length} message(s) found in ${files.length} file(s): too few to describe a way of working. Add exports.`);
  process.exit(1);
}
const stats = styleStats(messages);
console.error(`${messages.length} messages read from ${files.length} file(s). Style figures, measured here:`);
console.error(JSON.stringify(stats, null, 2));
if (has("--stats-only")) process.exit(0);

if (has("--show-request")) {
  const source = indexSource(messages, allow);
  console.log(buildDistillSystem({ language: option("--language"), prenoms: config?.prenoms }));
  console.log("\n----------\n");
  console.log(buildDistillUser(stats, pickSample(messages), source, allow));
  process.exit(0);
}

// Credentials come from the environment: ANTHROPIC_API_KEY, or an `ant auth login` profile.
const client = new Anthropic();
const result = await distillPersona({
  messages,
  stats,
  allow,
  founder,
  prenoms: config?.prenoms,
  taken: config ? [config.agent.name] : [],
  language: option("--language"),
  complete: async ({ system, user }) => {
    const message = await client.messages
      .stream({
        model: config?.model.id ?? "claude-opus-5-5",
        max_tokens: 8000,
        thinking: { type: "adaptive" },
        system,
        messages: [{ role: "user", content: user }],
        output_config: { effort: "high", format: zodOutputFormat(draftSchema) },
      })
      .finalMessage();
    if (message.stop_reason === "refusal") throw new Error("The model declined to write the card.");
    return message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  },
});

if (!result.ok) {
  console.error(`\nNo card written: it failed the checks after ${result.attempts} attempt(s).`);
  if (result.error) console.error(result.error);
  if (result.findings.length > 0) console.error(formatFindings(result.findings));
  console.error("A word flagged as a name by mistake (a trade term, a tool) can be allowed with --allow.");
  process.exit(1);
}

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(result.card, null, 2)}\n`);
console.error(
  `\nCard written to ${out} (${result.attempts} attempt(s)). It is marked "reviewed": false.\n` +
    'Read every line, edit what is wrong, then set "reviewed": true. Check it again with: npm run lint-persona',
);
