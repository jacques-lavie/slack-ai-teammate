import type { AgentInput, AgentResult, AgentRunner } from "./agent.js";
import { Budget, emptyUsage } from "./budget.js";
import { parseConfig, type Config } from "./config.js";
import { Debate, type DebateOutcome, type Debater, type Ending, type Phase, type SalonLine } from "./debate.js";
import { buildPersonaIdentity, enforceOpinionOnly, personaName } from "./founder.js";
import { DailyCap } from "./humanize.js";
import type { PersonaCard } from "./persona.js";
import { buildIdentity } from "./prompt.js";
import { MemoryStore } from "./store.js";

/**
 * Rehearsals: a debate played without Slack. Used by the dry run (real model, nothing
 * posted) and by the demo (scripted model, so no API key either).
 */

/** A stand-in for the model: it answers with the given texts, in order, and keeps what it was asked. */
export function scriptedRunner(replies: readonly string[]): AgentRunner & { asked: AgentInput[]; left: () => number } {
  const asked: AgentInput[] = [];
  const run = async (input: AgentInput): Promise<AgentResult> => {
    const text = replies[asked.length];
    asked.push(input);
    if (text === undefined) throw new Error("The script has no reply left.");
    return { text, usage: emptyUsage(), stopReason: "end_turn", iterations: 1 };
  };
  return Object.assign(run, { asked, left: () => Math.max(0, replies.length - asked.length) });
}

/** The two debaters of a config with a persona, without any Slack client: enough for a rehearsal. */
export function rehearsalDebaters(config: Config, card: PersonaCard): Debater[] {
  return [
    { name: config.agent.name, botUserId: "agent", identity: buildIdentity(config) },
    {
      name: personaName(config, card),
      botUserId: "persona",
      identity: buildPersonaIdentity(config, card),
      guard: (text) => enforceOpinionOnly(text).text,
    },
  ];
}

/** A debate with everything in memory: nothing is read from disk, nothing is written. */
export function rehearsalDebate(config: Config, card: PersonaCard, runAgent: AgentRunner): { debate: Debate; debaters: Debater[] } {
  const debaters = rehearsalDebaters(config, card);
  const debate = new Debate({
    config,
    debaters,
    runAgent,
    budget: new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt),
    salons: new MemoryStore<Record<string, Record<string, number>>>(() => ({})),
    daily: new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({}))),
    log: () => undefined,
  });
  return { debate, debaters };
}

const MOVEMENT: Record<Phase, string> = {
  these: "la thèse",
  antithese: "l'antithèse",
  synthese: "la synthèse",
};

const ENDING: Record<Ending, string> = {
  treve: "la trêve (the truce): an agent had nothing to add, the debate stops there",
  droit_de_reponse: "le droit de réponse (the right of reply) is used up: the thread goes back to the people",
  budget: "the daily budget is reached",
  error: "an error stopped the debate",
};

/** A rehearsal as plain text: the thread, then each reply with what the code did to it. */
export function renderRehearsal(lines: readonly SalonLine[], outcome: DebateOutcome): string {
  const out: string[] = lines.map((line) => `${line.author}: ${line.text}`);
  if (outcome.action === "ignored") return [...out, "", `(no debate: ${outcome.reason})`].join("\n");
  for (const r of outcome.repliques) {
    const notes = [
      MOVEMENT[r.phase],
      `reply ${r.turn} of ${r.of}`,
      ...(r.reason ? [`reason: ${r.reason}`] : []),
      ...(r.confidence === undefined ? [] : [`confidence ${r.confidence}`]),
      `${r.text.length} characters`,
      ...(r.cut ? ["cut at the end of a sentence"] : []),
    ];
    out.push("", `${r.speaker}: ${r.text}`, `    [${notes.join(" · ")}]`);
  }
  out.push("", `-- ${ENDING[outcome.ending]}${outcome.detail ? ` (${outcome.detail})` : ""} --`);
  return out.join("\n");
}

// ---------------------------------------------------------------- the demo

export interface DemoScript {
  /** One line on where the scene takes place. */
  scene: string;
  /** Overrides for the demo config (language, messages). */
  config: Record<string, unknown>;
  /** The thread before the debate. `speaker` is "agent" or "persona" for a line by one of the two. */
  thread: SalonLine[];
  /** What the scripted model answers, in order, markers included: the raw material the code then shapes. */
  replies: string[];
}

/**
 * The demo: an invented thread at an invented company. The replies are written as a model
 * would write them, on purpose a little too polite and a little too long, so that the
 * run shows what the code does to them. The last reply of the script is never asked for.
 */
export const DEMO_DEBATE: DemoScript = {
  scene: "Acme, an online shop. Channel #ops.",
  config: {},
  thread: [
    {
      author: "Léa",
      text:
        "Idea: we promise free next-day delivery on every order. The two shops we get compared to already do. @LucIA, what do you think?",
    },
    {
      speaker: "agent",
      author: "LucIA",
      text:
        "Worth doing. Over the last 90 days, 38 % of abandoned baskets were left at the delivery step, and the carrier's next-day option adds 1.90 per parcel. I would switch it on for every order and watch conversion for a month.",
    },
    { author: "Léa", text: "Débattez-en." },
  ],
  replies: [
    "[[confidence:88]] [[reason:objection]] Good point on the baskets. Promising it on every order means the packing bench runs until the last pick-up every evening, for parcels nobody was waiting for. Offer it above a basket threshold, with an early-afternoon cut-off: customers in a hurry get their speed, and the bench keeps its evenings. A promise that depends on someone staying late is a rota, not a promise. @LucIA",
    "[[confidence:90]] [[reason:concession]] Conceded: I priced the carrier, not the bench. With a threshold and a cut-off, the fast option stays where it converts, and the 1.90 is only paid on baskets that can carry it. I withdraw \"every order\". The month of observation still stands, on the narrower offer. I can also see the argument that a narrower promise is easier to state on the product page and easier to keep in a busy week. [[mot_de_la_fin: the basket threshold and the cut-off hour. It changes the afternoon rota of the packing bench, not its evenings.]]",
    "[[confidence:82]] [[reason:fact]] One thing the thread does not say yet: who runs the bench. The cut-off only holds if that person sets it, since they know when the last pick-up really leaves. [[mot_de_la_fin: who sets the cut-off hour, before anyone sets the threshold. The bench should hear it from the person who decides, not from the product page.]]",
    "[[confidence:95]] [[reason:objection]] A third reply the code never asks for.",
  ],
};

/** The same scene in French, with the French labels a French team would configure. */
export const DEMO_DEBATE_FR: DemoScript = {
  scene: "Acme, une boutique en ligne. Canal #ops.",
  config: {
    language: "French",
    messages: {
      motDeLaFin: "À trancher :",
      motDeLaFinFallback: "laquelle des positions ci-dessus suivre, et ce que cela change pour celles et ceux qui l'exécuteront.",
    },
  },
  thread: [
    {
      author: "Léa",
      text:
        "Une idée : on promet la livraison gratuite le lendemain sur toutes les commandes. Les deux boutiques auxquelles on nous compare le font déjà. @LucIA, tu en penses quoi ?",
    },
    {
      speaker: "agent",
      author: "LucIA",
      text:
        "Ça vaut le coup. Sur les 90 derniers jours, 38 % des paniers abandonnés l'ont été à l'étape de la livraison, et l'option J+1 du transporteur ajoute 1,90 par colis. Je l'activerais sur toutes les commandes, avec un mois d'observation de la conversion.",
    },
    { author: "Léa", text: "Débattez-en." },
  ],
  replies: [
    "[[confidence:88]] [[reason:objection]] Bien vu pour les paniers. Le promettre sur toutes les commandes, c'est faire tourner l'atelier d'emballage jusqu'au dernier enlèvement tous les soirs, pour des colis que personne n'attendait. Proposez-le au-dessus d'un seuil de panier, avec une heure limite en début d'après-midi : les clients pressés ont leur vitesse, et l'atelier garde ses soirées. Une promesse qui tient parce que quelqu'un reste tard, c'est un planning, pas une promesse. @LucIA",
    "[[confidence:90]] [[reason:concession]] Accordé : j'ai chiffré le transporteur, pas l'atelier. Avec un seuil et une heure limite, l'option rapide reste là où elle convertit, et les 1,90 ne sont payés que sur les paniers qui les supportent. Je retire « toutes les commandes ». Le mois d'observation tient toujours, sur l'offre resserrée. Je vois aussi qu'une promesse plus étroite se dit plus simplement sur la fiche produit et se tient mieux une semaine chargée. [[mot_de_la_fin: le seuil de panier et l'heure limite. Cela change le planning d'après-midi de l'atelier, pas ses soirées.]]",
    "[[confidence:82]] [[reason:fact]] Une chose que le fil ne dit pas encore : qui tient l'atelier. L'heure limite ne vaut que si cette personne la fixe, puisqu'elle sait quand part vraiment le dernier enlèvement. [[mot_de_la_fin: qui fixe l'heure limite, avant de fixer le seuil. L'atelier doit l'apprendre de la personne qui décide, pas de la fiche produit.]]",
    "[[confidence:95]] [[reason:objection]] Une troisième réplique que le code ne demande jamais.",
  ],
};

/** The config of the demo: two agents at Acme, the house voice, debates on. */
export function demoConfig(overrides: Record<string, unknown> = {}): Config {
  return parseConfig({
    agent: {
      name: "LucIA",
      pronouns: "she",
      role: "I answer questions about orders, stock and delivery, with the figures.",
      whenToAsk: "Ask me before changing anything that touches an order.",
      character: "precise, quick, a little dry",
      voice: "You speak plainly and lead with the figure.",
      voicePack: "french-touch",
    },
    company: { name: "Acme" },
    persona: { founder: "Florian", voicePack: "french-touch" },
    debate: { enabled: true },
    ...overrides,
  });
}

export interface DemoRun {
  text: string;
  outcome: DebateOutcome;
  /** Scripted replies the code never asked for. */
  unused: number;
}

/** Play the demo: the real debate code, a scripted model, no Slack, no network. */
export async function playDemo(card: PersonaCard, script: DemoScript = DEMO_DEBATE): Promise<DemoRun> {
  const config = demoConfig(script.config);
  const runner = scriptedRunner(script.replies);
  const { debate } = rehearsalDebate(config, card, runner);
  const outcome = await debate.rehearse(script.thread, { openedBy: "person" });
  const footer =
    runner.left() > 0
      ? `\n(${runner.left()} more ${runner.left() > 1 ? "replies were" : "reply was"} ready in the script: the code never asked for ${runner.left() > 1 ? "them" : "it"}.)`
      : "";
  return { text: `${script.scene}\n\n${renderRehearsal(script.thread, outcome)}${footer}`, outcome, unused: runner.left() };
}
