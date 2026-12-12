/**
 * Le Productiviste's arithmetic: what a habit gives back, in hours and in months of life.
 *
 * A habit that makes a task `speedup` times faster frees a share (1 - 1 / speedup) of the time
 * spent on that task. Over the years it adds up; the hours spent learning are subtracted.
 * Nothing here measures a person: the figures are the ones each of us enters for ourselves.
 */

/** Working days in a year, for someone with five weeks of leave and the public holidays. */
export const WORKING_DAYS = 218;
/** Hours awake in a month: sixteen a day, 30.44 days. This is what "a month of life" means here. */
export const WAKING_HOURS_PER_MONTH = 16 * 30.44;
/** Hours in a month of full-time work at 35 hours a week. */
export const WORKING_HOURS_PER_MONTH = (35 * 52) / 12;

export interface Technique {
  /** What you type: `npm run productiviste -- frappe`. */
  slug: string;
  title: { fr: string; en: string };
  /** What one does differently. */
  what: string;
  /** The assumptions of the default example. Yours will differ: enter them. */
  example: { hoursPerDay: number; speedup: number; learnHours: number; because: string };
  /** What is actually known, with its source, and where it is thin. */
  evidence: string;
}

export const TECHNIQUES: readonly Technique[] = [
  {
    slug: "frappe",
    title: { fr: "Taper à dix doigts", en: "Touch typing" },
    what: "Type with all fingers without looking at the keys, and correct less.",
    example: { hoursPerDay: 1.5, speedup: 65 / 40, learnHours: 30, because: "an hour and a half of actual typing a day, from 40 to 65 words a minute" },
    evidence:
      "People average about 52 words a minute; the fast ones make fewer errors and use more fingers (Dhakal et al., 2018, 168,000 volunteers). " +
      "The thirty hours of practice are a rule of thumb, not a measured figure.",
  },
  {
    slug: "dictee",
    title: { fr: "Dicter", en: "Dictation" },
    what: "Speak the first draft, then correct it by hand.",
    example: { hoursPerDay: 0.75, speedup: 1.5, learnHours: 5, because: "three quarters of an hour of first drafts a day, half as fast again once corrections are counted" },
    evidence:
      "On a phone, speech was about three times faster than typing, with fewer errors, in a controlled study (Ruan et al., 2016). " +
      "On a computer, against a good typist and with correction time, the gain is smaller: the example assumes one and a half.",
  },
  {
    slug: "abreviations",
    title: { fr: "Abréviations de texte", en: "Text snippets" },
    what: "Give a short code to every sentence, address or reply that is typed again and again.",
    example: { hoursPerDay: 0.5, speedup: 2, learnHours: 3, because: "half an hour a day of text that repeats, typed twice as fast" },
    evidence: "No independent study worth citing: the gain depends entirely on how much of one's writing repeats. Count it for a week before believing it.",
  },
  {
    slug: "raccourcis",
    title: { fr: "Raccourcis clavier", en: "Keyboard shortcuts" },
    what: "Learn the ten shortcuts of the tools used all day, and a launcher to open anything by name.",
    example: { hoursPerDay: 1, speedup: 1.15, learnHours: 5, because: "an hour a day of moving between windows, files and menus, fifteen per cent faster" },
    evidence: "Thin: the large figures quoted online come from vendors. The example is deliberately modest.",
  },
  {
    slug: "lecture",
    title: { fr: "Lire avec une question", en: "Reading with a purpose" },
    what: "Decide what not to read, preview the structure, and read the rest with a question in mind.",
    example: { hoursPerDay: 1.5, speedup: 1.3, learnHours: 5, because: "an hour and a half of reading a day, thirty per cent saved by skipping and previewing" },
    evidence:
      "Adults read non-fiction at about 238 words a minute (Brysbaert, 2019). Speed-reading methods trade comprehension for speed (Rayner et " +
      "al., 2016): there is no trick that doubles both. The honest gain is in choosing what to read.",
  },
  {
    slug: "ecoute",
    title: { fr: "Écouter en accéléré", en: "Faster listening" },
    what: "Play recordings, courses and long voice messages at one and a half times their speed.",
    example: { hoursPerDay: 0.5, speedup: 1.5, learnHours: 0, because: "half an hour of recordings a day, at 1.5 times their speed" },
    evidence: "Students understood recorded lectures as well at up to twice the speed (Murphy et al., 2022). Dense or unfamiliar material deserves normal speed.",
  },
  {
    slug: "double-ecran",
    title: { fr: "Un deuxième écran", en: "A second screen" },
    what: "Keep the source on one screen and the work on the other.",
    example: { hoursPerDay: 3, speedup: 1.1, learnHours: 1, because: "three hours a day of work that needs two windows at once, ten per cent faster" },
    evidence:
      "About nine per cent faster on multi-window tasks with a larger display surface (Czerwinski et al., 2003). Several of the studies that " +
      "report more were paid for by screen makers. No gain on single-window work.",
  },
  {
    slug: "interruptions",
    title: { fr: "Regrouper les interruptions", en: "Batching interruptions" },
    what: "Read e-mail and messages at set times, with notifications off in between.",
    example: { hoursPerDay: 0.75, speedup: 1.5, learnHours: 2, because: "three quarters of an hour a day lost to picking the thread up again, a third of it recovered" },
    evidence:
      "Reading e-mail three times a day instead of continuously lowered stress in a two-week trial (Kushlev and Dunn, 2015). The time recovered " +
      "is an estimate: it depends on the job, and some jobs are made of interruptions.",
  },
];

export const findTechnique = (slug: string): Technique | undefined => TECHNIQUES.find((t) => t.slug === slug.trim().toLowerCase());

export interface GainInput {
  /** Hours a day spent on the task the habit speeds up. */
  hoursPerDay: number;
  /** How many times faster the task becomes. 1.5 means half as fast again. */
  speedup: number;
  /** Hours spent learning the habit, once. */
  learnHours?: number;
  /** Over how many years. */
  years?: number;
  daysPerYear?: number;
}

export interface Gain {
  hoursPerDay: number;
  hoursPerYear: number;
  /** Over the whole period, once the learning is subtracted. */
  netHours: number;
  /** The same, in months of waking life (sixteen hours a day). */
  monthsOfLife: number;
  /** The same, in months of full-time work. */
  monthsOfWork: number;
  /** Working days before the habit has paid for its learning. */
  breakEvenDays: number;
}

/** What one habit gives back. A speed-up of 1 or less gives nothing, and the learning is then a loss. */
export function gain(input: GainInput): Gain {
  const { hoursPerDay, speedup, learnHours = 0, years = 1, daysPerYear = WORKING_DAYS } = input;
  if (![hoursPerDay, speedup, learnHours, years, daysPerYear].every((n) => Number.isFinite(n) && n >= 0)) {
    throw new Error("Every figure must be a number, zero or more.");
  }
  if (hoursPerDay > 24) throw new Error("A day has twenty-four hours.");
  const perDay = speedup > 1 ? hoursPerDay * (1 - 1 / speedup) : 0;
  const hoursPerYear = perDay * daysPerYear;
  const netHours = hoursPerYear * years - learnHours;
  return {
    hoursPerDay: perDay,
    hoursPerYear,
    netHours,
    monthsOfLife: netHours / WAKING_HOURS_PER_MONTH,
    monthsOfWork: netHours / WORKING_HOURS_PER_MONTH,
    breakEvenDays: perDay > 0 ? Math.ceil(learnHours / perDay) : Infinity,
  };
}

/** From two measured speeds: 40 and 65 words a minute make a speed-up of 1.625. */
export function speedupFrom(before: number, after: number): number {
  if (!(before > 0) || !(after > 0)) throw new Error("Speeds must be positive.");
  return after / before;
}

/** Several habits together. They are added, which is only right when they bear on different tasks. */
export function total(inputs: GainInput[]): Pick<Gain, "hoursPerYear" | "netHours" | "monthsOfLife" | "monthsOfWork"> {
  const gains = inputs.map(gain);
  const sum = (pick: (g: Gain) => number) => gains.reduce((acc, g) => acc + pick(g), 0);
  const netHours = sum((g) => g.netHours);
  return {
    hoursPerYear: sum((g) => g.hoursPerYear),
    netHours,
    monthsOfLife: netHours / WAKING_HOURS_PER_MONTH,
    monthsOfWork: netHours / WORKING_HOURS_PER_MONTH,
  };
}
