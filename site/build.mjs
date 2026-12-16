#!/usr/bin/env node
/**
 * Builds the site: one page per language (French at /, English at /en, and eight languages
 * translated from the English page by an AI, at /es, /zh…) and two functions, the simulator and
 * the contact form. A visitor who arrives at / is sent to the page of their browser's language.
 *
 *   npm run site             writes .vercel/output, in the layout Vercel deploys as it is
 *   npm run site:translate   translates what the dictionaries of site/locales do not have yet
 *
 * The words are in content.mjs. What is counted or listed (the guests, the ready-made agents,
 * the families, the uses of le salon, the twenty-seven debates) is read from the two READMEs,
 * from examples/debats/README.md and from the code itself (data.ts), so that a page cannot say
 * something the repository does not. No framework, no web font, no image.
 */
import { build as bundle } from "esbuild";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { CHAOS, REPO, SITE, T } from "./content.mjs";
import { LANGUAGE_LABEL, LOCALES, MACHINE_LINK, MACHINE_NOTE, TRANSLATED, locale, unfaithful } from "./locales.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const OUT = path.join(root, ".vercel", "output");
const README = { fr: "README.md", en: "README.en.md" };
const FAMILY_ORDER = ["fantome", "agents", "auteurs", "disciplines", "dieux", "fiction", "pays", "mbti", "types", "nations", "regards", "ecoles"];

export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const gh = (file, hash) => `${REPO}/blob/main/${file}${hash ? `#${hash}` : ""}`;

/** The little Markdown a README cell carries: code, links, bold, italics. */
function md(text, lang) {
  const link = (href) => (/^https?:/.test(href) ? href : href.startsWith("#") ? gh(README[lang] ?? README.en, href.slice(1)) : gh(href));
  return esc(text)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => `<a href="${link(href)}">${label}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/\*([^*]+)\*/g, "<i>$1</i>");
}

/** French spacing: a thin no-break space before ; ? ! and a no-break space before : » % and after «. Never inside code. */
export function frTypo(html) {
  let skip = 0;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith("<")) {
        const m = /^<(\/?)(code|kbd|pre|script|style|textarea|select)\b/i.exec(part);
        if (m) skip += m[1] ? -1 : 1;
        return part;
      }
      if (skip > 0) return part;
      return part.replace(/ ([;?!])/g, " $1").replace(/ ([:»%])/g, " $1").replace(/« /g, "« ");
    })
    .join("");
}

const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** The rows of the first table at or after `from` whose header satisfies `isHeader`. */
function table(lines, from, isHeader) {
  const start = lines.findIndex((line, i) => i >= from && line.startsWith("|") && isHeader(cells(line)) && /^\|\s*-/.test(lines[i + 1] ?? ""));
  if (start < 0) throw new Error("A table the site is built from is missing in a README.");
  const rows = [];
  for (let i = start + 2; i < lines.length && lines[i].startsWith("|"); i++) rows.push(cells(lines[i]));
  return rows;
}

export async function parseReadme(lang) {
  const text = await readFile(path.join(root, README[lang]), "utf8");
  const lines = text.split("\n");
  const heading = (title) => {
    const i = lines.indexOf(`## ${title}`);
    if (i < 0) throw new Error(`${README[lang]} has no section "${title}".`);
    return i;
  };
  const guests = Number((text.match(lang === "fr" ? /salon de (\d+) invités/ : /salon of (\d+) guests/) ?? [])[1]);
  const agents = table(lines, heading(lang === "fr" ? "Les agents types" : "Ready-made agents"), (h) => h.length === 4).map(([slug, name, role, when]) => ({
    slug: slug.replace(/`/g, ""),
    name,
    role,
    when,
  }));
  const salon = heading("Le salon");
  const families = table(lines, salon, (h) => h.length === 3 && /^Famil/.test(h[0])).map(([family, count, who]) => ({ family: family.replace(/`/g, ""), count, who }));
  const uses = [];
  const first = lines.findIndex((line, i) => i > salon && line.startsWith("### "));
  for (let i = first + 1; i < lines.length && !lines[i].startsWith("#"); i++) {
    const m = /^- \*\*(.+?)\*\*\s*(.+)$/.exec(lines[i]);
    if (m) uses.push({ title: m[1].replace(/\.$/, ""), text: m[2] });
  }
  return { guests, agents, families, uses };
}

export async function parseDebates() {
  const lines = (await readFile(path.join(root, "examples/debats/README.md"), "utf8")).split("\n");
  return table(lines, 0, (h) => h[0] === "Discipline").map(([discipline, guests, question, links]) => {
    const [dFr, dEn] = discipline.split(" · ");
    const [qFr, qEn] = question.split("<br>");
    const file = (l) => (new RegExp(`\\[${l}\\]\\(([^)]+)\\)`).exec(links) ?? [])[1];
    return { guests, fr: { discipline: dFr, question: qFr, file: file("fr") }, en: { discipline: dEn ?? dFr, question: qEn ?? qFr, file: file("en") } };
  });
}

/** What the pages take from the code: data.ts, bundled and read. */
export async function loadData() {
  const result = await bundle({ entryPoints: [path.join(here, "data.ts")], bundle: true, format: "esm", platform: "node", target: "node20", packages: "external", write: false, logLevel: "silent" });
  const text = result.outputFiles[0].text;
  const dir = path.join(root, "node_modules", ".cache", "la-vie-site");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `data-${createHash("sha256").update(text).digest("hex").slice(0, 12)}.mjs`);
  await writeFile(file, text);
  return import(pathToFileURL(file).href);
}

const cmd = (t, command, note) =>
  `<div class="cmd"><code>${esc(command)}</code><button type="button" class="copy" data-copy="${esc(command)}" data-done="${esc(t.examples.copied)}">${esc(t.examples.copy)}</button></div>` +
  (note ? `<p class="cmd-note">${esc(note)}</p>` : "");

const LABELS = { thèse: "t-blue", antithèse: "t-red", synthèse: "t-green" };
const initial = (name) => (name.match(/\p{L}/u) ?? ["·"])[0].toUpperCase();

const message = (m) =>
  `<li class="msg${m.ai ? " ai" : ""}"><div class="av" aria-hidden="true">${esc(initial(m.name))}</div><div class="body">` +
  `<div class="who"><b>${esc(m.name)}</b>${m.label ? `<span class="tag ${LABELS[m.label] ?? ""}">${esc(m.label)}</span>` : ""}</div>` +
  (m.sig ? `<p class="sig">${esc(m.sig)}</p>` : "") +
  `<p class="text">${m.html}</p></div></li>`;

const windowBar = (channel, extra = "") => `<div class="win-bar"><i></i><i></i><i></i><b># ${esc(channel)}</b>${extra}</div>`;

/** The links to every language. A click is remembered (site.js), so that / stops sending this visitor elsewhere. */
const languageLinks = (lang) =>
  LOCALES.map((l) => `<a href="${l.code === "fr" ? "/fr" : l.path}" hreflang="${l.code}" lang="${l.code}" data-lang="${l.code}"${l.code === lang ? ' aria-current="page"' : ""}>${esc(l.name)}</a>`).join("");

export function render(lang, { readme, debates, data, t = T[lang] }) {
  const loc = locale(lang);
  const numbers = { guests: data.counts.guests, agents: data.counts.agents, disciplines: debates.length, debates: debates.length * 2 };
  const fill = (s) => s.replace(/\{(guests|agents|disciplines|debates)\}/g, (_, k) => String(numbers[k]));
  const text = (s) => esc(fill(s));
  const readmeLink = (l) => `<a href="${gh(l.path, l.hash)}">${text(l.t)}</a>`;
  const url = SITE + loc.path;

  const head = `<!doctype html>
<html lang="${lang}"${loc.dir ? ` dir="${loc.dir}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${text(t.meta.title)}</title>
<meta name="description" content="${text(t.meta.description)}">
<link rel="canonical" href="${url}">
${LOCALES.map((l) => `<link rel="alternate" hreflang="${l.code}" href="${SITE}${l.path}">`).join("\n")}
<link rel="alternate" hreflang="x-default" href="${SITE}/en">
<meta property="og:type" content="website">
<meta property="og:site_name" content="la.vie">
<meta property="og:title" content="${text(t.meta.title)}">
<meta property="og:description" content="${text(t.meta.description)}">
<meta property="og:url" content="${url}">
<meta property="og:locale" content="${loc.og}">
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="%CSS%">
<script src="%JS%" defer></script>
</head>`;

  const nav = `<a class="skip" href="#main">${text(t.nav.skip)}</a>
<header class="nav"><div class="wrap">
<a class="brand" href="${t.self}">la.vie</a>
<nav><a href="#entreprise">${text(t.nav.company)}</a><a href="#exemples">${text(t.nav.examples)}</a><a href="#essai">${text(t.nav.live)}</a><a href="#agents">${text(t.nav.agents)}</a><a href="#disciplines">${text(t.nav.disciplines)}</a><a href="#installer">${text(t.nav.start)}</a></nav>
<div class="side"><details class="langs"><summary aria-label="${esc(LANGUAGE_LABEL)}">${esc(loc.name)}</summary><div class="menu">${languageLinks(lang)}</div></details><a class="btn small" href="${REPO}">${text(t.nav.github)}</a></div>
</div></header>`;

  const hero = `<section class="hero"><div class="wrap">
<span class="tag">${text(t.hero.tag)}</span>
<h1>${text(t.hero.h1)}</h1>
<p class="lead">${text(t.hero.lead)}</p>
<div class="cta"><a class="btn" href="#exemples">${text(t.hero.cta1)}</a><a class="btn ghost" href="#essai">${text(t.hero.cta3)}</a><a class="btn ghost" href="${REPO}">${text(t.hero.cta2)}</a></div>
<blockquote class="epigraph">${t.hero.epigraph.map((line) => `<p>${text(line)}</p>`).join("")}</blockquote>
<div class="stats">${t.hero.stats.map(([n, label]) => `<div><b>${text(n)}</b><span>${text(label)}</span></div>`).join("")}</div>
</div></section>`;

  const section = (id, kicker, h, p, body, cls = "") => `<section class="section${cls ? ` ${cls}` : ""}" id="${id}"><div class="wrap">
<p class="kicker">${kicker}</p>
<h2>${text(h)}</h2>
${p ? `<p class="lead">${text(p)}</p>` : ""}
${body}
</div></section>`;

  // A use, as a card: who it is for, what it does, what holds it, where the README says more.
  const useCard = (c) => `<div class="card reveal"><span class="tag${c.tone ? ` t-${c.tone}` : ""}">${text(c.tag)}</span><h3>${text(c.title)}</h3><p>${fill(c.html)}</p>
${c.list ? `<dl>${c.list.map(([k, v]) => `<dt>${text(k)}</dt><dd>${text(v)}</dd>`).join("")}</dl>` : ""}
${(c.cmds ?? []).map((x) => cmd(t, x.cmd, x.note)).join("")}
<p class="more">${readmeLink(c.link)}</p></div>`;

  const company = section("entreprise", text(t.company.kicker), t.company.h, t.company.p, `<div class="grid g2">${t.company.cards.map(useCard).join("")}</div>`);

  const uses = section(
    "usages",
    text(t.uses.kicker),
    t.uses.h,
    t.uses.p,
    `<div class="grid g4">${readme.uses.map((u) => `<div class="card reveal"><h3>${md(u.title, lang)}</h3><p>${md(u.text, lang)}</p></div>`).join("")}</div>`,
  );

  const families = `<details class="families"><summary>${text(t.guests.summary)}</summary><div class="scroll"><table>
<thead><tr>${t.guests.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
<tbody>${readme.families.map((f) => `<tr><td><code>${esc(f.family)}</code></td><td class="n">${esc(f.count)}</td><td>${md(f.who, lang)}</td></tr>`).join("")}</tbody>
</table></div><p>${text(t.guests.foot)}</p></details>`;

  const examples = section(
    "exemples",
    text(t.examples.kicker),
    t.examples.h,
    t.examples.p,
    t.examples.items
      .map(
        (item, i) => `<article class="example reveal" id="ex-${item.id}">
<div>
<span class="num">${String(i + 1).padStart(2, "0")}</span>
<h3>${text(item.title)}</h3>
<p class="lede">${text(item.lede)}</p>
<h4>${text(t.examples.notes)}</h4>
<ul>${item.notes.map((n) => `<li>${text(n)}</li>`).join("")}</ul>
<h4>${text(t.examples.try)}</h4>
${item.cmds.map((c) => cmd(t, c.cmd, c.note)).join("")}
<h4>${text(t.examples.more)}</h4>
<ul class="links">${item.links.map((l) => `<li>${readmeLink(l)}</li>`).join("")}</ul>
</div>
<div>
<figure class="win">${windowBar(item.channel)}<ol class="thread">${item.thread.map(message).join("")}</ol><figcaption>${text(item.source)}</figcaption></figure>
${item.guests ? families : ""}
</div>
</article>`,
      )
      .join("\n"),
  );

  const d = t.demo;
  const demoData = {
    language: lang,
    participants: [{ id: data.room.fantome.id, label: d.fantome.option, kind: "agent", family: "fantome" }, ...data.participants(lang)],
    fantome: data.room.fantome,
    order: FAMILY_ORDER,
    maxQuestion: data.room.maxQuestion,
    perVisitor: data.room.perVisitor,
    replies: data.room.replies,
    words: { who: d.who, first: d.first, ask: d.ask, debate: d.debate, writing: d.writing, silent: d.silent, you: d.you, plain: d.plain, status: d.status, refused: d.refused, families: d.families, chips: d.chips, missing: d.fantome.missing },
  };
  const demo = section(
    "essai",
    `<span class="tag t-yellow">${text(d.tag)}</span>`,
    d.h,
    d.p,
    `<div class="win reveal">${windowBar(d.channel, `<span class="status" id="demo-status" role="status">${text(d.status.loading)}</span>`)}
<noscript><p class="notice">${text(d.noscript)}</p></noscript>
<form id="demo-form" hidden>
<fieldset><label class="mode"><input type="radio" name="mode" value="two" checked><span>${text(d.two)}</span></label><label class="mode"><input type="radio" name="mode" value="one"><span>${text(d.one)}</span></label></fieldset>
<label class="field"><span>${text(d.first)}</span><select name="who"></select></label>
<label class="field"><span>${text(d.other)}</span><select name="other"></select></label>
<div class="me" id="demo-me" hidden>
<label class="field"><span>${text(d.fantome.name)}</span><input type="text" name="me-name" maxlength="${data.room.fantome.maxName}" autocomplete="given-name"></label>
<label class="field wide"><span>${text(d.fantome.about)}</span><textarea name="me-about" rows="4" maxlength="${data.room.fantome.maxAbout}" placeholder="${text(d.fantome.placeholder)}"></textarea></label>
<p class="hint">${text(d.fantome.hint)}</p>
</div>
<label class="field wide"><span>${text(d.question)}</span><textarea name="question" rows="3" maxlength="${data.room.maxQuestion}" placeholder="${text(d.placeholder)}" required></textarea></label>
<label class="field wide manner"><span>${text(d.manner.label)}</span><span class="ends"><em>${text(d.manner.plain)}</em><input type="range" name="naturalness" min="0" max="100" step="25" value="50" aria-label="${text(d.manner.label)}"><em>${text(d.manner.natural)}</em></span><small>${text(d.manner.note)}</small></label>
<div class="samples"><p>${text(d.samples)}</p>${Object.entries(d.groups)
      .map(([group, label]) => `<div class="chips"><span>${text(label)}</span>${d.chips.map((c, i) => (c.group === group ? `<button type="button" class="chip" data-i="${i}">${text(c.label)}</button>` : "")).join("")}</div>`)
      .join("")}</div>
<div class="send"><button type="submit" class="btn">${text(d.ask)}</button><span class="count"></span></div>
</form>
<p class="notice" id="demo-notice" role="alert" hidden></p>
<ol class="thread" id="demo-thread" aria-live="polite"></ol>
</div>
<div class="fine">${d.fine.map((line) => `<p>${text(line.replace("{n}", String(data.room.perVisitor)))}</p>`).join("")}<p>${readmeLink(d.code)}</p></div>`,
    "demo",
  );

  const agents = section(
    "agents",
    text(t.agents.kicker),
    t.agents.h,
    t.agents.p,
    `<div class="grid g3">${readme.agents
      .map(
        (a) => `<div class="card agent reveal"><h3>${esc(a.name)}</h3><p class="role">${md(a.role, lang)}</p>
<p class="when"><span>${text(t.agents.when)}</span>${md(a.when, lang)}</p>
${a.slug === "chief-chaos-officer" ? `<p class="chaos" lang="fr"><span lang="${lang}">${text(t.agents.chaos)}</span>${esc(CHAOS)}</p>` : ""}
<p class="slug"><code>${esc(a.slug)}</code></p></div>`,
      )
      .join("")}</div>
<div class="cmds">${t.agents.cmds.map((c) => cmd(t, c.cmd, c.note)).join("")}</div>`,
  );

  const disciplines = section(
    "disciplines",
    text(t.disciplines.kicker),
    t.disciplines.h,
    t.disciplines.p,
    `<div class="grid g3">${debates
      .map(
        (b) => `<div class="card disc reveal"><h3>${esc(b[lang].discipline)}</h3><p class="pair">${esc(b.guests)}</p><p class="q">${esc(b[lang].question)}</p>
<p class="more"><a href="${gh(`examples/debats/${b[lang].file}`)}">${text(t.disciplines.read)}</a></p></div>`,
      )
      .join("")}</div>
<div class="cmds">${t.disciplines.cmds.map((c) => cmd(t, c.cmd, c.note)).join("")}</div>`,
  );

  const more = section(
    "aussi",
    text(t.more.kicker),
    t.more.h,
    "",
    `<div class="grid g3">${t.more.cards.map(useCard).join("")}</div>`,
  );

  const rules = section(
    "garde-fous",
    text(t.rules.kicker),
    t.rules.h,
    t.rules.p,
    `<div class="rules">${t.rules.items.map(([h, p]) => `<div class="rule reveal"><h3>${text(h)}</h3><p>${text(p)}</p></div>`).join("")}</div>`,
  );

  const start = section(
    "installer",
    text(t.start.kicker),
    t.start.h,
    t.start.p,
    `<div class="steps">${t.start.steps
      .map((s) => `<div class="card step reveal"><h3>${text(s.t)}</h3><p>${text(s.d)}</p>${(s.cmds ?? []).map((c) => cmd(t, c)).join("")}${s.link ? `<p class="more">${readmeLink(s.link)}</p>` : ""}</div>`)
      .join("")}</div>`,
  );

  const k = t.contact;
  const contact = section(
    "contact",
    text(k.kicker),
    k.h,
    k.p,
    `<noscript><p class="notice">${text(k.noscript)}</p></noscript>
<form id="contact-form" class="reveal" hidden novalidate data-language="${lang}" data-min="${data.contact.minMessage}" data-sending="${text(k.sending)}" data-sent="${text(k.sent)}" data-refused="${esc(JSON.stringify(k.refused))}">
<label class="field"><span>${text(k.name)}</span><input type="text" name="name" maxlength="${data.contact.max.name}" autocomplete="name" required></label>
<label class="field"><span>${text(k.email)}</span><input type="email" name="email" maxlength="${data.contact.max.email}" autocomplete="email" required></label>
<label class="field trap" aria-hidden="true"><span>Website</span><input type="text" name="website" tabindex="-1" autocomplete="off"></label>
<label class="field wide"><span>${text(k.message)}</span><textarea name="message" rows="6" maxlength="${data.contact.max.message}" required></textarea></label>
<div class="send"><button type="submit" class="btn">${text(k.send)}</button><p class="state" id="contact-status" role="status" aria-live="polite"></p></div>
</form>
<div class="fine"><p>${text(k.fine)}</p></div>`,
    "contact",
  );

  const footer = `<footer><div class="wrap">
<p class="line">${text(t.footer.line)}</p>
<p>${text(t.footer.note)}</p>
${t.machine ? `<p class="machine">${text(t.machine.note)} <a href="/en" hreflang="en" data-lang="en">${text(t.machine.link)}</a></p>` : ""}
<nav><a href="#contact">${text(t.footer.contact)}</a><a href="${REPO}">${text(t.nav.github)}</a><a href="${gh(README[lang] ?? README.en)}">${text(t.footer.readme)}</a><a href="${gh("LICENSE")}">${text(t.footer.license)}</a></nav>
<nav class="languages" aria-label="${esc(LANGUAGE_LABEL)}">${languageLinks(lang)}</nav>
</div></footer>`;

  const json = JSON.stringify(demoData).replace(/</g, "\\u003c");
  const body = `<body>\n${nav}\n<main id="main">\n${[hero, company, uses, examples, demo, agents, disciplines, more, rules, start, contact].join("\n")}\n</main>\n${footer}\n`;
  const page = `${head}\n${lang === "fr" ? frTypo(body) : body}<script type="application/json" id="demo-data">${json}</script>\n</body>\n</html>\n`;
  return page;
}

const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#111111"/><text x="32" y="43" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#fbfbfa">l.v</text></svg>\n`;

const NOT_FOUND = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>la.vie · 404</title><meta name="robots" content="noindex"><link rel="stylesheet" href="%CSS%"></head>
<body><main class="hero"><div class="wrap"><span class="tag">404</span><h1>C'est la.vie.</h1><p class="lead">Cette page n'existe pas. This page does not exist.</p><div class="cta"><a class="btn" href="/fr">Français</a><a class="btn ghost" href="/en">English</a></div></div></main></body></html>
`;

const SECURITY = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

// ---------------------------------------------------------------------------------------------
// The translated pages
// ---------------------------------------------------------------------------------------------

/** What is never translated: commands, addresses, identifiers, the names of channels. */
const KEPT_KEYS = new Set(["locale", "self", "cmd", "path", "hash", "id", "tone", "channel", "group"]);
const KEPT_WORDS = new Set(["C'est la.vie.", "GitHub", "la.vie"]);

function kept(value, trail) {
  const key = [...trail].reverse().find((k) => typeof k === "string");
  if (KEPT_KEYS.has(key)) return true;
  if (key === "cmds") return true; // a bare command in a list of commands
  if (key === "label" && trail.includes("thread")) return true; // thèse, antithèse, synthèse: French on every page
  if ((key === "who" || key === "other") && trail.includes("chips")) return true; // who is called, by id
  if (KEPT_WORDS.has(value)) return true;
  return !/\p{L}/u.test(value.replace(/\{[a-z]+\}/g, ""));
}

function mapStrings(node, fn, trail = []) {
  if (typeof node === "string") return kept(node, trail) ? node : fn(node);
  if (Array.isArray(node)) return node.map((v, i) => mapStrings(v, fn, [...trail, i]));
  if (node && typeof node === "object") return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, mapStrings(v, fn, [...trail, k])]));
  return node;
}

/** The English page, every sentence passed through `tr`: the words, and what is read from the README and from the code. */
function localize(loc, en, tr) {
  const t = { ...mapStrings(T.en, tr), locale: loc.code, self: loc.path, machine: { note: tr(MACHINE_NOTE), link: tr(MACHINE_LINK) } };
  const readme = {
    guests: en.readme.guests,
    agents: en.readme.agents.map((a) => ({ ...a, role: tr(a.role), when: tr(a.when) })),
    families: en.readme.families.map((f) => ({ ...f, who: tr(f.who) })),
    uses: en.readme.uses.map((u) => ({ title: tr(u.title), text: tr(u.text) })),
  };
  const debates = en.debates.map((b) => ({ ...b, [loc.code]: { discipline: tr(b.en.discipline), question: tr(b.en.question), file: b.en.file } }));
  const participants = en.data.participants("en").map((p) => ({ ...p, label: tr(p.label) }));
  return { t, readme, debates, data: { ...en.data, participants: () => participants } };
}

const dictionaryFile = (code) => path.join(here, "locales", `${code}.json`);

export async function readDictionary(code) {
  return existsSync(dictionaryFile(code)) ? JSON.parse(await readFile(dictionaryFile(code), "utf8")) : {};
}

/** Every sentence a translated page is made of, in the order of the page. */
export function sources(en) {
  const seen = new Set();
  localize(TRANSLATED[0], en, (s) => (seen.add(s), s));
  return [...seen];
}

export async function gather() {
  const [fr, en, debates, data] = await Promise.all([parseReadme("fr"), parseReadme("en"), parseDebates(), loadData()]);
  const all = { fr: { readme: fr, debates, data }, en: { readme: en, debates, data } };
  for (const loc of TRANSLATED) {
    const dictionary = await readDictionary(loc.code);
    const missing = new Set();
    // A sentence the dictionary does not have, or that lost a tag or a figure on the way, stays in English.
    const tr = (s) => (dictionary[s] !== undefined && !unfaithful(s, dictionary[s]) ? dictionary[s] : (missing.add(s), s));
    all[loc.code] = { ...localize(loc, all.en, tr), missing: missing.size };
  }
  return all;
}

/** Sends a visitor who arrives at / to the page of the language they chose here before, or else of their browser's first language. */
function languageRoutes() {
  const others = LOCALES.filter((l) => l.code !== "fr");
  const first = (code) => `^${code}(?:-[^,;]*)?(?:[,;].*)?$`;
  const to = (l) => ({ status: 307, headers: { Location: l.path, "Cache-Control": "private, no-store", Vary: "Accept-Language, Cookie" } });
  const unchosen = [{ type: "cookie", key: "lang" }];
  return [
    ...others.map((l) => ({ src: "^/$", has: [{ type: "cookie", key: "lang", value: l.code }], ...to(l) })),
    ...others.map((l) => ({ src: "^/$", missing: unchosen, has: [{ type: "header", key: "accept-language", value: first(l.code) }], ...to(l) })),
    // A French browser stays here: the page is served as it is, and the rule below never sees it.
    { src: "^/$", missing: unchosen, has: [{ type: "header", key: "accept-language", value: first("fr") }], dest: "/fr" },
    // A language the site does not have: English rather than French. No header at all (a robot, a script): French, as before.
    { src: "^/$", missing: unchosen, has: [{ type: "header", key: "accept-language" }], ...to(locale("en")) },
  ];
}

export async function build() {
  const all = await gather();
  const staticDir = path.join(OUT, "static");
  await rm(OUT, { recursive: true, force: true });
  await mkdir(path.join(staticDir, "assets"), { recursive: true });

  const asset = async (name, ext) => {
    const content = await readFile(path.join(here, `${name}.${ext}`), "utf8");
    const file = `/assets/${name}.${createHash("sha256").update(content).digest("hex").slice(0, 10)}.${ext}`;
    await writeFile(path.join(staticDir, file), content);
    return file;
  };
  const css = await asset("site", "css");
  const js = await asset("site", "js");
  const place = (html) => html.replace("%CSS%", css).replace("%JS%", js);

  const french = place(render("fr", all.fr));
  await writeFile(path.join(staticDir, "index.html"), french);
  // The same page at /fr, which never sends anyone elsewhere: it is where the language menu points.
  await writeFile(path.join(staticDir, "fr.html"), french);
  for (const l of LOCALES) if (l.code !== "fr") await writeFile(path.join(staticDir, `${l.code}.html`), place(render(l.code, all[l.code])));
  await writeFile(path.join(staticDir, "404.html"), place(NOT_FOUND));
  await writeFile(path.join(staticDir, "favicon.svg"), FAVICON);
  await writeFile(path.join(staticDir, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`);
  await writeFile(
    path.join(staticDir, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${LOCALES.map((l) => `<url><loc>${SITE}${l.path}</loc></url>`).join("\n")}\n</urlset>\n`,
  );

  // The trial room and the contact form: one function each, everything it needs in one file.
  for (const [name, maxDuration] of [["demo", 60], ["contact", 30]]) {
    const fn = path.join(OUT, "functions", "api", `${name}.func`);
    await mkdir(fn, { recursive: true });
    await bundle({
      entryPoints: [path.join(here, "api", `${name}.ts`)],
      bundle: true,
      format: "esm",
      platform: "node",
      target: "node22",
      outfile: path.join(fn, "index.mjs"),
      banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
      legalComments: "none",
      logLevel: "warning",
    });
    await writeFile(path.join(fn, "package.json"), JSON.stringify({ type: "module" }) + "\n");
    await writeFile(
      path.join(fn, ".vc-config.json"),
      JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, shouldAddSourcemapSupport: false, maxDuration }, null, 2) + "\n",
    );
  }

  await writeFile(
    path.join(OUT, "config.json"),
    JSON.stringify(
      {
        version: 3,
        routes: [
          { src: `^/(${LOCALES.map((l) => l.code).join("|")})/$`, status: 308, headers: { Location: "/$1" } },
          { src: "^/(.*)$", headers: SECURITY, continue: true },
          ...languageRoutes(),
          { src: "^/assets/(.*)$", headers: { "Cache-Control": "public, max-age=31536000, immutable" }, continue: true },
          { handle: "filesystem" },
          { src: "^/(.*)$", status: 404, dest: "/404.html" },
        ],
        overrides: Object.fromEntries(LOCALES.map((l) => [`${l.code}.html`, { path: l.code }])),
      },
      null,
      2,
    ) + "\n",
  );
  const untranslated = TRANSLATED.filter((l) => all[l.code].missing > 0).map((l) => `${l.code}: ${all[l.code].missing}`);
  return { guests: all.fr.data.counts.guests, agents: all.fr.data.counts.agents, disciplines: all.fr.debates.length, untranslated };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const built = await build();
  console.log(`Site built in .vercel/output: ${LOCALES.length} languages, ${built.guests} guests, ${built.agents} agents, ${built.disciplines} disciplines.`);
  if (built.untranslated.length) console.log(`Sentences still shown in English (npm run site:translate): ${built.untranslated.join(", ")}.`);
}
