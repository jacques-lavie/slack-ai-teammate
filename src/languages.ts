/**
 * The languages the site is published in: French and English, written by hand, and eight more,
 * translated by an AI from the English page (`npm run site:translate`). Together they are the
 * ten most spoken languages in the world, first and second language counted.
 *
 * The value is the name given to the model when a visitor of that page asks something in the
 * trial room, so that the answer comes in the language of the page.
 */
export const SITE_LANGUAGES = {
  fr: "French",
  en: "English",
  zh: "Simplified Chinese",
  hi: "Hindi",
  es: "Spanish",
  ar: "Arabic",
  bn: "Bengali",
  pt: "Portuguese",
  ru: "Russian",
  id: "Indonesian",
} as const;

export type SiteLanguage = keyof typeof SITE_LANGUAGES;

export const SITE_LANGUAGE_CODES = Object.keys(SITE_LANGUAGES) as [SiteLanguage, ...SiteLanguage[]];
