import { ARCHETYPES } from "../src/archetypes.js";
import { CONTACT_MAX, CONTACT_MIN_MESSAGE } from "../src/contact.js";
import { DEMO_FANTOME, DEMO_FANTOME_ID, DEMO_LIMITS, DEMO_MAX_QUESTION, DEMO_REPLIES_PER_DEBATE, demoParticipants, type DemoLanguage } from "../src/demo.js";
import { GUESTS } from "../src/invites/index.js";
import { SITE_LANGUAGES } from "../src/languages.js";

/**
 * What the pages take from the code itself, so that they cannot say anything else: how many
 * guests and agents there are, and who can be called in the trial room. `build.mjs` bundles
 * this file and reads it.
 */
/** The languages the two functions accept: the pages are published in these and no other. */
export const languages = SITE_LANGUAGES;

export const counts = { guests: GUESTS.length, agents: ARCHETYPES.length };

export const contact = { max: CONTACT_MAX, minMessage: CONTACT_MIN_MESSAGE };

export const room = { maxQuestion: DEMO_MAX_QUESTION, perVisitor: DEMO_LIMITS.perVisitorPerDay, replies: DEMO_REPLIES_PER_DEBATE, fantome: { id: DEMO_FANTOME_ID, ...DEMO_FANTOME } };

export function participants(language: DemoLanguage): { id: string; label: string; kind: "guest" | "agent"; family: string }[] {
  return demoParticipants(language).map((p) => {
    const card = p.kind === "agent" ? ARCHETYPES.find((a) => `agent-${a.slug}` === p.id) : undefined;
    return { id: p.id, label: card ? `${card.name} · ${card.title[language === "fr" ? "fr" : "en"]}` : p.label, kind: p.kind, family: p.family };
  });
}
