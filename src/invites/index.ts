import { MBTI_TYPES, type MbtiType } from "../mbti.js";
import { fold } from "../text.js";
import { AUTEURS } from "./auteurs.js";
import { MANIERES } from "./manieres.js";
import { RAMEAU, ROUSSEAU, TOLSTOI } from "./classiques.js";
import { DIEUX } from "./dieux.js";
import { DEBATS_PAR_DISCIPLINE, SAVANTS, type DebatDeDiscipline } from "./disciplines.js";
import { ECOLES } from "./ecoles.js";
import { FICTION } from "./fiction.js";
import { FIGURES, MBTI_TRIOS } from "./mbti.js";
import { NATIONS } from "./nations.js";
import { PENSEUR_PAR_PAYS, PENSEURS } from "./pays.js";
import { REGARDS } from "./regards.js";
import { TABLEAUX } from "./tableaux.js";
import { TYPES16 } from "./types16.js";
import type { Guest, GuestFamily } from "./types.js";

export { ecouter, GUEST_FAMILIES, type Guest, type GuestFamily } from "./types.js";
export { DEBATS_PAR_DISCIPLINE, MANIERES, MBTI_TRIOS, PENSEUR_PAR_PAYS, TABLEAUX, type DebatDeDiscipline };

/** The guest who answers when a message invites the salon without naming anyone. */
export const DEFAULT_GUEST = "nietzsche";

/** Every guest of le salon, family by family. */
export const GUESTS: readonly Guest[] = [
  ...AUTEURS,
  ROUSSEAU,
  TOLSTOI,
  RAMEAU,
  ...ECOLES,
  ...FICTION,
  ...FIGURES,
  ...PENSEURS,
  ...SAVANTS,
  ...DIEUX,
  ...TYPES16,
  ...NATIONS,
  ...REGARDS,
]
  .map((guest) => (guest.speech || !MANIERES[guest.slug] ? guest : { ...guest, speech: MANIERES[guest.slug] }))
  .map((guest) => (guest.seen || !TABLEAUX[guest.slug] ? guest : { ...guest, seen: TABLEAUX[guest.slug] }));

const key = (text: string): string =>
  fold(text)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A guest by slug, by name or by full name: "nietzsche", "Sun Tzu", "Jean de La Fontaine". */
export function findGuest(query: string, guests: readonly Guest[] = GUESTS): Guest | undefined {
  const q = key(query);
  if (!q) return undefined;
  return (
    guests.find((g) => key(g.slug) === q) ??
    guests.find((g) => [g.name, g.full, ...(g.aliases ?? [])].some((n) => key(n) === q)) ??
    guests.find((g) => key(g.full).includes(q))
  );
}

export const guestsOf = (family: GuestFamily, guests: readonly Guest[] = GUESTS): Guest[] => guests.filter((g) => g.family === family);

/** The three figures read as one of the sixteen types. */
export function trio(type: MbtiType, guests: readonly Guest[] = GUESTS): Guest[] {
  return MBTI_TRIOS[type].map((slug) => guests.find((g) => g.slug === slug)).filter((g): g is Guest => g !== undefined);
}

/** The thinker chosen for a country ("Japon", "japon", "Viêt Nam"). */
export function penseurDe(country: string, guests: readonly Guest[] = GUESTS): Guest | undefined {
  const q = key(country);
  const entry = Object.entries(PENSEUR_PAR_PAYS).find(([land]) => key(land) === q);
  return entry ? guests.find((g) => g.slug === entry[1]) : undefined;
}

export { MBTI_TYPES };

/** The two guests paired for a discipline ("mathematiques", "Droit", "Computer science..."), and the question put to them. */
export function debatDe(discipline: string, guests: readonly Guest[] = GUESTS): { debat: DebatDeDiscipline; pair: [Guest, Guest] } | undefined {
  const q = key(discipline);
  const entry = Object.entries(DEBATS_PAR_DISCIPLINE).find(([slug, d]) => [slug, d.discipline.fr, d.discipline.en].some((n) => key(n) === q));
  if (!entry) return undefined;
  const pair = entry[1].guests.map((slug) => guests.find((g) => g.slug === slug));
  return pair[0] && pair[1] ? { debat: entry[1], pair: [pair[0], pair[1]] } : undefined;
}
