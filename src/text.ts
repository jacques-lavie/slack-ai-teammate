/** Lower case, without accents: "Débattez-en" and "debattez-en" compare equal. */
export const fold = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/** The words of a text, punctuation dropped. Apostrophes and hyphens stay inside a word. */
export const wordsOf = (text: string): string[] => text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];

export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Split a text into sentences, keeping their end punctuation. Line breaks also split. */
export function sentencesOf(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?…]["'”’»)\]*_~]*)\s+/u))
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
