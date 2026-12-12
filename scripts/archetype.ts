/**
 * Les agents types: hire a ready-made agent.
 *
 *   npm run archetype -- list                         the cast
 *   npm run archetype -- show ergonome                one card, in full
 *   npm run archetype -- new ergonome                 writes config/ariane.yaml
 *   npm run archetype -- new ergonome --out config/ergo.yaml --name LucIA --language French
 *
 * Then start it like any agent: AGENT_CONFIG=config/ariane.yaml DATA_DIR=data/ariane npm start
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ARCHETYPES, archetypeYaml, findArchetype } from "../src/archetypes.js";
import { fold } from "../src/text.js";

const [command, slug, ...rest] = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const at = rest.indexOf(`--${name}`);
  return at === -1 ? undefined : rest[at + 1];
};

function list(): void {
  for (const family of ["signature", "classique"] as const) {
    console.log(family === "signature" ? "\nLes rôles maison (signature)" : "\nLes classiques");
    for (const a of ARCHETYPES.filter((x) => x.family === family)) {
      console.log(`  ${a.slug.padEnd(34)} ${a.name.padEnd(10)} ${a.title.en}`);
    }
  }
  console.log("\nnpm run archetype -- show <slug>   |   npm run archetype -- new <slug>");
}

function need(): NonNullable<ReturnType<typeof findArchetype>> {
  const a = slug ? findArchetype(slug) : undefined;
  if (!a) {
    console.error(slug ? `No archetype called "${slug}".` : "Which archetype?");
    list();
    process.exit(1);
  }
  return a;
}

if (!command || command === "list") {
  list();
} else if (command === "show") {
  const a = need();
  console.log(`${a.name}, ${a.title.en} (${a.title.fr})\n`);
  console.log(`Role          ${a.role}`);
  console.log(`When to ask   ${a.whenToAsk}`);
  console.log(`Character     ${a.character}`);
  console.log(`Voice         ${a.voice}`);
  console.log(`Expertise     ${a.expertise}`);
  console.log(`Speaks up     only when ${a.speaksUpWhen}`);
  console.log(`Empowers      ${a.empowers}`);
  console.log(`Never         ${a.never.join(" ")}`);
  console.log(`Examples      ${a.examples.join(" | ")}`);
} else if (command === "new") {
  const a = need();
  const name = option("name");
  const out = option("out") ?? path.join("config", `${fold(name ?? a.name).replace(/[^a-z0-9]+/g, "-")}.yaml`);
  if (existsSync(out)) {
    console.error(`${out} already exists. Choose another file with --out, or delete it first.`);
    process.exit(1);
  }
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, archetypeYaml(a, { name, language: option("language") }));
  const data = path.join("data", path.basename(out, ".yaml"));
  console.log(`${out} written: ${name ?? a.name}, ${a.title.en}.`);
  console.log(`Create its Slack app (slack-app-manifest.yaml), then: AGENT_CONFIG=${out} DATA_DIR=${data} npm start`);
} else {
  console.error(`Unknown command "${command}". Use list, show or new.`);
  process.exit(1);
}
