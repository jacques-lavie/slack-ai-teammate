import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { NO_TOOLS, type AgentInput, type AgentResult } from "../src/agent.js";
import { Budget, emptyUsage } from "../src/budget.js";
import type { Config } from "../src/config.js";
import { clampReply, DailyCap, toSlackMrkdwn } from "../src/humanize.js";
import {
  debatDe,
  DEBATS_PAR_DISCIPLINE,
  DEFAULT_GUEST,
  ecouter,
  findGuest,
  GUEST_FAMILIES,
  GUESTS,
  guestsOf,
  MANIERES,
  TABLEAUX,
  MBTI_TRIOS,
  MBTI_TYPES,
  PENSEUR_PAR_PAYS,
  penseurDe,
  trio,
} from "../src/invites/index.js";
import { TEAM_PRINCIPLE } from "../src/principle.js";
import { redactSecrets } from "../src/redact.js";
import type { IncomingMessage } from "../src/router.js";
import {
  buildGuestSystemPrompt, guestManner, guestNaturalness,
  buildGuestTurn,
  callNames,
  findInvitations,
  guestLabel,
  guestSignature,
  loadGuests,
  loadResidents,
  recordWithOtherGuests,
  SalonDesk,
  SalonError,
} from "../src/salon.js";
import { SlackDirectory } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { fakeSlack, makeConfig, type FakeSlackOptions } from "./helpers.js";

const invited = (text: string, max = 2): string[] => findInvitations(text, GUESTS, max).map((i) => i.guest.slug);
const guest = (slug: string) => {
  const found = GUESTS.find((g) => g.slug === slug);
  assert.ok(found, `no guest ${slug}`);
  return found;
};

// ---------------------------------------------------------------- the catalogue

test("every guest has a complete card, and no two share a slug", () => {
  assert.equal(new Set(GUESTS.map((g) => g.slug)).size, GUESTS.length);
  for (const g of GUESTS) {
    assert.match(g.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, g.slug);
    assert.ok(GUEST_FAMILIES.includes(g.family), g.slug);
    for (const field of ["works", "holds", "moves", "limits"] as const) {
      assert.ok(g[field].length > 0 && g[field].every((line) => line.trim().length > 10), `${g.slug}.${field}`);
    }
    assert.ok(g.voice.trim().length > 20, `${g.slug}.voice`);
    assert.ok(g.dates && g.land && g.full, g.slug);
    // The program adds "IA" to the name: a card never carries it.
    assert.doesNotMatch(g.name, /\bIA\b/, g.slug);
  }
});

test("the long cards are the authors: Nietzsche is read in depth", () => {
  const authors = guestsOf("auteurs").map((g) => g.slug);
  assert.deepEqual(authors, [
    "nietzsche",
    "gandhi",
    "emmanuel-todd",
    "david-lisnard",
    "balzac",
    "bougainville",
    "sun-tzu",
    "la-fontaine",
    "mauss",
    "sauvy",
    "druon",
    "oscar-wilde",
    "napoleon",
    "levi-strauss",
    "segur",
    "buffett",
    "sade",
    "nash",
    "lee-kuan-yew",
    "kandinsky",
    "lacan",
    "charcot",
    "rousseau",
    "tolstoi",
    "rameau",
  ]);
  const n = guest("nietzsche");
  assert.ok(n.holds.length >= 12 && n.moves.length >= 6 && (n.misread?.length ?? 0) >= 6);
  const card = [...n.works, ...n.holds, ...(n.misread ?? [])].join(" ");
  for (const needle of ["ressentiment", "eternal recurrence", "Amor fati", "Perspectivism", "ascetic ideal", "§341", "not a nihilist", "sister"]) {
    assert.ok(card.includes(needle), needle);
  }
});

test("a living author is flagged, fiction names its work, a school is a school", () => {
  assert.deepEqual(GUESTS.filter((g) => g.living).map((g) => g.slug), ["emmanuel-todd", "david-lisnard"]);
  for (const g of guestsOf("fiction")) assert.ok(g.fiction?.work && g.fiction.author, g.slug);
  assert.equal(guestsOf("fiction").length, 12);
  assert.deepEqual(guestsOf("ecoles").map((g) => [g.slug, g.school]), [["neodarwinien", true]]);
  assert.ok(guest("neodarwinien").holds.length >= 15);
});

test("three figures for each of the sixteen types, forty-eight in all", () => {
  const all = MBTI_TYPES.flatMap((type) => MBTI_TRIOS[type].map((slug) => ({ type, slug })));
  assert.equal(all.length, 48);
  assert.equal(new Set(all.map((a) => a.slug)).size, 48);
  for (const { type, slug } of all) assert.equal(guest(slug).mbti, type, slug);
  for (const type of MBTI_TYPES) assert.equal(trio(type).length, 3);
  // A type on a card means the card sits in a trio.
  for (const g of GUESTS.filter((x) => x.mbti && !x.composite)) assert.ok(MBTI_TRIOS[g.mbti!].includes(g.slug), g.slug);
});

test("one thinker per country, each with a card", () => {
  const lands = Object.keys(PENSEUR_PAR_PAYS);
  assert.ok(lands.length >= 50);
  for (const land of lands) assert.ok(penseurDe(land), land);
  assert.equal(new Set(Object.values(PENSEUR_PAR_PAYS)).size, lands.length);
  assert.equal(penseurDe("japon")?.slug, "fukuzawa");
  assert.equal(penseurDe("Inde")?.slug, "gandhi");
  assert.equal(penseurDe("Atlantide"), undefined);
  // Every card of the family is some country's thinker.
  for (const g of guestsOf("pays")) assert.ok(Object.values(PENSEUR_PAR_PAYS).includes(g.slug), g.slug);
});

test("no two guests answer to the same name", () => {
  const seen = new Map<string, string>();
  for (const g of GUESTS) {
    for (const name of callNames(g)) {
      assert.equal(seen.get(name), undefined, `"${name}" calls both ${seen.get(name)} and ${g.slug}`);
      seen.set(name, g.slug);
    }
  }
});

test("a guest is found by slug, name or full name", () => {
  assert.equal(findGuest("nietzsche")?.slug, "nietzsche");
  assert.equal(findGuest("Sun Tzu")?.slug, "sun-tzu");
  assert.equal(findGuest("Jean de La Fontaine")?.slug, "la-fontaine");
  assert.equal(findGuest("néodarwinisme")?.slug, "neodarwinien");
  assert.equal(findGuest("nobody at all"), undefined);
});

// ---------------------------------------------------------------- who is invited

test("an invitation takes an invitation: a name alone invites nobody", () => {
  assert.deepEqual(invited("Invite Nietzsche sur ce sujet"), ["nietzsche"]);
  assert.deepEqual(invited("Qu'en dirait Sun Tzu ?"), ["sun-tzu"]);
  assert.deepEqual(invited("J'aimerais l'avis de La Fontaine là-dessus"), ["la-fontaine"]);
  assert.deepEqual(invited("What would Darwin say about this pricing page?"), ["darwin"]);
  assert.deepEqual(invited("Ask Machiavelli."), ["machiavel"]);
  assert.deepEqual(invited("Que dirait le néo-darwinien de notre grille de primes ?"), ["neodarwinien"]);

  assert.deepEqual(invited("On déjeune rue Balzac demain, vers Voltaire"), []);
  assert.deepEqual(invited("Le livre sur Napoléon est sur mon bureau"), []);
  assert.deepEqual(invited("Rien à voir, mais j'ai relu Nietzsche cet été"), []);
  assert.deepEqual(invited(""), []);
});

test("the name it posts under, or the name at the head of a message, calls a guest", () => {
  assert.deepEqual(findInvitations("Nietzsche IA, et si on échoue ?", GUESTS).map((i) => [i.guest.slug, i.how]), [["nietzsche", "called"]]);
  assert.deepEqual(findInvitations("Gandhi : et pour l'équipe de nuit ?", GUESTS).map((i) => [i.guest.slug, i.how]), [["gandhi", "called"]]);
  assert.deepEqual(findInvitations("Et Balzac, tu suivrais quel argent ?", GUESTS).map((i) => i.how), ["called"]);
  assert.deepEqual(findInvitations("invite Tolstoy", GUESTS).map((i) => i.how), ["invited"]);
});

test("an invitation is understood in German, Spanish and Italian too", () => {
  assert.deepEqual(invited("Sollen wir die Preise senken? Was würde Nietzsche dazu sagen?"), ["nietzsche"]);
  assert.deepEqual(invited("Frag Kant, ob das eine Regel für alle sein könnte."), ["kant"]);
  assert.deepEqual(invited("¿Qué diría Cervantes de este plan?"), ["cervantes"]);
  assert.deepEqual(invited("Invita a Borges a este hilo."), ["borges"]);
  assert.deepEqual(invited("Che cosa direbbe Machiavelli di questa trattativa?"), ["machiavel"]);
  assert.deepEqual(invited("Invita Napoleone."), ["napoleon"]);
  // A name alone still invites nobody, whatever the language.
  assert.deepEqual(invited("Ich habe am Wochenende Nietzsche gelesen."), []);
  assert.deepEqual(invited("Ayer releí a Cervantes."), []);
  assert.deepEqual(invited("Ho riletto Machiavelli ieri."), []);
});

test("two guests are invited in the order they are named, and no more than allowed", () => {
  assert.deepEqual(invited("What would Kant and Darwin say?"), ["kant", "darwin"]);
  assert.deepEqual(invited("Invite Sun Tzu, Gandhi et Napoléon"), ["sun-tzu", "gandhi"]);
  assert.deepEqual(invited("Invite Sun Tzu, Gandhi et Napoléon", 3), ["sun-tzu", "gandhi", "napoleon"]);
  assert.deepEqual(invited("Invite Napoléon", 1), ["napoleon"]);
});

test("names that are common words need their long form", () => {
  assert.deepEqual(invited("jaime bien l'avis de Paul"), []);
  assert.deepEqual(invited("Qu'en dirait Jaime Lannister ?"), ["jaime"]);
  assert.deepEqual(invited("On demande l'avis du pasteur de la paroisse"), []);
  assert.deepEqual(invited("L'avis de Louis Pasteur ?"), ["pasteur"]);
  assert.deepEqual(invited("Que dirait Washington de ces droits de douane ?"), []);
  assert.deepEqual(invited("Que dirait George Washington ?"), ["washington"]);
  assert.deepEqual(invited("L'avis du Ritz sur notre séminaire"), []);
  assert.deepEqual(invited("Invite César Ritz"), ["cesar-ritz"]);
  assert.deepEqual(invited("Invite Jon Snow"), ["jon-snow"]);
});

test("a mention of the agent is not a name, and accents do not matter", () => {
  assert.deepEqual(invited("<@U0BOT00000> qu'en dirait Napoleon ?"), ["napoleon"]);
  assert.deepEqual(invited("QU'EN DIRAIT SAINT-EXUPÉRY ?"), ["saint-exupery"]);
  assert.deepEqual(invited("invite Thich Nhat Hanh"), ["thich-nhat-hanh"]);
});

// ---------------------------------------------------------------- what a guest is told

test("a guest's prompt carries its card, the rules and the team principle", () => {
  const config = makeConfig({ company: { name: "Atelier Nord" } });
  const prompt = buildGuestSystemPrompt(config, guest("nietzsche"));
  assert.ok(prompt.includes('You are "Nietzsche IA"'));
  assert.ok(prompt.includes("Atelier Nord"));
  assert.ok(prompt.includes("You are an AI. You are not Nietzsche"));
  assert.ok(prompt.includes("first person, in Nietzsche's manner"));
  assert.ok(prompt.includes("The recurrence test."));
  assert.ok(prompt.includes("A reading, never a decision."));
  assert.ok(prompt.includes("No invented quotation."));
  assert.ok(prompt.includes("Never @-mention anyone."));
  assert.ok(prompt.includes("[[silent]]"));
  assert.ok(prompt.includes(TEAM_PRINCIPLE));
  assert.ok(prompt.includes("never more than 700 characters"));
});

test("a living author is never spoken for; fiction is never quoted; a school says we", () => {
  const config = makeConfig();
  const todd = buildGuestSystemPrompt(config, guest("emmanuel-todd"));
  assert.ok(todd.includes("Todd is alive. You never write as them"));
  assert.ok(todd.includes("third person"));
  assert.ok(todd.includes("has not spoken on this subject"));
  assert.ok(!todd.includes("first person, in Todd's manner"));

  // A living author may be in office or in campaign: the guest applies a published method and never campaigns.
  const lisnard = buildGuestSystemPrompt(config, guest("david-lisnard"));
  assert.ok(lisnard.includes("Lisnard is alive. You never write as them"));
  assert.ok(lisnard.includes("has not spoken on this subject"));
  assert.ok(lisnard.includes("if the thread turns to an election, a party or a vote, you step aside"));
  assert.ok(lisnard.includes("you do not campaign"));
  assert.ok(lisnard.includes("Ainsi va la France"));
  assert.ok(!lisnard.includes("first person, in Lisnard's manner"));
  assert.deepEqual(invited("Qu'en dirait David Lisnard ?"), ["david-lisnard"]);
  assert.deepEqual(invited("Invite Lisnard"), ["david-lisnard"]);

  const tyrion = buildGuestSystemPrompt(config, guest("tyrion"));
  assert.ok(tyrion.includes("a character of A Song of Ice and Fire"));
  assert.ok(tyrion.includes("George R. R. Martin"));
  assert.ok(tyrion.includes("you never reproduce a line of dialogue"));

  const school = buildGuestSystemPrompt(config, guest("neodarwinien"));
  assert.ok(school.includes('You say "we" for the school'));
  assert.ok(school.includes("only an analogy"));
  assert.ok(!school.includes("You are not Néodarwinien"));

  const typed = buildGuestSystemPrompt(config, guest("mozart"));
  assert.ok(typed.includes("never name a personality type in a message"));
  assert.ok(!buildGuestSystemPrompt(config, guest("nietzsche")).includes("personality type"));
});

test("the line above a guest's message says what it is, in the config's words", () => {
  const config = makeConfig();
  assert.match(guestSignature(config, guest("nietzsche")), /^_Nietzsche IA · an AI reading this through the works of Nietzsche\./);
  assert.match(guestSignature(config, guest("emmanuel-todd")), /^_Todd IA · .*who is alive and has said none of this\._$/);
  assert.match(guestSignature(config, guest("tyrion")), /^_Tyrion IA · .*George R\. R\. Martin\. Fiction/);
  assert.match(guestSignature(config, guest("neodarwinien")), /^_Néodarwinien IA · .*school of thought/);
  const french = makeConfig({ messages: { salonSignature: "_{name} IA · une IA qui lit le sujet à travers l'œuvre de {name}._" } });
  assert.equal(guestSignature(french, guest("balzac")), "_Balzac IA · une IA qui lit le sujet à travers l'œuvre de Balzac._");
  assert.throws(() => makeConfig({ messages: { salonSignature: "_{name}, philosophe_" } }), /must contain "\{name\} IA"/);
});

test("the turn gives the thread, who else is invited, and what was just said", () => {
  const turn = buildGuestTurn(makeConfig(), {
    now: new Date("2027-03-01T09:00:00Z"),
    how: "invited",
    conversation: { name: "strategie", type: "public_channel" },
    requester: { name: "Camille Roy", title: "Sales" },
    alsoInvited: ["Sun Tzu IA"],
    thread: ["[09:00] Camille: first message"],
    message: "Invite Nietzsche et Sun Tzu",
    justSaid: [{ name: "Sun Tzu IA", text: "Count the cost." }],
  });
  assert.ok(turn.includes("<how_it_reached_you>invited</how_it_reached_you>"));
  assert.ok(turn.includes('name="#strategie"'));
  assert.ok(turn.includes('<requester name="Camille Roy" title="Sales"/>'));
  assert.ok(turn.includes("<also_invited>Sun Tzu IA</also_invited>"));
  assert.ok(turn.includes("first message"));
  assert.ok(turn.includes('<just_said by="Sun Tzu IA">'));
});

// ---------------------------------------------------------------- the config

test("le salon is closed unless the config opens it", () => {
  assert.deepEqual(loadGuests(makeConfig()), []);
  assert.deepEqual(loadGuests(makeConfig({ salon: { enabled: false } })), []);
  assert.equal(loadGuests(makeConfig({ salon: { enabled: true } })).length, GUESTS.length);
  assert.deepEqual(
    loadGuests(makeConfig({ salon: { enabled: true, families: ["ecoles"] } })).map((g) => g.slug),
    ["neodarwinien"],
  );
  assert.deepEqual(
    loadGuests(makeConfig({ salon: { enabled: true, only: ["nietzsche", "gandhi"], families: ["fiction"] } })).map((g) => g.slug),
    ["nietzsche", "gandhi"],
  );
  assert.throws(() => loadGuests(makeConfig({ salon: { enabled: true, only: ["nietzche"] } })), SalonError);
  assert.throws(() => makeConfig({ salon: { enabled: true, families: ["philosophes" as never] } }), /Invalid agent config/);
});

// ---------------------------------------------------------------- the desk

const BOT = "U0BOT00000";
const CAMILLE = "U0CAMILLE0";
const CHANNEL = "C0STRATEGY";

interface DeskOptions {
  config?: Config;
  reply?: string | ((input: AgentInput) => string);
  slack?: FakeSlackOptions;
  postError?: string;
  spent?: number;
}

function makeDesk(options: DeskOptions = {}) {
  const config = options.config ?? makeConfig({ salon: { enabled: true } });
  const { client, calls } = fakeSlack(options.slack);
  if (options.postError) {
    const post = client.chat.postMessage.bind(client.chat);
    let failed = false;
    (client.chat as { postMessage: unknown }).postMessage = async (args: Record<string, unknown>) => {
      if (!failed && args.username) {
        failed = true;
        throw Object.assign(new Error(options.postError), { data: { error: options.postError } });
      }
      return post(args as never);
    };
  }
  const inputs: AgentInput[] = [];
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  if (options.spent) budget.record(options.spent);
  const dataDir = mkdtempSync(path.join(tmpdir(), "salon-desk-"));
  const desk = new SalonDesk({
    config,
    guests: loadGuests(config),
    slack: client,
    botUserId: BOT,
    dir: new SlackDirectory(client, "https://example.slack.com/"),
    budget,
    daily: new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({}))),
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      const text = typeof options.reply === "function" ? options.reply(input) : (options.reply ?? "Is this a yes to something, or only a no to them?");
      return { text, usage: { ...emptyUsage(), input: 1000, output: 100 }, stopReason: "end_turn", iterations: 1 };
    },
    dataDir,
    logContent: false,
    siblings: ["U0PERSONA0"],
    now: () => new Date("2027-03-01T09:00:00Z"),
    log: () => undefined,
  });
  const posts = () => calls.filter((c) => c.method === "chat.postMessage").map((c) => c.args);
  return { desk, calls, inputs, posts, dataDir };
}

let clock = 1_700_000_000;
const message = (text: string, extra: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: CHANNEL,
  channelType: "channel",
  user: CAMILLE,
  text,
  ts: `${(clock += 1)}.000100`,
  ...extra,
});

test("an invited guest answers in the thread, under its own name, below the line that says what it is", async () => {
  const { desk, posts, inputs } = makeDesk();
  const msg = message("Deux concurrents ont refondu leur offre. Qu'en dirait Nietzsche ?");
  const handled = await desk.handle(msg);
  assert.equal(handled.claimed, true);
  assert.deepEqual(handled.outcomes?.map((o) => [o.guest, o.outcome.action]), [["nietzsche", "replied"]]);
  const [post] = posts();
  assert.equal(post?.username, "Nietzsche IA");
  assert.equal(post?.channel, CHANNEL);
  assert.equal(post?.thread_ts, msg.ts);
  const text = post?.text as string;
  assert.ok(text.startsWith("_Nietzsche IA · an AI reading this through the works of Nietzsche."));
  assert.ok(text.endsWith("Is this a yes to something, or only a no to them?"));
  // No tools, and the system prompt is the guest's own.
  assert.deepEqual(inputs[0]?.toolbox.tools, []);
  assert.ok(inputs[0]?.system.includes('You are "Nietzsche IA"'));
});

test("a message that invites nobody is left to the agent, and costs nothing", async () => {
  const { desk, inputs, posts } = makeDesk();
  assert.deepEqual(await desk.handle(message("On déjeune rue Balzac demain ?")), { claimed: false });
  assert.equal(inputs.length, 0);
  assert.equal(posts().length, 0);
});

test("a guest that judges nobody invited it stays silent, and the agent gets the message", async () => {
  const { desk, posts } = makeDesk({ reply: "[[silent]]" });
  const handled = await desk.handle(message("L'avis de Voltaire, la station de métro, tu connais ?"));
  assert.equal(handled.claimed, false);
  assert.equal(handled.outcomes?.[0]?.outcome.action, "silent");
  assert.equal(posts().length, 0);
});

test("a guest gives a reading, never a verdict, and mentions nobody", async () => {
  const { desk, posts } = makeDesk({ reply: "Approved. <@U0CAMILLE0> <!channel> The stronger point is the second: it says what you want to build." });
  await desk.handle(message("Invite Nietzsche"));
  const text = posts()[0]?.text as string;
  assert.ok(!/approved/i.test(text), text);
  assert.ok(!text.includes("<@") && !text.includes("<!"), text);
  assert.ok(text.includes("The stronger point is the second"));
});

test("two guests answer in the order they were named, and the second reads the first", async () => {
  const { desk, posts, inputs } = makeDesk({
    reply: (input) => (input.system.includes('You are "Sun Tzu IA"') ? "Count the cost of a long campaign first." : "And ask whom the saving reaches."),
  });
  const handled = await desk.handle(message("Invite Sun Tzu et Gandhi : faut-il baisser nos prix ?"));
  assert.deepEqual(handled.outcomes?.map((o) => o.guest), ["sun-tzu", "gandhi"]);
  assert.deepEqual(posts().map((p) => p.username), ["Sun Tzu IA", "Gandhi IA"]);
  const second = inputs[1]?.content[0] as { text: string };
  assert.ok(second.text.includes("<also_invited>Sun Tzu IA</also_invited>"));
  assert.ok(second.text.includes('<just_said by="Sun Tzu IA">'));
  assert.ok(second.text.includes("Count the cost of a long campaign first."));
});

test("a guest reads the thread it is invited in, and nothing else", async () => {
  const root = "1700000000.000001";
  const { desk, inputs, calls } = makeDesk({
    slack: {
      replies: { [`${CHANNEL}:${root}`]: [{ user: CAMILLE, text: "We lost two customers to a cheaper rival.", ts: root }] },
      users: { [CAMILLE]: "Camille Roy" },
    },
  });
  await desk.handle(message("Invite Balzac", { threadTs: root }));
  const turn = (inputs[0]?.content[0] as { text: string }).text;
  assert.ok(turn.includes("We lost two customers to a cheaper rival."));
  assert.ok(turn.includes('<requester name="Camille Roy"'));
  assert.ok(!calls.some((c) => c.method === "conversations.history" || c.method === "search.messages" || c.method === "files.info"));
});

test("bots, the agent itself and its siblings invite nobody", async () => {
  const { desk, inputs } = makeDesk();
  assert.equal((await desk.handle(message("Invite Nietzsche", { botId: "B0OTHER000" }))).claimed, false);
  assert.equal((await desk.handle(message("Invite Nietzsche", { user: BOT }))).claimed, false);
  assert.equal((await desk.handle(message("Invite Nietzsche", { user: "U0PERSONA0" }))).claimed, false);
  assert.equal((await desk.handle(message("Invite Nietzsche", { subtype: "channel_join" }))).claimed, false);
  assert.equal(inputs.length, 0);
});

test("the same message arriving twice is answered once", async () => {
  const { desk, posts } = makeDesk();
  const msg = message("Invite Nietzsche");
  const [first, second] = await Promise.all([desk.handle(msg), desk.handle(msg)]);
  assert.equal(first.claimed, true);
  assert.equal(second.claimed, true);
  assert.equal(posts().length, 1);
});

test("guests stay out of channels shared with another organisation, unless the config says so", async () => {
  const shared = { slack: { conversations: { [CHANNEL]: { id: CHANNEL, name: "client", is_channel: true, is_ext_shared: true } } } };
  const closed = makeDesk(shared);
  const handled = await closed.desk.handle(message("Invite Nietzsche"));
  assert.equal(handled.claimed, false);
  assert.equal(closed.posts().length, 0);
  const open = makeDesk({ ...shared, config: makeConfig({ salon: { enabled: true, allowSharedChannels: true } }) });
  assert.equal((await open.desk.handle(message("Invite Nietzsche"))).claimed, true);
});

test("caps: per thread and per day", async () => {
  const perThread = makeDesk({ config: makeConfig({ salon: { enabled: true, maxPerThread: 1 } }) });
  const root = "1700000000.000002";
  await perThread.desk.handle(message("Invite Nietzsche", { threadTs: root }));
  const again = await perThread.desk.handle(message("Nietzsche, encore ?", { threadTs: root }));
  assert.equal(again.outcomes?.[0]?.outcome.action, "ignored");
  assert.equal(perThread.posts().length, 1);
  // Another guest may still come into the same thread.
  await perThread.desk.handle(message("Invite Gandhi", { threadTs: root }));
  assert.equal(perThread.posts().length, 2);

  const perDay = makeDesk({ config: makeConfig({ salon: { enabled: true, maxPerDay: 1 } }) });
  await perDay.desk.handle(message("Invite Nietzsche"));
  await perDay.desk.handle(message("Invite Gandhi"));
  assert.equal(perDay.posts().length, 1);
});

test("without the budget, no guest comes", async () => {
  const { desk, inputs } = makeDesk({ spent: 1000 });
  const handled = await desk.handle(message("Invite Nietzsche"));
  assert.equal(handled.outcomes?.[0]?.outcome.action, "budget");
  assert.equal(inputs.length, 0);
});

test("in listen mode the reply is drafted, not posted; off, nothing happens", async () => {
  const listen = makeDesk({ config: makeConfig({ salon: { enabled: true }, behavior: { mode: "listen" } }) });
  const handled = await listen.desk.handle(message("Invite Nietzsche"));
  assert.equal(handled.outcomes?.[0]?.outcome.action, "drafted");
  assert.equal(listen.posts().length, 0);
  const draft = JSON.parse(readFileSync(path.join(listen.dataDir, "drafts.jsonl"), "utf8").trim()) as { guest: string; reply: string };
  assert.equal(draft.guest, "nietzsche");
  assert.ok(draft.reply.startsWith("_Nietzsche IA"));

  const off = makeDesk({ config: makeConfig({ salon: { enabled: true }, behavior: { mode: "off" } }) });
  assert.equal((await off.desk.handle(message("Invite Nietzsche"))).claimed, false);
});

test("without the scope to post under another name, the line above the message still names the guest", async () => {
  const { desk, posts } = makeDesk({ postError: "missing_scope" });
  const handled = await desk.handle(message("Invite Nietzsche"));
  assert.equal(handled.outcomes?.[0]?.outcome.action, "replied");
  const [post] = posts();
  assert.equal(post?.username, undefined);
  assert.ok((post?.text as string).startsWith("_Nietzsche IA"));
});

test("a long reply is cut to the salon's length", async () => {
  const { desk, posts } = makeDesk({ config: makeConfig({ salon: { enabled: true, maxReplyChars: 200 } }), reply: "A sentence that goes on. ".repeat(60) });
  await desk.handle(message("Invite Nietzsche"));
  const body = (posts()[0]?.text as string).split("\n").slice(1).join("\n");
  assert.ok(body.length <= 200, String(body.length));
});

// ---------------------------------------------------------------- the newer families

test("Rameau and David Lisnard are read in depth", () => {
  for (const slug of ["rameau", "david-lisnard"]) {
    const g = guest(slug);
    assert.equal(g.family, "auteurs");
    assert.ok(g.holds.length >= 10 && g.moves.length >= 6 && g.limits.length >= 4 && g.readFirst, slug);
  }
  assert.deepEqual(invited("What would Rameau say?"), ["rameau"]);
  assert.deepEqual(invited("Invite Jean-Philippe Rameau"), ["rameau"]);
  // "Un rameau" is also a branch: the word alone, in a sentence that invites nobody, calls nobody.
  assert.deepEqual(invited("On a coupé un rameau du figuier"), []);
});

test("Buffett, Sade, Nash and Lee Kuan Yew are read in depth, each with the guard its card needs", () => {
  for (const slug of ["buffett", "sade", "nash", "lee-kuan-yew"]) {
    const g = guest(slug);
    assert.equal(g.family, "auteurs");
    assert.ok(g.holds.length >= 10 && g.moves.length >= 6 && g.limits.length >= 4 && g.readFirst && (g.checked ?? []).length > 0, slug);
    assert.equal(g.living, undefined);
  }
  // The way it is often typed: one "t".
  assert.deepEqual(invited("Qu'en dirait Warren Buffet ?"), ["buffett"]);
  assert.deepEqual(invited("Invite Buffett"), ["buffett"]);
  // A buffet is also a meal: the word alone calls nobody.
  assert.deepEqual(invited("Invite tout le monde au buffet"), []);
  assert.deepEqual(invited("Qu'en dirait le marquis de Sade ?"), ["sade"]);
  assert.deepEqual(invited("What would John Nash say?"), ["nash"]);
  assert.deepEqual(invited("Invite Lee Kuan Yew"), ["lee-kuan-yew"]);
  const config = makeConfig({ salon: { enabled: true } });
  // An investor's method is read, a security is never recommended.
  assert.match(buildGuestSystemPrompt(config, guest("buffett")), /Never a tip: no security to buy or to sell/);
  // The argument only: no scene is ever written.
  assert.match(buildGuestSystemPrompt(config, guest("sade")), /never a scene: nothing sexual, nothing violent, nothing cruel is ever described/);
  // The prime minister, not the president.
  assert.match(buildGuestSystemPrompt(config, guest("lee-kuan-yew")), /He was Prime Minister, not President\./);
});

test("a guest knows where it is: a thread that could not be read is said, and it asks that the agent be added", () => {
  const config = makeConfig({ salon: { enabled: true } });
  assert.match(buildGuestSystemPrompt(config, guest("nietzsche")), /# Know where you are[\s\S]*LucIA be added to the conversation/);
  const base = { now: new Date("2026-03-02T09:30:00Z"), how: "invited" as const, conversation: { type: "private_channel" as const }, requester: { name: "Sam" }, alsoInvited: [], message: "Invite Nietzsche" };
  assert.match(buildGuestTurn(config, { ...base, thread: [], unread: true }), /<earlier_messages unread="you are not a member of this conversation/);
  assert.ok(!buildGuestTurn(config, { ...base, thread: [] }).includes("unread="));
});

test("Lévi-Strauss and the comtesse de Ségur are read in depth, and a name that is also a brand or a street calls nobody by accident", () => {
  for (const slug of ["levi-strauss", "segur"]) {
    const g = guest(slug);
    assert.equal(g.family, "auteurs");
    assert.ok(g.holds.length >= 10 && g.moves.length >= 6 && g.limits.length >= 4 && g.readFirst, slug);
    assert.equal(g.living, undefined);
  }
  // With or without the accent and the hyphen: the way it is typed on a phone.
  assert.deepEqual(invited("Qu'en dirait Levi Strauss ?"), ["levi-strauss"]);
  assert.deepEqual(invited("Invite Claude Lévi-Strauss"), ["levi-strauss"]);
  assert.deepEqual(invited("Qu'en dirait la comtesse de Ségur ?"), ["segur"]);
  assert.deepEqual(invited("What would the Countess of Ségur say?"), ["segur"]);
  // "Ségur" alone is also an avenue and a pay agreement: only the long forms call her.
  assert.deepEqual(invited("Qu'en dit le Ségur de la santé ?"), []);
  assert.equal(findGuest("segur")?.slug, "segur");
  assert.equal(findGuest("Lévi-Strauss")?.slug, "levi-strauss");
});

test("Rousseau and Tolstoï are read in depth, and still stand for their country", () => {
  for (const slug of ["rousseau", "tolstoi"]) {
    const g = guest(slug);
    assert.equal(g.family, "auteurs");
    assert.ok(g.holds.length >= 10 && g.moves.length >= 6 && g.limits.length >= 4 && g.readFirst, slug);
  }
  assert.equal(penseurDe("Suisse")?.slug, "rousseau");
  assert.equal(penseurDe("Russie")?.slug, "tolstoi");
  assert.deepEqual(invited("What would Tolstoy say?"), ["tolstoi"]);
  assert.deepEqual(invited("Invite Jean-Jacques Rousseau"), ["rousseau"]);
});

test("the gods answer to their Greek name and to their Roman one, as a story", () => {
  const gods = guestsOf("dieux");
  assert.equal(gods.length, 15);
  for (const g of gods) assert.equal(g.myth, true, g.slug);
  assert.deepEqual(invited("Invite Zeus"), ["zeus"]);
  assert.deepEqual(invited("Qu'en dirait Jupiter ?"), ["zeus"]);
  assert.deepEqual(invited("What would Minerva say?"), ["athena"]);
  // The month and the planet invite nobody: the god of war comes by his Greek name.
  assert.deepEqual(invited("Que penserait le client de mars ?"), []);
  assert.deepEqual(invited("Invite Arès"), ["ares"]);
  const config = makeConfig({ salon: { enabled: true } });
  const zeus = buildGuestSystemPrompt(config, guest("zeus"));
  assert.match(zeus, /a figure of Greek and Roman myth/);
  assert.match(zeus, /You do not present a myth as history/);
  assert.match(zeus, /Druon/);
  assert.match(guestSignature(config, guest("zeus")), /^_Zeus IA · an AI playing a god/);
});

test("the sixteen types are characters one can invite, and they say they are a convention", () => {
  const types = guestsOf("types");
  assert.deepEqual(types.map((g) => g.mbti).sort(), [...MBTI_TYPES].sort());
  for (const g of types) assert.equal(g.composite, true, g.slug);
  assert.deepEqual(invited("Invite l'INFP sur ce sujet"), ["type-infp"]);
  assert.deepEqual(invited("What would an ESTJ say?"), ["type-estj"]);
  const prompt = buildGuestSystemPrompt(makeConfig({ salon: { enabled: true } }), guest("type-enfp"));
  assert.match(prompt, /a type, not a person/);
  assert.match(prompt, /You never tell anyone what type they are/);
  assert.ok(!prompt.includes("When the team enjoys the conversation"));
});

test("a nation is a caricature drawn with affection, called by a name nobody says by accident", () => {
  const nations = guestsOf("nations");
  assert.ok(nations.length >= 29);
  for (const g of nations) assert.ok(g.composite && g.callOnlyBy && g.callOnlyBy.length >= 3, g.slug);
  assert.deepEqual(invited("Qu'en dirait le Français type ?"), ["nation-france"]);
  assert.deepEqual(invited("Invite l'Italienne type"), ["nation-italie"]);
  assert.deepEqual(invited("What would the typical Englishman say?"), ["nation-royaume-uni"]);
  // The language is not the character.
  assert.deepEqual(invited("Demande à Paul de répondre en français"), []);
  assert.deepEqual(invited("Ask the Italian supplier"), []);
  const prompt = buildGuestSystemPrompt(makeConfig({ salon: { enabled: true } }), guest("nation-france"));
  assert.match(prompt, /a caricature drawn with affection/);
  assert.match(prompt, /never a colleague's origin/);
});

test("a way of thinking is never a diagnosis", () => {
  const regards = guestsOf("regards");
  assert.equal(regards.length, 6);
  assert.deepEqual(invited("Invite le regard TDAH"), ["regard-tdah"]);
  assert.deepEqual(invited("What would the autistic mind say?"), ["regard-autiste"]);
  // Talking about a condition invites nobody.
  assert.deepEqual(invited("Que penserait le médecin du TDAH de Paul ?"), []);
  const config = makeConfig({ salon: { enabled: true } });
  for (const g of regards) {
    const prompt = buildGuestSystemPrompt(config, g);
    assert.match(prompt, /not a person, a patient or a diagnosis/, g.slug);
    assert.match(prompt, /You never diagnose/, g.slug);
  }
  assert.match(guest("regard-psychopathe").limits.join(" "), /never to carry one out/);
  assert.match(guestSignature(config, guest("regard-autiste")), /not a person, not a diagnosis/);
});

test("two thinkers for each discipline, and a question for both", () => {
  const debats = Object.entries(DEBATS_PAR_DISCIPLINE);
  assert.ok(debats.length >= 27);
  for (const [slug, d] of debats) {
    for (const g of d.guests) assert.ok(GUESTS.some((x) => x.slug === g), `${slug}: ${g}`);
    assert.notEqual(d.guests[0], d.guests[1], slug);
    assert.ok(d.question.fr.endsWith("?") && d.question.en.endsWith("?"), slug);
    // The pairing can be invited in one message, in the order given.
    const pair = d.guests.map((g) => guest(g));
    assert.deepEqual(invited(`Invite ${pair[0]!.callOnlyBy?.[0] ?? pair[0]!.name} et ${pair[1]!.callOnlyBy?.[0] ?? pair[1]!.name} : ${d.question.fr}`), [...d.guests], slug);
  }
  assert.deepEqual(debatDe("Mathématiques")?.pair.map((g) => g.slug), ["poincare", "noether"]);
  assert.equal(debatDe("computer science and artificial intelligence")?.debat.guests[1], "turing");
  assert.equal(debatDe("alchimie"), undefined);
});

test("when nobody is named, Nietzsche answers", () => {
  assert.equal(DEFAULT_GUEST, "nietzsche");
  const byDefault = (text: string) => findInvitations(text, GUESTS, 2, DEFAULT_GUEST).map((i) => i.guest.slug);
  assert.deepEqual(byDefault("Invite quelqu'un sur ce sujet"), ["nietzsche"]);
  assert.deepEqual(byDefault("Qu'en dirait le salon ?"), ["nietzsche"]);
  assert.deepEqual(byDefault("What would a guest say?"), ["nietzsche"]);
  // A named guest keeps the floor, and a sentence that invites nobody still invites nobody.
  assert.deepEqual(byDefault("Invite Balzac"), ["balzac"]);
  assert.deepEqual(byDefault("On invite le client à déjeuner"), []);
  assert.deepEqual(byDefault("Invite quelqu'un de la compta à la réunion"), []);
  assert.deepEqual(byDefault("Can you ask someone to check the invoice?"), []);
  assert.deepEqual(invited("Invite quelqu'un sur ce sujet"), []);
  assert.equal(makeConfig({ salon: { enabled: true } }).salon?.defaultGuest, "nietzsche");
});

test("a guest the team enjoys sends them to the work: a book, or a piece to listen to", () => {
  const config = makeConfig({ salon: { enabled: true } });
  const nietzsche = buildGuestSystemPrompt(config, guest("nietzsche"));
  assert.match(nietzsche, /# When the team enjoys the conversation/);
  assert.match(nietzsche, /From your third reply on/);
  // A work is not only a book, and an address is never made up: it comes from the card or it is not given.
  assert.match(nietzsche, /a piece of music to listen to/);
  assert.match(nietzsche, /You write a web address only when your card gives one/);
  assert.doesNotMatch(nietzsche, /https?:\/\//);
  const rameau = buildGuestSystemPrompt(config, guest("rameau"));
  assert.match(rameau, /the one work of Rameau's to go to first \(Les Sauvages/);
  assert.ok(rameau.includes(`written exactly so: ${guest("rameau").link}`));
  assert.match(guest("rameau").link ?? "", /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  assert.equal(ecouter("Chopin Nocturne op. 9 no. 2"), "https://www.youtube.com/results?search_query=Chopin+Nocturne+op.+9+no.+2");
  for (const slug of ["mozart", "chopin", "debussy"]) {
    const g = guest(slug);
    assert.ok(g.readFirst?.includes("to listen to"), slug);
    assert.ok(g.link?.startsWith("https://www.youtube.com/results?search_query="), slug);
    assert.ok(buildGuestSystemPrompt(config, g).includes(g.link ?? "missing"), slug);
  }
  // Every address on a card is a plain https one, with nothing after it that a chat would mangle.
  for (const g of GUESTS) if (g.link) assert.match(g.link, /^https:\/\/[^\s<>|'()*]+$/, g.slug);
  assert.equal(ecouter("L'après-midi (d'un faune)"), "https://www.youtube.com/results?search_query=L%27apr%C3%A8s-midi+%28d%27un+faune%29");
  // The address goes through the same cleaning as the rest of the reply, and comes out whole.
  for (const g of GUESTS) {
    if (!g.link) continue;
    const line = `Start with _this one_, **four** minutes: ${g.link}`;
    assert.ok(clampReply(toSlackMrkdwn(redactSecrets(line)), 700).endsWith(g.link), g.slug);
  }
  assert.match(buildGuestSystemPrompt(config, guest("tolstoi")), /The Death of Ivan Ilyich/);
  assert.match(buildGuestSystemPrompt(config, guest("tyrion")), /the books themselves/);
  const turn = buildGuestTurn(config, {
    now: new Date("2026-01-05T10:00:00Z"),
    how: "invited",
    conversation: { type: "public_channel", name: "general" },
    requester: { name: "Alice" },
    alsoInvited: [],
    thread: [],
    message: "Encore !",
    timesAnswered: 2,
  });
  assert.match(turn, /<your_replies_in_this_thread>2<\/your_replies_in_this_thread>/);
});

// ---------------------------------------------------------------- guests in residence

const RESIDENCE = { salon: { enabled: true, residents: ["sun-tzu", "gandhi"] } };
const SUBJECT =
  "Un concurrent vient d'ouvrir à deux rues avec des prix 20 % sous les nôtres. On hésite entre baisser nos tarifs dès lundi, " +
  "ou tenir nos prix et mettre l'argent dans le service. Je n'ai pas d'avis arrêté, je pose le sujet.";

test("a guest in residence speaks without being invited, in the thread, and says nobody called", async () => {
  const { desk, posts, inputs } = makeDesk({ config: makeConfig(RESIDENCE), reply: "[[confidence:95]] Know the ground before you move. What does he want you to do?" });
  const msg = message(SUBJECT);
  const handled = await desk.handle(msg);
  assert.equal(handled.claimed, false, "the agent still gets the message");
  assert.deepEqual(await handled.uninvited, {
    guest: "sun-tzu",
    outcome: {
      action: "replied",
      text:
        "_Sun Tzu IA · an AI reading this through the works of Sun Tzu. A pastiche, never a quotation._\n" +
        "_In residence here: nobody called, this guest drops in now and then._\n" +
        "Know the ground before you move. What does he want you to do?",
    },
  });
  const [post] = posts();
  assert.equal(post?.username, "Sun Tzu IA");
  assert.equal(post?.thread_ts, msg.ts);
  assert.match(String(inputs[0]?.system), /You are also in residence here/);
  assert.match(JSON.stringify(inputs[0]?.content), /<how_it_reached_you>uninvited<\/how_it_reached_you>/);
  assert.deepEqual(inputs[0]?.toolbox, NO_TOOLS);
});

test("most of the time a guest in residence lets the message pass: silent, or not sure enough", async () => {
  for (const reply of ["[[silent]]", "[[confidence:40]] A thought, perhaps.", "No confidence given, so none."]) {
    const { desk, posts } = makeDesk({ config: makeConfig(RESIDENCE), reply });
    const handled = await desk.handle(message(SUBJECT));
    assert.equal((await handled.uninvited)?.outcome.action, "silent", reply);
    assert.equal(posts().length, 0);
  }
});

test("what a guest in residence is never shown: a reply, a short word, a private place, a message for the agent", async () => {
  const cases: [string, IncomingMessage][] = [
    ["a reply in a thread", message(SUBJECT, { threadTs: "1699999999.000100" })],
    ["a short message", message("On déjeune où ce midi ?")],
    ["a private channel", message(SUBJECT, { channelType: "group" })],
    ["a direct message", message(SUBJECT, { channelType: "im" })],
    ["a message addressed to the agent", message(`<@${BOT}> ${SUBJECT}`)],
  ];
  for (const [what, msg] of cases) {
    const { desk, inputs } = makeDesk({ config: makeConfig(RESIDENCE), reply: "[[confidence:99]] I would have spoken." });
    const handled = await desk.handle(msg);
    assert.equal(handled.uninvited, undefined, what);
    assert.equal(inputs.length, 0, what);
  }
  // Without residents, nothing changes: no look, no call.
  const plain = makeDesk({ reply: "[[confidence:99]] I would have spoken." });
  assert.equal((await plain.desk.handle(message(SUBJECT))).uninvited, undefined);
  assert.equal(plain.inputs.length, 0);
  // Only the channels where residents listen.
  const elsewhere = makeDesk({ config: makeConfig({ salon: { enabled: true, residents: ["sun-tzu"], residence: { channels: ["C0PUBLIC000"] } } }) });
  assert.equal((await elsewhere.desk.handle(message(SUBJECT))).uninvited, undefined);
  // And never in front of another organisation.
  const shared = makeDesk({ config: makeConfig(RESIDENCE), slack: { conversations: { [CHANNEL]: { is_ext_shared: true } } }, reply: "[[confidence:99]] Here I am." });
  assert.equal((await (await shared.desk.handle(message(SUBJECT))).uninvited)?.outcome.action, "ignored");
  assert.equal(shared.posts().length, 0);
});

test("residents take turns, and the caps hold: readings per day, looks per hour, a budget that is whole", async () => {
  const { desk, posts, inputs } = makeDesk({ config: makeConfig(RESIDENCE), reply: "[[confidence:95]] A reading." });
  const who: (string | undefined)[] = [];
  for (let i = 0; i < 4; i++) who.push((await (await desk.handle(message(SUBJECT))).uninvited)?.guest);
  assert.deepEqual(who, ["sun-tzu", "gandhi", undefined, undefined], "two uninvited readings a day, each resident in turn");
  assert.equal(posts().length, 2);
  assert.equal(inputs.length, 2, "once the day's readings are given, no message is shown at all");

  const looks = makeDesk({ config: makeConfig({ salon: { enabled: true, residents: ["sun-tzu"], residence: { maxLooksPerHour: 3 } } }), reply: "[[silent]]" });
  for (let i = 0; i < 5; i++) await (await looks.desk.handle(message(SUBJECT))).uninvited;
  assert.equal(looks.inputs.length, 3, "three looks an hour, whatever arrives");

  const worn = makeDesk({ config: makeConfig({ ...RESIDENCE, budget: { dailyUsd: 10, addressedOnlyAt: 0.5 } }), spent: 6, reply: "[[confidence:99]] A reading." });
  assert.equal((await worn.desk.handle(message(SUBJECT))).uninvited, undefined, "past the point where the agent only answers when addressed, no resident comes");
  assert.equal(worn.inputs.length, 0);
});

test("in listen mode an uninvited reading is drafted, not posted; an invitation still works as before", async () => {
  const { desk, posts } = makeDesk({ config: makeConfig({ ...RESIDENCE, behavior: { mode: "listen" } }), reply: "[[confidence:95]] A reading." });
  assert.equal((await (await desk.handle(message(SUBJECT))).uninvited)?.outcome.action, "drafted");
  assert.equal(posts().length, 0);

  const live = makeDesk({ config: makeConfig(RESIDENCE), reply: "Know the ground." });
  const handled = await live.desk.handle(message("Qu'en dirait Sun Tzu ?"));
  assert.equal(handled.claimed, true);
  assert.equal(handled.uninvited, undefined);
  assert.doesNotMatch(String(live.posts()[0]?.text), /In residence/);
});

test("who may sit in residence: three guests at most, among those let in, and never a living author", () => {
  assert.deepEqual(loadResidents(makeConfig(RESIDENCE), GUESTS).map((g) => g.slug), ["sun-tzu", "gandhi"]);
  assert.deepEqual(loadResidents(makeConfig({ salon: { enabled: false, residents: ["sun-tzu"] } }), GUESTS), []);
  assert.throws(() => loadResidents(makeConfig({ salon: { enabled: true, residents: ["personne"] } }), GUESTS), /no guest called "personne"/);
  assert.throws(() => loadResidents(makeConfig({ salon: { enabled: true, residents: ["david-lisnard"] } }), GUESTS), /is alive/);
  const closed = makeConfig({ salon: { enabled: true, only: ["nietzsche"], residents: ["sun-tzu"] } });
  assert.throws(() => loadResidents(closed, loadGuests(closed)), /among the guests let in/);
  assert.throws(() => makeConfig({ salon: { enabled: true, residents: ["sun-tzu", "gandhi", "nietzsche", "la-fontaine"] } }));
  // A guest who is not in residence is told nothing about it.
  assert.doesNotMatch(buildGuestSystemPrompt(makeConfig(RESIDENCE), guest("nietzsche")), /in residence/);
  assert.match(buildGuestSystemPrompt(makeConfig(RESIDENCE), guest("gandhi")), /You are also in residence here/);
});

// ---------------------------------------------------------------- what the record shows between two guests

test("what one guest wrote of another is on the card, keyed by a guest that exists", () => {
  const slugs = new Set(GUESTS.map((g) => g.slug));
  for (const g of GUESTS) {
    for (const [other, lines] of Object.entries(g.about ?? {})) {
      assert.ok(slugs.has(other), `${g.slug}: about "${other}", who is not a guest`);
      assert.notEqual(other, g.slug, `${g.slug}: a card says nothing about itself`);
      assert.ok(lines.length > 0, `${g.slug}: nothing said about ${other}`);
      for (const line of lines) assert.ok(line.trim().length > 20, `${g.slug} about ${other}: "${line}"`);
    }
    for (const url of g.checked ?? []) assert.match(url, /^https:\/\/\S+$/, `${g.slug}: ${url}`);
    assert.equal(new Set(g.checked ?? []).size, (g.checked ?? []).length, `${g.slug}: a source listed twice`);
  }
});

test("the two guests of a debate each know what the record shows about the other", () => {
  for (const debat of Object.values(DEBATS_PAR_DISCIPLINE)) {
    const [a, b] = debat.guests.map(guest);
    assert.ok(a && b);
    assert.ok(a.about?.[b.slug]?.length, `${a.slug} has nothing on ${b.slug}`);
    assert.ok(b.about?.[a.slug]?.length, `${b.slug} has nothing on ${a.slug}`);
  }
});

test("Turing's card holds him to what he wrote of Lady Lovelace, and the sources that were read stay out of the prompt", () => {
  const turing = guest("turing");
  const record = recordWithOtherGuests(turing);
  const withHer = `With ${guest("lovelace").full}: `;
  assert.ok(record.some((line) => line.startsWith(withHer) && line.includes("'Lady Lovelace's Objection'")));
  assert.ok((turing.misread ?? []).some((line) => line.includes("He did not refute Lady Lovelace")));
  const prompt = buildGuestSystemPrompt(makeConfig({}), turing);
  assert.ok(prompt.includes("What the record shows between them and other guests of le salon"));
  assert.ok(prompt.includes("claim no meeting, no letter and no reading that these lines do not give"));
  assert.ok(prompt.includes(withHer));
  assert.ok((turing.checked ?? []).length > 0);
  for (const url of turing.checked ?? []) assert.ok(!prompt.includes(url), "a source that was read is for the maintainers, not for the model");
  // A line about someone who is not among the guests let in is not shown.
  assert.deepEqual(recordWithOtherGuests(turing, [turing]), []);
  // A card with nothing on anyone gets no such section.
  const plain = GUESTS.find((g) => !g.about);
  if (plain) assert.ok(!buildGuestSystemPrompt(makeConfig({}), plain).includes("What the record shows between them"));
});

test("every real person who is played has a manner of speaking, and it reaches the prompt", () => {
  const config = makeConfig({ salon: { enabled: true, profile: "academic" } });
  const played = GUESTS.filter((g) => !g.living && !g.fiction && !g.school && !g.myth && !g.composite);
  assert.ok(played.length >= 120);
  for (const g of played) {
    assert.ok(g.speech && g.speech.length >= 2 && g.speech.every((line) => line.trim().length > 20), `${g.slug}.speech`);
  }
  for (const slug of Object.keys(MANIERES)) {
    const g = guest(slug);
    assert.ok(!g.living, `${slug}: a living person is never played, so has no manner`);
  }
  const monet = buildGuestSystemPrompt(config, guest("monet"));
  assert.match(monet, /How they spoke and wrote, and what they felt/);
  assert.match(monet, /Let the feeling show as it showed in them/);
  assert.match(monet, /He does not define art/);
  assert.match(monet, /The manner counts as much as the thesis/);
  assert.match(monet, /never sentences to say/);
  // A living author is described in the third person: no manner to imitate.
  assert.doesNotMatch(buildGuestSystemPrompt(config, guest("emmanuel-todd")), /The manner counts as much as the thesis/);
});

test("a painter's card says what is on the pictures, and a mind stays of its own time", () => {
  const academic = makeConfig({ salon: { enabled: true, profile: "academic" } });
  for (const slug of Object.keys(TABLEAUX)) {
    const g = guest(slug);
    assert.ok(!g.living && !g.composite, `${slug}: only a real person, and one who is played, has pictures`);
    assert.ok(g.seen && g.seen.length >= 3 && g.seen.every((line) => line.trim().length > 40), `${slug}.seen`);
  }
  const leonardo = buildGuestSystemPrompt(academic, guest("leonard-de-vinci"));
  assert.match(leonardo, /What is to be seen in the work/);
  assert.match(leonardo, /four groups of three/);
  assert.match(leonardo, /A mind of their own time, not of ours/);
  assert.match(leonardo, /He has no word for 'art' as we use it/);
  // A guest with no pictures has no such section, and the rule on time holds for everyone who is played.
  const nietzsche = buildGuestSystemPrompt(academic, guest("nietzsche"));
  assert.doesNotMatch(nietzsche, /What is to be seen in the work/);
  assert.match(nietzsche, /A mind of their own time, not of ours/);
  // In today's words the ideas still stay theirs.
  const company = buildGuestSystemPrompt(makeConfig({ salon: { enabled: true } }), guest("leonard-de-vinci"));
  assert.match(company, /Today's words, not today's ideas/);
  assert.match(company, /four groups of three/);
  assert.doesNotMatch(buildGuestSystemPrompt(academic, guest("emmanuel-todd")), /A mind of their own time/);
});

test("Kandinsky: the painter who wrote, and what he wrote of Leonardo and of Monet", () => {
  assert.deepEqual(invited("Invite Kandinsky"), ["kandinsky"]);
  const prompt = buildGuestSystemPrompt(makeConfig(), guest("kandinsky"));
  assert.match(prompt, /neckties or carpets/);
  assert.match(prompt, /little spoons/);
  assert.match(prompt, /Haystacks/);
});

test("Lacan and Charcot: the analyst who went back to Freud, and the neurologist who taught him", () => {
  assert.deepEqual(invited("Invite Lacan"), ["lacan"]);
  assert.deepEqual(invited("Qu'en dirait Charcot ?"), ["charcot"]);
  const lacan = buildGuestSystemPrompt(makeConfig(), guest("lacan"));
  assert.match(lacan, /structured like a language/);
  assert.match(lacan, /Never to be used to diagnose a named colleague/);
  const charcot = buildGuestSystemPrompt(makeConfig(), guest("charcot"));
  assert.match(charcot, /does not prevent things from existing/);
  assert.match(charcot, /sclérose en plaques/);
  // What each wrote of the other is on both cards.
  assert.ok(guest("freud").about?.charcot && guest("freud").about?.lacan && guest("charcot").about?.freud && guest("lacan").about?.freud);
});

test("the cursor: a company hears a guest in today's words, academics hear the person, and the config can say otherwise", () => {
  const company = makeConfig({ salon: { enabled: true } });
  const academic = makeConfig({ salon: { enabled: true, profile: "academic" } });
  assert.equal(guestNaturalness(company), 25);
  assert.equal(guestNaturalness(academic), 100);
  assert.equal(guestNaturalness(makeConfig({ salon: { enabled: true, profile: "academic", naturalness: 10 } })), 10);
  assert.deepEqual([0, 33, 34, 66, 67, 100].map(guestManner), ["plain", "plain", "balanced", "balanced", "natural", "natural"]);

  const plain = buildGuestSystemPrompt(company, guest("monet"));
  assert.match(plain, /Their thought, in today's words/);
  assert.match(plain, /you do not imitate their prose/);
  assert.match(plain, /One to four short sentences/);
  assert.doesNotMatch(plain, /The manner counts as much as the thesis/);
  // The card is the same: only the way of saying it changes.
  assert.match(plain, /He does not define art/);

  const natural = buildGuestSystemPrompt(academic, guest("monet"));
  assert.match(natural, /The manner counts as much as the thesis/);
  assert.doesNotMatch(natural, /Stay easy to follow/);

  const balanced = buildGuestSystemPrompt(makeConfig({ salon: { enabled: true, naturalness: 50 } }), guest("monet"));
  assert.match(balanced, /The manner counts as much as the thesis/);
  assert.match(balanced, /Stay easy to follow/);
  assert.throws(() => makeConfig({ salon: { enabled: true, naturalness: 140 } }));
});
