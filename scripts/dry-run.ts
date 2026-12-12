/**
 * Try a persona without touching Slack.
 *
 *   npm run dry-run -- --prompt                 print the system prompt, no API call
 *   npm run dry-run -- "What did we decide?"    ask the agent, print what it would post
 *   npm run dry-run -- --route ambient "..."    as an unprompted message
 *   npm run dry-run -- --as U0123ABCDEF "..."   as a given person (for per-person styles)
 *
 * The run has notes (in memory) and, if enabled in the config, web tools. It has no
 * Slack tools, since there is no workspace behind it.
 */
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner } from "../src/agent.js";
import { costUsd } from "../src/budget.js";
import { loadConfig, loadDotEnv } from "../src/config.js";
import { clampReply, parseDecision, toSlackMrkdwn } from "../src/humanize.js";
import { buildSystemPrompt, buildTurn, type TurnInput } from "../src/prompt.js";
import { redactSecrets } from "../src/redact.js";
import type { Toolbox } from "../src/tools.js";

loadDotEnv();
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};
const printPrompt = args.includes("--prompt");
const routeKind = (flag("--route") ?? "mention") as TurnInput["route"];
const asUser = flag("--as") ?? "U0000000000";
const configFile = flag("--config") ?? process.env.AGENT_CONFIG ?? "config/agent.yaml";
const question = args.filter((a) => !a.startsWith("--")).join(" ");

const config = loadConfig(configFile);
const toolbox: Toolbox = {
  tools: config.access.web
    ? [
        { type: "web_search_20260318", name: "web_search", max_uses: 5 },
        { type: "web_fetch_20260318", name: "web_fetch", max_uses: 5 },
      ]
    : [],
  mcpServers: [],
  names: [],
};
const system = buildSystemPrompt(config, { search: false, web: config.access.web, mcp: [] });

if (printPrompt || !question) {
  console.log(system);
  if (!printPrompt) console.error('\nNo message given. Usage: npm run dry-run -- "your message"');
  process.exit(0);
}

const turn = buildTurn(config, {
  now: new Date(),
  route: routeKind,
  conversation: { id: "C0000000000", name: "dry-run", type: "public_channel" },
  requester: { id: asUser, name: "Dry run", isAdmin: config.access.admins.includes(asUser) },
  notes: [],
  transcript: [],
  message: { text: question, ts: `${Math.floor(Date.now() / 1000)}.000000` },
  files: [],
});

const result = await createAgentRunner(new Anthropic())({
  config,
  system,
  content: [{ type: "text", text: turn }],
  toolbox,
});
const decision = parseDecision(result.text);

console.log(
  decision.silent
    ? "(the agent would stay silent)"
    : clampReply(toSlackMrkdwn(redactSecrets(decision.text)), config.behavior.maxReplyChars),
);
console.error(
  `\n[${config.model.id}, ${result.iterations} step(s), ~$${costUsd(result.usage, config.model.pricing).toFixed(4)}` +
    `${decision.confidence === undefined ? "" : `, confidence ${decision.confidence}`}]`,
);
