/**
 * Le Fantôme IA: build, check and inspect the AI stand-in of one member of the team.
 *
 *   npm run fantome -- distill --user U0123ABCDEF --in exports/ --author "Camille"    from exports of their messages
 *   npm run fantome -- distill --user U0123ABCDEF --slack                             from the public channels the agent is in
 *   npm run fantome -- distill --user U0123ABCDEF --in exports/ --show-request        print what would be sent to the model, and stop
 *   npm run fantome -- lint data/fantomes/U0123ABCDEF.json                             check a card, also after the person edited it
 *   npm run fantome -- status                                                         who may speak today, by the config's rules
 *
 * Options of distill:
 *   --user <id>         the person's Slack user ID: it names the file, and selects their messages with --slack
 *   --in <dir>          folder of exports of their messages (.txt, .md, .json, .csv), read recursively
 *   --author <name>     in exports that carry an author, keep only this person's messages
 *   --slack             read their messages through the agent's Slack app (SLACK_BOT_TOKEN): public channels only
 *   --days <n>          with --slack, how far back to read (default: 365)
 *   --first-name <n>    their first name: the fantôme is named after it when it has an "ia" (Julia, JulIA). Never sent to the model
 *   --share <file>      what they chose to tell their fantôme, in YAML: see examples/fantome-share.example.yaml
 *   --out <file>        where to write the card (default: data/fantomes/<user>.json)
 *   --allow <a,b,c>     words the checks should let through
 *   --language <name>   language of the card (default: English)
 *   --no-dossiers       the character and what was shared only: no notes distilled from the messages
 *   --config <file>     agent config (default: config/agent.yaml if present)
 *
 * What stays on this machine: the messages, every message that touches a private subject
 * (dropped by the sieve before anything else happens), and the figures measured on the rest.
 * What is sent to the Claude API: the figures, and samples of the remaining messages with
 * contacts and credentials masked. For the character, names and amounts are masked too.
 * The card is checked by code, then written with "consent": { "given": false }. The person
 * reads it, edits it, and gives their consent themselves. Without it, no fantôme starts.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { WebClient } from "@slack/web-api";
import { parse as parseYaml } from "yaml";
import { loadConfig, loadDotEnv } from "../src/config.js";
import { buildDistillSystem, buildDistillUser, draftSchema, pickSample } from "../src/persona.js";
import { formatFindings, indexSource } from "../src/privacy.js";
import {
  buildDossiersSystem,
  buildDossiersUser,
  collectOwnMessages,
  distillFantome,
  dossiersSchema,
  loadFantomeCard,
  professionalOnly,
  FantomeError,
  fantomeState,
} from "../src/fantome.js";
import { readExports, styleStats } from "../src/style.js";

loadDotEnv();
const [command, ...args] = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};
const has = (name: string): boolean => args.includes(name);
const configFile = option("--config") ?? (existsSync("config/agent.yaml") ? "config/agent.yaml" : undefined);
const config = configFile ? loadConfig(configFile) : undefined;
const fail = (message: string, code = 1): never => {
  console.error(message);
  process.exit(code);
};

if (command === "status") {
  if (!config?.fantomes || config.fantomes.members.length === 0) fail("No `fantomes` section in the config: nobody has a Fantôme IA.");
  const now = new Date();
  for (const member of config!.fantomes!.members) {
    const state = fantomeState(member, config!.fantomes!.activation, now, config!.timezone);
    let name = member.name ?? "?";
    let consent = "card not read";
    try {
      const card = loadFantomeCard(path.resolve(member.file), { prenoms: config!.prenoms, requireConsent: false });
      name = member.name ?? card.name;
      consent = card.consent.given ? "consent given" : "NO CONSENT: will not start";
    } catch (error) {
      consent = error instanceof FantomeError ? error.message.split("\n")[0]! : String(error);
    }
    const when = state.away ? `on leave until ${state.until}` : "present";
    console.log(
      `${name.padEnd(12)} ${member.user.padEnd(13)} ${member.role.padEnd(8)} rule: ${state.rule.padEnd(7)} ${when.padEnd(26)} ` +
        `${state.active ? "MAY SPEAK" : "silent"}   (${consent})`,
    );
  }
} else if (command === "lint") {
  const file = args.find((a) => !a.startsWith("--")) ?? fail("Usage: npm run fantome -- lint <card.json>", 2);
  try {
    const card = loadFantomeCard(path.resolve(file), { prenoms: config?.prenoms, requireConsent: false });
    console.log(`${file}: the card of ${card.name} passes the checks.`);
    console.log(
      card.consent.given
        ? `Consent given${card.consent.on ? ` on ${card.consent.on}` : ""}.`
        : 'No consent yet: the person reads the card, then sets "consent": { "given": true } themselves.',
    );
  } catch (error) {
    fail(error instanceof FantomeError ? error.message : String(error));
  }
} else if (command === "distill") {
  const user = option("--user") ?? fail("Usage: npm run fantome -- distill --user <Slack user ID> (--in <folder> | --slack)", 2);
  const out = option("--out") ?? path.join("data", "fantomes", `${user}.json`);
  const allow = (option("--allow") ?? "").split(",").map((w) => w.trim()).filter(Boolean);

  let messages: string[];
  if (has("--slack")) {
    const token = process.env.SLACK_BOT_TOKEN ?? fail("--slack needs SLACK_BOT_TOKEN (see .env.example).");
    const read = await collectOwnMessages(new WebClient(token), user, { days: Number(option("--days") ?? 365) });
    console.error(`${read.messages.length} message(s) of ${user} read in ${read.channels} public channel(s) the agent is a member of.`);
    messages = read.messages;
  } else {
    const dir = option("--in") ?? fail("Give the person's messages: --in <folder of exports>, or --slack.", 2);
    const read = readExports(dir, { author: option("--author") });
    console.error(`${read.messages.length} message(s) read from ${read.files.length} file(s).`);
    messages = read.messages;
  }

  const { kept, removed } = professionalOnly(messages);
  console.error(`${removed} message(s) touched a private subject and were dropped here. ${kept.length} remain.`);
  if (kept.length < 30) fail(`Only ${kept.length} work message(s): too few to describe a way of working. Add messages.`);

  const shareFile = option("--share");
  const shared = shareFile ? (parseYaml(readFileSync(shareFile, "utf8")) as unknown) : undefined;

  if (has("--show-request")) {
    const source = indexSource(kept, allow);
    console.log(buildDistillSystem({ language: option("--language"), prenoms: config?.prenoms }));
    console.log("\n----------\n");
    console.log(buildDistillUser(styleStats(kept), pickSample(kept), source, allow));
    if (!has("--no-dossiers")) {
      console.log("\n==========\n");
      console.log(buildDossiersSystem({ language: option("--language") }));
      console.log("\n----------\n");
      console.log(buildDossiersUser(pickSample(kept), { total: messages.length, removed }));
    }
    process.exit(0);
  }

  // Names already borne by an agent: the config's, and the other fantôme cards next to this one.
  const taken = [config?.agent.name, config?.persona?.name].filter((n): n is string => Boolean(n));
  const folder = path.dirname(out);
  if (existsSync(folder)) {
    for (const file of readdirSync(folder)) {
      if (!file.endsWith(".json") || path.join(folder, file) === out) continue;
      try {
        taken.push((JSON.parse(readFileSync(path.join(folder, file), "utf8")) as { name?: string }).name ?? "");
      } catch {
        // Not a card: nothing to learn from it.
      }
    }
  }

  // Credentials come from the environment: ANTHROPIC_API_KEY, or an `ant auth login` profile.
  const client = new Anthropic();
  const result = await distillFantome({
    messages,
    firstName: option("--first-name"),
    shared,
    allow,
    prenoms: config?.prenoms,
    taken: taken.filter(Boolean),
    language: option("--language"),
    dossiers: !has("--no-dossiers"),
    complete: async ({ kind, system, user: content }) => {
      const message = await client.messages
        .stream({
          model: config?.model.id ?? "claude-opus-5-5",
          max_tokens: 8000,
          thinking: { type: "adaptive" },
          system,
          messages: [{ role: "user", content }],
          output_config: { effort: "high", format: zodOutputFormat(kind === "persona" ? draftSchema : dossiersSchema) },
        })
        .finalMessage();
      if (message.stop_reason === "refusal") throw new Error("The model declined to write the card.");
      return message.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
    },
  });

  if (!result.ok) {
    console.error(`\nNo card written: the step "${result.step}" failed the checks after ${result.attempts} attempt(s).`);
    if (result.error) console.error(result.error);
    if (result.findings.length > 0) console.error(formatFindings(result.findings));
    fail("A word flagged by mistake (a trade term taken for a name, a business word taken for a private subject) can be allowed with --allow.");
  } else {
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(result.card, null, 2)}\n`);
    console.error(
      `\nCard of ${result.card.name} written to ${out} (${result.attempts} model call(s)), with "consent": { "given": false }.\n` +
        "Give the file to the person. They read every line, edit or delete what they do not want in it, then set\n" +
        '"consent": { "given": true, "on": "<today>" } themselves. Check it again with: npm run fantome -- lint ' +
        out,
    );
  }
} else {
  fail("Usage: npm run fantome -- distill | lint | status   (see the top of scripts/fantome.ts)", 2);
}
