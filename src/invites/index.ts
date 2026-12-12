import { MBTI_TYPES, type MbtiType } from "../mbti.js";
import { fold } from "../text.js";
import { AUTEURS } from "./auteurs.js";
import { ECOLES } from "./ecoles.js";
import { FICTION } from "./fiction.js";
import { FIGURES, MBTI_TRIOS } from "./mbti.js";
import { PENSEUR_PAR_PAYS, PENSEURS } from "./pays.js";
import type { Guest, GuestFamily } from "./types.js";

export { GUEST_FAMILIES, type Guest, type GuestFamily } from "./types.js";
export { MBTI_TRIOS, PENSEUR_PAR_PAYS };

/** Every guest of le salon, family by family. */
export const GUESTS: readonly Guest[] = [...AUTEURS, ...ECOLES, ...FICTION, ...FIGURES, ...PENSEURS];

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
