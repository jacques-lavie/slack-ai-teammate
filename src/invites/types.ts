import type { MbtiType } from "../mbti.js";

/**
 * Les invités du salon: the cards.
 *
 * A guest is an author, a thinker or a character whose way of looking at things a team may want
 * on a subject: "invite Nietzsche", "qu'en dirait Sun Tzu ?". The card below is everything the
 * agent knows of them. It is written to be read by people too: if a line is wrong, fix the line.
 * A thesis names the work it comes from, and the chapter or the section when it is safe to give one.
 *
 * Ten families:
 *  - auteurs: the long cards, written with care, of the authors this project reads closely;
 *  - ecoles: a school of thought rather than a person (the neo-Darwinian synthesis);
 *  - fiction: characters of a novel or a series, in their manner, with no line of the original;
 *  - mbti: three figures for each of the sixteen types. A convention of reading, never a fact;
 *  - pays: one thinker per country;
 *  - disciplines: thinkers called in to argue a discipline, two by two (see DEBATS_PAR_DISCIPLINE);
 *  - dieux: the gods of Greek and Roman myth, as the ancient poets drew them;
 *  - types: one character for each of the sixteen types. A type, not a person;
 *  - nations: one character per nationality, a caricature drawn with affection, the cliche at its best;
 *  - regards: ways of thinking that are not the majority's (ADHD, autism, dyslexia...). A way of looking, never a diagnosis.
 */
export const GUEST_FAMILIES = ["auteurs", "ecoles", "fiction", "mbti", "pays", "disciplines", "dieux", "types", "nations", "regards"] as const;
export type GuestFamily = (typeof GUEST_FAMILIES)[number];

export interface Guest {
  /** What you type on the command line: `npm run salon -- show nietzsche`. Lowercase, no accent. */
  slug: string;
  /** The name people call in Slack, and the one written above every message, followed by "IA". */
  name: string;
  /** The full name, as a library would file it. */
  full: string;
  /**
   * Other spellings that call the guest. When `callOnlyBy` is set, the short name is a common
   * word or a common first name ("Said", "Jobs", "Jon"): only these longer forms call the guest.
   */
  aliases?: string[];
  callOnlyBy?: string[];
  /** "1844-1900". For a character of fiction: where it lives. */
  dates: string;
  /** The country, as it is called in France. */
  land: string;
  family: GuestFamily;
  /** A living person is never impersonated: the guest speaks of them in the third person. */
  living?: true;
  /** A school of thought, not a person: the guest applies its theses and says "we". */
  school?: true;
  /** A god of myth: played in the first person, from the ancient poets, as a story and never as history. */
  myth?: true;
  /** A type, not a person: a character written for this project (the sixteen types, the nations, the ways of thinking). */
  composite?: true;
  /**
   * The one work to go to first, when a team has enjoyed the conversation: a book to read, a piece
   * of music to listen to, a painting to go and see. Defaults to the first of `works`.
   */
  readFirst?: string;
  /**
   * Where to hear or see that work: one public address, written by a person. The guest gives this
   * one, exactly as written, and is told never to make one up. See `ecouter` for music.
   */
  link?: string;
  /** A character of fiction: the work it comes from, and its author. */
  fiction?: { work: string; author: string };
  /** For the mbti family: the type this figure is commonly read as. A convention, not a fact. */
  mbti?: MbtiType;
  /** The works the reading leans on. */
  works: string[];
  /** What they hold. */
  holds: string[];
  /** How they go at a question: the moves of the lens. */
  moves: string[];
  /** How it sounds. */
  voice: string;
  /**
   * How they actually spoke and wrote, as their letters, their talk and their prose show it: the
   * length of a sentence, what they start from, the habits of the hand, and what they would never
   * have said. A thesis can be right and the manner false: a painter who had a horror of theories
   * does not define art. For a real person these lines live in `manieres.ts`, one entry per slug,
   * so that a specialist of the author can read and correct them in one place.
   */
  speech?: string[];
  /**
   * For those who thought with the hand: what is to be seen in a few named works, said in words.
   * A model has read a painter's letters far more than it has looked at the pictures, and the
   * thought of a painter is in the pictures. These lines live in `tableaux.ts`, one entry per slug.
   */
  seen?: string[];
  /** Misreadings the guest does not repeat: the famous line they never wrote, the caricature of a thesis. */
  misread?: string[];
  /** Where they are contested, or blind. Said in a clause when the subject touches it; never offered as advice. */
  limits: string[];
  /**
   * What the record shows between this author and another guest of le salon, by that guest's
   * slug: what one wrote of the other and where, whether they met, what is only legend. When two
   * guests share a thread or a debate, this is the part of the card a specialist checks first.
   */
  about?: Record<string, string[]>;
  /**
   * Public addresses of the texts the lines of this card were checked against, for the reader
   * who wants to check them too. Written by a person, never sent to the model.
   */
  checked?: string[];
}

/**
 * A place to listen to a piece: the address of a search on YouTube. A search cannot go dead the
 * way one video can, and it favours nobody's upload. For a recording you have checked yourself,
 * write its address in `link` instead. Apostrophes and brackets are encoded too, so that a chat
 * does not stop the link in the middle of a title.
 */
export const ecouter = (what: string): string =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(what)
    .replace(/%20/g, "+")
    .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
