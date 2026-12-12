/**
 * Rehearse a debate: what each agent would say, with nothing posted and no Slack.
 *
 *   npm run debate-dry-run -- "We should offer free delivery on every order."
 *   npm run debate-dry-run -- --thread thread.txt     one "Name: message" per line
 *   npm run debate-dry-run -- --first persona "..."   who opens: agent (default) or persona
 *   npm run debate-dry-run -- --prompt                print each agent's debate prompt, no API call
 *
 * In a thread file, a line that starts with one of the agents' names counts as that
 * agent's: the debate then starts from there, as it would in Slack. The config needs a
 * `persona` section and a reviewed card. This run calls the API, and costs a few cents.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner } from "../src/agent.js";
import { loadConfig, loadDotEnv } from "../src/config.js";
import { buildDebateSystem, DEBATE_DEFAULTS, type SalonLine } from "../src/debate.js";
import { loadPersona } from "../src/persona.js";
import { rehearsalDebate, renderRehearsal } from "../src/rehearsal.js";

loadDotEnv();
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};
const threadFile = flag("--thread");
const first = flag("--first");
const configFile = flag("--config") ?? process.env.AGENT_CONFIG ?? "config/agent.yaml";
const printPrompt = args.includes("--prompt");
const idea = args.filter((a) => !a.startsWith("--")).join(" ");

const config = loadConfig(configFile);
if (!config.persona) {
  console.error("This config has no `persona` section: a debate needs two agents.");
  process.exit(2);
}
const card = loadPersona(path.resolve(config.persona.file));
const { debate, debaters } = rehearsalDebate(config, card, createAgentRunner(new Anthropic()));

if (printPrompt) {
  const settings = {
    droitDeReponse: config.debate.droitDeReponse,
    maxReplyChars: config.debate.maxReplyChars,
    minConfidence: config.debate.minConfidence,
    motDeLaFinMaxChars: Math.min(DEBATE_DEFAULTS.motDeLaFinMaxChars, Math.floor(config.debate.maxReplyChars / 2)),
  };
  for (const debater of debaters) {
    console.log(`===== ${debater.name} =====\n`);
    console.log(buildDebateSystem(config, debater, debaters.filter((d) => d !== debater), settings));
    console.log();
  }
  process.exit(0);
}

let lines: SalonLine[];
if (threadFile) {
  lines = readFileSync(threadFile, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): SalonLine => {
      const at = line.indexOf(":");
      const author = at > 0 ? line.slice(0, at).trim() : "A teammate";
      const text = at > 0 ? line.slice(at + 1).trim() : line;
      const speaker = debaters.find((d) => d.name === author);
      return { ...(speaker ? { speaker: speaker.botUserId } : {}), author, text };
    });
} else if (idea) {
  lines = [{ author: "A teammate", text: idea }];
} else {
  console.error('Nothing to debate. Usage: npm run debate-dry-run -- "an idea"   or   --thread thread.txt');
  process.exit(2);
}

const outcome = await debate.rehearse(lines, {
  ...(first ? { first: first === "persona" ? 1 : 0 } : {}),
  openedBy: "person",
});
console.log(renderRehearsal(lines, outcome));
