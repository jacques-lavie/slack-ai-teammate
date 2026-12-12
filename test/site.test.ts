import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ARCHETYPES } from "../src/archetypes.js";
import { GUESTS } from "../src/invites/index.js";

/**
 * The site is built from the repository (site/build.mjs). These tests hold it to that: what a
 * page counts is what the code counts, and every link to the repository leads somewhere.
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string): string => readFileSync(path.join(root, file), "utf8");

interface Site {
  gather(): Promise<Record<"fr" | "en", { readme: { guests: number; agents: { slug: string; name: string }[]; families: unknown[]; uses: unknown[] }; debates: { fr: { file: string }; en: { file: string } }[] }>>;
  render(lang: "fr" | "en", input: unknown): string;
  frTypo(html: string): string;
}
const site = (await import("../site/build.mjs" as string)) as Site;
const content = (await import("../site/content.mjs" as string)) as { REPO: string; SITE: string; RAMEAU_LINK: string; CHAOS: string; T: Record<"fr" | "en", { demo: { chips: { who: string; other?: string }[] } }> };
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
    assert.equal(data.participants.length, GUESTS.length + ARCHETYPES.length);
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

test("French spacing: no-break spaces before the high punctuation, never inside code", () => {
  assert.equal(site.frTypo("<p>Vraiment ? Oui : « ainsi » ; 18 % !</p>"), "<p>Vraiment ? Oui : « ainsi » ; 18 % !</p>");
  assert.equal(site.frTypo("<code>a ? b : c</code><p>d ?</p>"), "<code>a ? b : c</code><p>d ?</p>");
  assert.doesNotMatch(pages.fr.replace(/<script.+?<\/script>/gs, "").replace(/<(code|textarea|select)\b.+?<\/\1>/gs, "").replace(/<[^>]+>/g, ""), / [;:?!»]/);
});
