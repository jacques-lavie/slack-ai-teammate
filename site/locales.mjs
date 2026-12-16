/**
 * The languages of the site. French and English are written by hand (content.mjs); the eight
 * others are translated from the English page by an AI, one dictionary per language in
 * `locales/<code>.json` (source sentence → translation), filled by `npm run site:translate`.
 * A sentence the dictionary does not have yet is shown in English.
 *
 * Together: the ten most spoken languages in the world, first and second language counted.
 * A test checks this list against the one the functions accept (`src/languages.ts`).
 */
export const LOCALES = [
  { code: "fr", path: "/", name: "Français", og: "fr_FR" },
  { code: "en", path: "/en", name: "English", og: "en_US" },
  { code: "zh", path: "/zh", name: "中文", og: "zh_CN", english: "Simplified Chinese (Mandarin, as written in mainland China)" },
  { code: "hi", path: "/hi", name: "हिन्दी", og: "hi_IN", english: "Hindi" },
  { code: "es", path: "/es", name: "Español", og: "es_ES", english: "Spanish (neutral, understood in Spain and in Latin America)" },
  { code: "ar", path: "/ar", name: "العربية", og: "ar_AR", english: "Modern Standard Arabic", dir: "rtl" },
  { code: "bn", path: "/bn", name: "বাংলা", og: "bn_BD", english: "Bengali" },
  { code: "pt", path: "/pt", name: "Português", og: "pt_BR", english: "Portuguese (Brazilian usage, readable in Portugal)" },
  { code: "ru", path: "/ru", name: "Русский", og: "ru_RU", english: "Russian" },
  { code: "id", path: "/id", name: "Bahasa Indonesia", og: "id_ID", english: "Indonesian" },
];

export const locale = (code) => LOCALES.find((l) => l.code === code);

/** The pages translated by an AI: every language that has no hand-written text. */
export const TRANSLATED = LOCALES.filter((l) => l.english);

/** Said at the foot of a translated page, and translated with it. */
export const MACHINE_NOTE = "This page was translated automatically by an AI (Claude). The README and the debates it links to are in English and in French; where the translation and the English page differ, the English page is right.";
export const MACHINE_LINK = "Read the English page";
/** The label of the language menu, for screen readers. */
export const LANGUAGE_LABEL = "Language";

const PLACEHOLDER = /\{[a-z]+\}/g;
const TAG = /<[^>]+>/g;
const sorted = (list) => [...list].sort().join("\n");
/** An address ends where its own characters end: the full stop of the sentence, in any script, is not part of it. */
const addresses = (text) => (text.match(/https?:\/\/[\w\-./:%#?=&~+@]+/g) ?? []).map((a) => a.replace(/[.,;:!?]+$/, ""));

/**
 * What a translation must keep exactly as it is: the tags, the `{placeholders}`, the addresses,
 * the code between backticks, and the " · " that separates a name from a title. Returns what
 * is wrong, or nothing.
 */
export function unfaithful(source, translation) {
  if (typeof translation !== "string" || !translation.trim()) return "empty";
  const same = (re, what) => (sorted(source.match(re) ?? []) === sorted(translation.match(re) ?? []) ? "" : what);
  return (
    same(TAG, "tags") ||
    same(PLACEHOLDER, "placeholders") ||
    (sorted(addresses(source)) === sorted(addresses(translation)) ? "" : "addresses") ||
    same(/`[^`]+`/g, "code") ||
    same(/\]\([^)]+\)/g, "links") ||
    ((source.match(/ · /g) ?? []).length === (translation.match(/ · /g) ?? []).length ? "" : "separators") ||
    (/[<>]/.test(translation.replace(TAG, "")) ? "stray angle bracket" : "")
  );
}
