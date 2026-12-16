import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ARCHETYPES } from "../src/archetypes.js";
import { CONTACT_MAX, CONTACT_MIN_MESSAGE } from "../src/contact.js";
import { DEMO_FANTOME_ID } from "../src/demo.js";
import { GUESTS } from "../src/invites/index.js";
import { SITE_LANGUAGE_CODES } from "../src/languages.js";

/**
 * The site is built from the repository (site/build.mjs). These tests hold it to that: what a
 * page counts is what the code counts, and every link to the repository leads somewhere.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string): string => readFileSync(path.join(root, file), "utf8");

interface Site {
  gather(): Promise<Record<"fr" | "en", { readme: { guests: number; agents: { slug: string; name: string }[]; families: unknown[]; uses: unknown[] }; debates: { fr: { file: string }; en: { file: string } }[] }>>;
  render(lang: string, input: unknown): string;
  frTypo(html: string): string;
}
const site = (await import("../site/build.mjs" as string)) as Site;
const content = (await import("../site/content.mjs" as string)) as { REPO: string; SITE: string; RAMEAU_LINK: string; CHAOS: string; T: Record<"fr" | "en", { demo: { chips: { who: string; other?: string }[] }; company: { cards: { title: string; list: [string, string][] }[] } }> };
const all = await site.gather();
const pages = { fr: site.render("fr", all.fr), en: site.render("en", all.en) };

/** The anchor GitHub gives a heading. */
const anchor = (heading: string): string =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/g, "-");

test("the site counts what the code counts: guests, ready-made agents, disciplines", () => {
  for (const lang of ["fr", "en"] as const) {
    const { readme, debates } = all[lang];
    assert.equal(readme.guests, GUESTS.length);
    assert.deepEqual(readme.agents.map((a) => a.slug), ARCHETYPES.map((a) => a.slug));
    assert.deepEqual(readme.agents.map((a) => a.name), ARCHETYPES.map((a) => a.name));
    assert.equal(debates.length, 27);
    assert.equal(readme.uses.length, 4);
    assert.ok(readme.families.length >= 10);
    assert.match(pages[lang], new RegExp(`<b>${GUESTS.length}</b>`));
    assert.match(pages[lang], new RegExp(`<b>${ARCHETYPES.length}</b>`));
  }
  const files = readdirSync(path.join(root, "examples/debats")).filter((f) => /\.(fr|en)\.md$/.test(f));
  assert.equal(files.length, 54);
  for (const debate of all.fr.debates) {
    assert.ok(files.includes(debate.fr.file), debate.fr.file);
    assert.ok(files.includes(debate.en.file), debate.en.file);
  }
});

test("every link to the repository leads to a file that exists, and to a heading that exists", () => {
  for (const lang of ["fr", "en"] as const) {
    const links = [...pages[lang].matchAll(new RegExp(`href="${content.REPO}/blob/main/([^"#]+)(?:#([^"]+))?"`, "g"))];
    assert.ok(links.length > 40, `${links.length} links on the ${lang} page`);
    for (const [, file, hash] of links) {
      assert.ok(existsSync(path.join(root, file!)), `${file} is linked from the ${lang} page`);
      if (!hash) continue;
      const headings = read(file!)
        .split("\n")
        .filter((line) => /^#{1,4} /.test(line))
        .map((line) => anchor(line.replace(/^#+ /, "")));
      assert.ok(headings.includes(hash), `${file} has no heading #${hash}`);
    }
  }
});

test("the two pages have the same shape, and nothing a strict content policy would refuse", () => {
  const count = (html: string, re: RegExp): number => [...html.matchAll(re)].length;
  for (const re of [/<section /g, /<article /g, /class="card agent/g, /class="card disc/g, /class="msg/g, /class="cmd"/g]) {
    assert.equal(count(pages.fr, re), count(pages.en, re), String(re));
  }
  for (const lang of ["fr", "en"] as const) {
    assert.doesNotMatch(pages[lang], / style="/);
    assert.doesNotMatch(pages[lang], / on[a-z]+="/);
    assert.equal(count(pages[lang], /<script/g), 2, "one script file, one block of data");
    assert.doesNotMatch(pages[lang], /\{(guests|agents|disciplines|debates|n|max)\}(?![^<]*<\/script>)/);
    assert.ok(pages[lang].includes(`<link rel="canonical" href="${content.SITE}${lang === "fr" ? "/" : "/en"}">`));
  }
});

test("what the pages quote from the code is still in the code", () => {
  assert.ok(read("src/invites/classiques.ts").includes(content.RAMEAU_LINK));
  assert.ok(read("src/archetypes.ts").includes(content.CHAOS));
  for (const lang of ["fr", "en"] as const) {
    assert.ok(pages[lang].includes(content.RAMEAU_LINK));
    assert.ok(pages[lang].includes(content.CHAOS.replace(/'/g, "'")));
  }
});

test("the trial room lists everyone the code can call, and its examples call people who exist", () => {
  for (const lang of ["fr", "en"] as const) {
    const json = /<script type="application\/json" id="demo-data">(.+?)<\/script>/s.exec(pages[lang])?.[1];
    assert.ok(json);
    const data = JSON.parse(json) as { participants: { id: string; family: string }[]; order: string[]; words: { families: Record<string, string> } };
    // Everyone the code can call, and the visitor's own Fantôme IA.
    assert.equal(data.participants.length, GUESTS.length + ARCHETYPES.length + 1);
    assert.equal(data.participants[0]!.id, DEMO_FANTOME_ID);
    const ids = new Set(data.participants.map((p) => p.id));
    for (const chip of content.T[lang].demo.chips) {
      assert.ok(ids.has(chip.who), chip.who);
      if (chip.other) assert.ok(ids.has(chip.other), chip.other);
    }
    for (const family of new Set(data.participants.map((p) => p.family))) {
      assert.ok(data.order.includes(family), `no place for the family ${family}`);
      assert.ok(data.words.families[family], `no name for the family ${family}`);
    }
  }
});

test("the top of the page says what a company does with it, before the salon", () => {
  for (const lang of ["fr", "en"] as const) {
    const page = pages[lang];
    const at = (id: string): number => page.indexOf(`<section class="section" id="${id}">`);
    assert.ok(at("entreprise") > 0 && at("entreprise") < at("usages") && at("usages") < at("exemples"), lang);
    const company = page.slice(at("entreprise"), at("usages"));
    assert.equal([...company.matchAll(/class="card reveal"/g)].length, 4);
    for (const name of ["Fantôme IA", "BastIAn", "LilIAn"]) assert.ok(company.includes(name), `${name} on the ${lang} page`);
    assert.equal(content.T[lang].company.cards.length, 4);
    for (const card of content.T[lang].company.cards) assert.ok(card.list.some(([k]) => /^(Garde-fou|Safeguard)$/.test(k)), card.title);
    assert.ok(page.includes(`<a href="#entreprise">`));
  }
});

test("the contact form is on both pages, and the address it writes to is on neither", () => {
  for (const lang of ["fr", "en"] as const) {
    const form = /<form id="contact-form"[^>]*>.+?<\/form>/s.exec(pages[lang])?.[0];
    assert.ok(form, `a form on the ${lang} page`);
    assert.match(form, new RegExp(`data-language="${lang}"`));
    assert.match(form, new RegExp(`data-min="${CONTACT_MIN_MESSAGE}"`));
    assert.match(form, new RegExp(`name="name" maxlength="${CONTACT_MAX.name}"`));
    assert.match(form, new RegExp(`name="email" maxlength="${CONTACT_MAX.email}"`));
    assert.match(form, new RegExp(`name="message" rows="6" maxlength="${CONTACT_MAX.message}"`));
    assert.match(form, /name="website" tabindex="-1"/);
    assert.doesNotMatch(form, / action=| method=/);
    const refused = JSON.parse((/data-refused="([^"]+)"/.exec(form)?.[1] ?? "").replace(/&quot;/g, '"').replace(/&amp;/g, "&")) as Record<string, string>;
    assert.deepEqual(Object.keys(refused).sort(), ["cap", "invalid", "unavailable", "visitor"]);
    assert.doesNotMatch(pages[lang], /[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    assert.doesNotMatch(pages[lang], /mailto:/);
  }
  // The address is a setting of the function, read when a message arrives. No file of the site names one.
  assert.match(read("site/api/contact.ts"), /process\.env\.CONTACT_TO/);
  for (const file of ["site/build.mjs", "site/content.mjs", "site/site.js", "site/data.ts", "src/contact.ts"]) assert.doesNotMatch(read(file), /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, file);
});

test("French spacing: no-break spaces before the high punctuation, never inside code", () => {
  assert.equal(site.frTypo("<p>Vraiment ? Oui : « ainsi » ; 18 % !</p>"), "<p>Vraiment ? Oui : « ainsi » ; 18 % !</p>");
  assert.equal(site.frTypo("<code>a ? b : c</code><p>d ?</p>"), "<code>a ? b : c</code><p>d ?</p>");
  assert.doesNotMatch(pages.fr.replace(/<script.+?<\/script>/gs, "").replace(/<(code|textarea|select)\b.+?<\/\1>/gs, "").replace(/<[^>]+>/g, ""), / [;:?!»]/);
});

// ---------------------------------------------------------------------------------------------
// The ten languages
// ---------------------------------------------------------------------------------------------

interface Locale {
  code: string;
  path: string;
  name: string;
  dir?: string;
  english?: string;
}
const locales = (await import("../site/locales.mjs" as string)) as { LOCALES: Locale[]; TRANSLATED: Locale[]; unfaithful(source: string, translation: unknown): string };
const everything = all as unknown as Record<string, { missing?: number }>;

test("the site is published in the languages the two functions accept, and in no other", () => {
  assert.deepEqual(locales.LOCALES.map((l) => l.code).sort(), [...SITE_LANGUAGE_CODES].sort());
  assert.equal(locales.LOCALES.length, 10);
  assert.deepEqual(locales.TRANSLATED.map((l) => l.code).sort(), SITE_LANGUAGE_CODES.filter((c) => c !== "fr" && c !== "en").sort());
});

test("a translated page has the shape of the English one, says it was translated by an AI, and links every language", () => {
  const count = (html: string, re: RegExp): number => [...html.matchAll(re)].length;
  for (const l of locales.TRANSLATED) {
    const page = site.render(l.code, everything[l.code]);
    for (const re of [/<section /g, /<article /g, /class="card agent/g, /class="card disc/g, /class="msg/g, /class="cmd"/g, /class="chip"/g, /href="https:\/\/github\.com/g]) {
      assert.equal(count(page, re), count(pages.en, re), `${l.code} ${re}`);
    }
    assert.ok(page.startsWith(`<!doctype html>\n<html lang="${l.code}"${l.dir ? ` dir="${l.dir}"` : ""}>`), l.code);
    assert.ok(page.includes(`<link rel="canonical" href="${content.SITE}${l.path}">`), l.code);
    assert.match(page, /<p class="machine">/);
    assert.doesNotMatch(pages.en, /<p class="machine">/);
    assert.match(page, new RegExp(`data-language="${l.code}"`));
    assert.doesNotMatch(page, /\{(guests|agents|disciplines|debates|n|max)\}(?![^<]*<\/script>)/);
    assert.doesNotMatch(page, / style="| on[a-z]+="/);
    for (const other of locales.LOCALES) {
      assert.ok(page.includes(`<link rel="alternate" hreflang="${other.code}" href="${content.SITE}${other.path}">`), `${l.code} → ${other.code}`);
      assert.ok(page.includes(`data-lang="${other.code}"`), `${l.code} menu → ${other.code}`);
    }
  }
  assert.match(site.render("ar", everything.ar), /<html lang="ar" dir="rtl">/);
});

test("a translation keeps the tags, the placeholders, the addresses and the code, or the page shows the English sentence", () => {
  const { unfaithful } = locales;
  assert.equal(unfaithful("<b>{guests}</b> guests", "<b>{guests}</b> invitados"), "");
  assert.equal(unfaithful("<b>{guests}</b> guests", "{guests} invitados"), "tags");
  assert.equal(unfaithful("{guests} guests", "209 invitados"), "placeholders");
  assert.equal(unfaithful("Run `npm run chat`.", "Ejecute `npm run charla`."), "code");
  assert.equal(unfaithful("See [the README](README.en.md).", "Vea [el README](LEEME.md)."), "links");
  assert.equal(unfaithful("ArIAne · Ergonomist", "ArIAne, ergónoma"), "separators");
  assert.equal(unfaithful("Hello", ""), "empty");
  assert.equal(unfaithful("Hello", "<script>alert(1)</script>"), "tags");
  for (const l of locales.TRANSLATED) {
    const file = `site/locales/${l.code}.json`;
    if (!existsSync(path.join(root, file))) continue;
    for (const [source, translation] of Object.entries(JSON.parse(read(file)) as Record<string, string>)) {
      assert.equal(unfaithful(source, translation), "", `${file}: ${source.slice(0, 60)}`);
    }
  }
});

test("the simulator: examples for work, for school and for fun, and the visitor's own Fantôme IA", () => {
  for (const lang of ["fr", "en"] as const) {
    const demo = (content.T[lang] as unknown as { demo: { groups: Record<string, string>; chips: { group: string; who: string; other?: string }[] } }).demo;
    assert.deepEqual(Object.keys(demo.groups), ["entreprise", "academie", "jeu", "fantome"]);
    for (const group of Object.keys(demo.groups)) assert.ok(demo.chips.filter((c) => c.group === group).length >= 3, `${lang} ${group}`);
    assert.ok(demo.chips.filter((c) => c.other).length >= 10, "most examples are debates");
    for (const chip of demo.chips.filter((c) => c.group === "fantome")) assert.equal(chip.who, DEMO_FANTOME_ID);
    assert.match(pages[lang], /<a href="#essai">Simula/);
    assert.match(pages[lang], /<div class="me" id="demo-me" hidden>/);
    assert.match(pages[lang], /name="mode" value="two" checked/);
  }
});
