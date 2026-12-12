import { fold } from "./text.js";

/**
 * Les prénoms (first names): what an agent is called when nobody chose a name for it.
 *
 * The house default is a French first name that carries the letters "IA" (French for
 * "AI"), written in capitals: LucIA, FlorIAn. The name says what the agent is without
 * a robot emoji, and it still sounds like a colleague.
 *
 * Only first names that are common in France and in which "IA" reads naturally are
 * listed. To use another language, give your own list in the config (`prenoms`).
 */
export const PRENOMS_FRANCAIS = [
  "LucIA",
  "CélIA",
  "JulIA",
  "AmélIA",
  "LaetitIA",
  "SylvIA",
  "PatricIA",
  "CécilIA",
  "LydIA",
  "SonIA",
  "SophIA",
  "MarIA",
  "ClélIA",
  "EmilIA",
  "LivIA",
  "FélicIA",
  "ArIAne",
  "MarIAnne",
  "DIAne",
  "ElIAne",
  "VivIAne",
  "OrIAne",
  "ChristIAne",
  "JosIAne",
  "FlorIAn",
  "ChristIAn",
  "DorIAn",
  "VIAnney",
  "ElIAs",
] as const;

/** The two letters every default first name carries, in capitals. */
export const IA = "IA";

/** A first name: one word, letters only. */
export const FIRST_NAME = /^\p{Lu}[\p{L}'’-]{1,23}$/u;

/**
 * Does a first name say what its bearer is? An agent is told from a person by its name, in
 * every message it signs: a first name with "IA" in capitals and no other inner capital
 * (LucIA, FlorIAn), or a name of the team's own `prenoms` list, spelled as it is there.
 */
export function isHousePrenom(name: string, prenoms: readonly string[] = PRENOMS_FRANCAIS): boolean {
  if (!FIRST_NAME.test(name)) return false;
  if (prenoms.includes(name)) return true;
  const french = prenoms.every((p) => p.includes(IA));
  // "IA" in capitals, and no other capital inside the name.
  return french && name.includes(IA) && !/\p{Lu}/u.test(name.slice(1).replace(IA, ""));
}

/**
 * Write a first name the house way: "Florian" becomes "FlorIAn", "Lucia" becomes "LucIA".
 * Returns undefined when the name has no "ia" to raise.
 */
export function withIA(firstName: string): string | undefined {
  const name = firstName.trim().normalize("NFC");
  const at = fold(name).indexOf("ia");
  // Folding keeps one character per letter on composed input, so the index is the same in both.
  if (at === -1 || fold(name).length !== name.length) return undefined;
  const raised = name.slice(0, at) + IA + name.slice(at + 2);
  return raised.charAt(0).toUpperCase() + raised.slice(1);
}

export interface PrenomRequest {
  /** The founder's first name, when the agent is built from the founder's way of working. */
  founder?: string;
  /** Names already used by other agents. */
  taken?: readonly string[];
  /** The list to pick from. Default: French first names with "IA". */
  prenoms?: readonly string[];
}

/**
 * Propose a first name for an agent. An agent distilled from a founder takes the founder's
 * own first name written the house way when it has an "ia" in it (Florian, FlorIAn);
 * otherwise the first name of the list that nobody uses yet.
 */
export function proposePrenom(request: PrenomRequest = {}): string {
  const prenoms = request.prenoms && request.prenoms.length > 0 ? request.prenoms : PRENOMS_FRANCAIS;
  const taken = new Set((request.taken ?? []).map(fold));
  const founder = request.founder?.trim().split(/\s+/)[0];
  const own = founder ? withIA(founder) : undefined;
  if (own && own !== founder && !taken.has(fold(own))) return own;
  return prenoms.find((p) => !taken.has(fold(p))) ?? prenoms[0]!;
}

/** The sentence that asks a model for a first name in the house format. */
export function prenomInstruction(prenoms: readonly string[] = PRENOMS_FRANCAIS): string {
  const french = prenoms === PRENOMS_FRANCAIS || prenoms.every((p) => p.includes(IA));
  const sample = prenoms.slice(0, 12).join(", ");
  return french
    ? `A French first name, common in France, that contains the letters "IA" written in capitals and ` +
        `no other inner capital (for example: ${sample}). Take it from that list when one fits.`
    : `A first name taken from this list: ${sample}.`;
}
