/**
 * Le salon: look at the guests, and try one without touching Slack.
 *
 *   npm run salon -- list                      every guest, family by family
 *   npm run salon -- list auteurs              one family: auteurs, ecoles, fiction, mbti, pays, disciplines, dieux, types, nations, regards
 *   npm run salon -- show nietzsche            the card of a guest
 *   npm run salon -- prompt nietzsche          the system prompt built from the card, no API call
 *   npm run salon -- mbti [ENFP]               three figures for each of the sixteen types
 *   npm run salon -- pays [Japon]              one thinker per country
 *   npm run salon -- ask nietzsche "Should we rewrite it all?"            ask one guest
 *   npm run salon -- ask nietzsche,sun-tzu "Should we rewrite it all?"    two guests, the second reads the first
 *   npm run salon -- say "Invite Nietzsche : faut-il tout réécrire ?"     as in Slack: who is invited, and what they answer
 *
 * `ask` and `say` call the Claude API (ANTHROPIC_API_KEY). Options: --config <file>, --language <name>.
 * Nothing is posted anywhere: the reply is printed, with the line the program writes above it.
 */
import { existsSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner, NO_TOOLS } from "../src/agent.js";
import { costUsd } from "../src/budget.js";
import { loadConfig, loadDotEnv, parseConfig, type Config } from "../src/config.js";
import { enforceOpinionOnly } from "../src/founder.js";
import { clampReply, parseDecision, toSlackMrkdwn } from "../src/humanize.js";
import {
  findGuest,
  GUEST_FAMILIES,
  GUESTS,
  guestsOf,
  MBTI_TRIOS,
  MBTI_TYPES,
  PENSEUR_PAR_PAYS,
  penseurDe,
  trio,
  type Guest,
} from "../src/invites/index.js";
import type { MbtiType } from "../src/mbti.js";
import { redactSecrets } from "../src/redact.js";
import { buildGuestSystemPrompt, buildGuestTurn, findInvitations, guestLabel, guestSignature, type Invitation } from "../src/salon.js";

loadDotEnv();
const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const [, value] = args.splice(i, 2);
  return value;
};
const configFile = flag("--config") ?? process.env.AGENT_CONFIG ?? "config/agent.yaml";
const language = flag("--language");
const command = args[0];
const rest = args.slice(1);

function config(): Config {
  const base = existsSync(configFile)
    ? loadConfig(configFile)
    : parseConfig({ agent: { role: "A teammate.", whenToAsk: "Ask me.", character: "calm", voice: "Plain." } });
  return language ? { ...base, language } : base;
}

const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const need = (query: string | undefined): Guest => {
  const guest = query ? findGuest(query) : undefined;
  return guest ?? fail(`No guest called "${query ?? ""}". See: npm run salon -- list`);
};

const line = (g: Guest): string => {
  const notes = (g.living ? " · alive: third person only" : "") + (g.fiction ? " · fiction" : "");
  return `  ${g.slug.padEnd(22)} ${guestLabel(g).padEnd(26)} ${g.dates}${notes}`;
};

const block = (title: string, items?: readonly string[]): string =>
  items && items.length > 0 ? `\n${title}\n${items.map((i) => `  - ${i}`).join("\n")}` : "";

function show(g: Guest): void {
  console.log(
    `${guestLabel(g)} · ${g.full} (${g.dates}, ${g.land}) · family: ${g.family}` +
      block("Works", g.works) +
      block("Holds", g.holds) +
      block("Moves", g.moves) +
      `\nVoice\n  ${g.voice}` +
      block("Misreadings it does not repeat", g.misread) +
      block("Where it is contested", g.limits),
  );
}

async function answer(cfg: Config, invitations: Invitation[], message: string): Promise<void> {
  const run = createAgentRunner(new Anthropic());
  const justSaid: { name: string; text: string }[] = [];
  let cost = 0;
  for (const invitation of invitations) {
    const { guest } = invitation;
    const turn = buildGuestTurn(cfg, {
      now: new Date(),
      how: invitation.how,
      conversation: { name: "salon", type: "public_channel" },
      requester: { name: "Dry run" },
      alsoInvited: invitations.filter((i) => i !== invitation).map((i) => guestLabel(i.guest)),
      thread: [],
      message,
      justSaid,
    });
    const result = await run({
      config: cfg,
      system: buildGuestSystemPrompt(cfg, guest),
      content: [{ type: "text", text: redactSecrets(turn) }],
      toolbox: NO_TOOLS,
    });
    cost += costUsd(result.usage, cfg.model.pricing);
    const decision = parseDecision(result.text);
    if (decision.silent || !decision.text) {
      console.log(`(${guestLabel(guest)} would stay silent: it judged that nobody had invited it)\n`);
      continue;
    }
    const guarded = enforceOpinionOnly(decision.text).text || cfg.messages.opinionOnly;
    const body = clampReply(toSlackMrkdwn(redactSecrets(guarded)), cfg.salon?.maxReplyChars ?? 700);
    console.log(`${guestSignature(cfg, guest)}\n${body}\n`);
    justSaid.push({ name: guestLabel(guest), text: body });
  }
  console.error(`[${cfg.model.id}, ${invitations.length} guest(s), ~$${cost.toFixed(4)}]`);
}

if (command === "list") {
  const families = rest[0] ? GUEST_FAMILIES.filter((f) => f === rest[0]) : [...GUEST_FAMILIES];
  if (families.length === 0) fail(`Unknown family "${rest[0]}". Families: ${GUEST_FAMILIES.join(", ")}`);
  for (const family of families) {
    const guests = guestsOf(family);
    console.log(`\n${family} (${guests.length})`);
    for (const g of guests) console.log(line(g));
  }
  console.log(`\n${GUESTS.length} guests in all. Open le salon in the config: salon: { enabled: true }`);
} else if (command === "show") {
  show(need(rest.join(" ")));
} else if (command === "prompt") {
  console.log(buildGuestSystemPrompt(config(), need(rest.join(" "))));
} else if (command === "mbti") {
  const wanted = rest[0]?.toUpperCase();
  const types = wanted ? MBTI_TYPES.filter((t) => t === wanted) : [...MBTI_TYPES];
  if (types.length === 0) fail(`Unknown type "${rest[0]}".`);
  console.log("A convention of reading, not a fact: nobody tested these people.\n");
  for (const type of types as MbtiType[]) {
    console.log(`${type}  ${trio(type).map(guestLabel).join(" · ")}   (${MBTI_TRIOS[type].join(", ")})`);
  }
} else if (command === "pays") {
  if (rest[0]) {
    const g = penseurDe(rest.join(" "));
    if (g) show(g);
    else fail(`No thinker for "${rest.join(" ")}" yet. Countries: ${Object.keys(PENSEUR_PAR_PAYS).join(", ")}`);
  } else {
    for (const land of Object.keys(PENSEUR_PAR_PAYS).sort((a, b) => a.localeCompare(b, "fr"))) {
      const g = penseurDe(land);
      console.log(`  ${land.padEnd(16)} ${g ? `${g.full} (${g.dates})` : "?"}`);
    }
    console.log(`\n${Object.keys(PENSEUR_PAR_PAYS).length} countries. One name per country is a choice: change it, or add yours, in src/invites/pays.ts.`);
  }
} else if (command === "ask") {
  const guests = (rest[0] ?? "")
    .split(",")
    .filter(Boolean)
    .map((q) => need(q));
  const message = rest.slice(1).join(" ");
  if (guests.length === 0 || !message) fail('Usage: npm run salon -- ask nietzsche "your question"');
  await answer(
    config(),
    guests.map((guest) => ({ guest, how: "invited" as const })),
    message,
  );
} else if (command === "say") {
  const message = rest.join(" ");
  const cfg = config();
  const invitations = findInvitations(message, GUESTS, cfg.salon?.maxGuestsPerMessage ?? 2);
  if (invitations.length === 0) {
    console.log("(nobody is invited by this message: it would go to the agent as usual)");
  } else {
    console.error(`[invited: ${invitations.map((i) => `${guestLabel(i.guest)} (${i.how})`).join(", ")}]\n`);
    await answer(cfg, invitations, message);
  }
} else {
  console.log('Usage: npm run salon -- list | show <guest> | prompt <guest> | mbti [TYPE] | pays [Country] | ask <guest[,guest]> "..." | say "..."');
}
