import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { WebClient } from "@slack/web-api";
import { parse as parseYaml } from "yaml";
import type { AgentInput, AgentResult } from "../src/agent.js";
import { Budget, emptyUsage } from "../src/budget.js";
import { parseConfig, renameFormerKeys, type Config } from "../src/config.js";
import { DailyCap } from "../src/humanize.js";
import { isPrivate, lintProfessional, maskContacts } from "../src/privacy.js";
import { TEAM_PRINCIPLE } from "../src/principle.js";
import type { IncomingMessage } from "../src/router.js";
import {
  awayUntil,
  buildFantomeSystemPrompt,
  collectOwnMessages,
  dayIn,
  distillFantome,
  lintFantome,
  loadFantomeCard,
  loadFantomes,
  parseFantomeCard,
  professionalOnly,
  FantomeDesk,
  FantomeError,
  fantomeSignature,
  fantomeState,
  sharedSchema,
  type HandoverItem,
  type FantomeCard,
} from "../src/fantome.js";
import { SlackDirectory } from "../src/slack.js";
import { MemoryStore } from "../src/store.js";
import { fakeSlack, fakeToken, makeConfig, type FakeSlackOptions } from "./helpers.js";

const EXAMPLE = path.join(import.meta.dirname, "..", "examples", "fantome.example.json");
const card = loadFantomeCard(EXAMPLE);
const fresh = (): FantomeCard => structuredClone(card);

const BOT = "UBOTMAIN001";
const JULIA = "UMEMBER0001";
const FOUNDER = "UFOUNDER001";
const ASKER = "UHUMAN00001";
const PUBLIC = "CPUBLIC0001";
const SHARED = "CSHARED0001";
const IN_AUGUST = new Date("2027-08-10T09:00:00Z");
const IN_SEPTEMBER = new Date("2027-09-01T09:00:00Z");

// ---------------------------------------------------------------- the company decides when

test("by default a founder's fantôme is always on, a member's only during their leave", () => {
  const config = makeConfig({ fantomes: { members: [{ user: JULIA, file: EXAMPLE }] } });
  assert.deepEqual(config.fantomes!.activation, { founders: "always", members: "away" });
  assert.equal(config.fantomes!.members[0]!.role, "member");
  assert.equal(makeConfig().fantomes, undefined, "no fantôme unless the config declares one");
});

test("a member's fantôme may speak inside the leave dates, both days included, and not outside", () => {
  const policy = { founders: "always", members: "away" } as const;
  const member = { user: JULIA, role: "member" as const, file: "x", away: [{ from: "2027-08-02", to: "2027-08-20" }] };
  const at = (day: string) => fantomeState(member, policy, new Date(`${day}T12:00:00Z`), "UTC");
  assert.deepEqual(at("2027-08-01"), { rule: "away", away: false, active: false });
  assert.deepEqual(at("2027-08-02"), { rule: "away", away: true, active: true, until: "2027-08-20" });
  assert.deepEqual(at("2027-08-20"), { rule: "away", away: true, active: true, until: "2027-08-20" });
  assert.deepEqual(at("2027-08-21"), { rule: "away", away: false, active: false });
});

test("a founder's fantôme may speak at any time, and the company can change either rule", () => {
  const founder = { user: FOUNDER, role: "founder" as const, file: "x", away: [] };
  assert.equal(fantomeState(founder, { founders: "always", members: "away" }, IN_AUGUST, "UTC").active, true);
  assert.equal(fantomeState(founder, { founders: "away", members: "away" }, IN_AUGUST, "UTC").active, false);
  assert.equal(fantomeState(founder, { founders: "never", members: "away" }, IN_AUGUST, "UTC").active, false);
  // One person can be given a rule of their own.
  assert.equal(fantomeState({ ...founder, activation: "never" }, { founders: "always", members: "away" }, IN_AUGUST, "UTC").active, false);
  const member = { user: JULIA, role: "member" as const, file: "x", away: [], activation: "always" as const };
  assert.equal(fantomeState(member, { founders: "always", members: "away" }, IN_AUGUST, "UTC").active, true);
});

test("leave dates are read in the company's time zone", () => {
  const late = new Date("2027-08-01T22:30:00Z");
  assert.equal(dayIn("UTC", late), "2027-08-01");
  assert.equal(dayIn("Europe/Paris", late), "2027-08-02");
  assert.equal(awayUntil([{ from: "2027-08-02", to: "2027-08-20" }], dayIn("Europe/Paris", late)), "2027-08-20");
  assert.equal(awayUntil([{ from: "2027-08-02", to: "2027-08-20" }], dayIn("UTC", late)), undefined);
});

test("dates written bare in YAML are accepted, and a malformed one is refused with its path", () => {
  const yaml = `fantomes:\n  members:\n    - user: ${JULIA}\n      file: x.json\n      away:\n        - { from: 2027-08-02, to: 2027-08-20 }\n`;
  const agent = { role: "r", whenToAsk: "w", character: "c", voice: "v" };
  const config = parseConfig({ agent, ...(parseYaml(yaml) as object) });
  assert.deepEqual(config.fantomes!.members[0]!.away, [{ from: "2027-08-02", to: "2027-08-20" }]);
  assert.throws(
    () => parseConfig({ agent, fantomes: { members: [{ user: JULIA, file: "x", away: [{ from: "2 August", to: "2027-08-20" }] }] } }),
    /fantomes\.members\.0\.away\.0\.from/,
  );
});

// ---------------------------------------------------------------- a first name that says IA

test("every agent bears a first name that says it is an AI", () => {
  const agent = { role: "r", whenToAsk: "w", character: "c", voice: "v" };
  for (const name of ["Julia", "Testy", "Max", "Aiden"]) {
    assert.throws(() => parseConfig({ agent: { ...agent, name } }), /does not say that it is an AI/, name);
  }
  assert.throws(() => parseConfig({ agent, persona: { name: "Florian" } }), /persona\.name/);
  assert.throws(
    () => parseConfig({ agent, fantomes: { members: [{ user: JULIA, file: "x", name: "Julia" }] } }),
    /fantomes\.members\.0\.name: "Julia" does not say that it is an AI/,
  );
  for (const name of ["JulIA", "FlorIAn", "MarIAnne"]) assert.equal(parseConfig({ agent: { ...agent, name } }).agent.name, name);
  // Another language: the team gives its own list, and the names come from it.
  assert.equal(parseConfig({ agent: { ...agent, name: "AIden" }, prenoms: ["AIden", "AIsha"] }).agent.name, "AIden");
});

test("every message of a fantôme opens with a line that names it, and the config cannot remove the name", () => {
  const config = makeConfig();
  assert.equal(
    fantomeSignature(config, { name: "JulIA", member: "Julia Martin" }),
    "_JulIA · Fantôme IA of Julia Martin. An AI, not Julia Martin: nothing here commits them._",
  );
  assert.match(fantomeSignature(config, { name: "JulIA", member: "Julia Martin", until: "2027-08-20" }), /away until 2027-08-20/);
  assert.throws(() => makeConfig({ messages: { fantomeSignature: "Reply from the team:" } }), /messages\.fantomeSignature/);
  assert.throws(() => makeConfig({ messages: { fantomeSignatureAway: "{member} is away." } }), /messages\.fantomeSignatureAway/);
  const french = makeConfig({ messages: { fantomeSignatureAway: "_{name} · Fantôme IA de {member}, en congé jusqu'au {until}. Une IA : rien ici n'engage {member}._" } });
  assert.match(fantomeSignature(french, { name: "JulIA", member: "Julia", until: "2027-08-20" }), /^_JulIA · Fantôme IA de Julia, en congé/);
});

// ---------------------------------------------------------------- work, and only work

test("the sieve drops every message that touches a private subject", () => {
  const messages = [
    "The refund goes out on Friday once finance has signed.",
    "I am at the doctor tomorrow morning, back at two.",
    "My daughter is sick, I will work from home.",
    "Booked my flights for the holidays, three weeks in August!",
    "Je pose mes congés du 2 au 20 août.",
    "Got my salary slip, there is a mistake on it.",
    "We moved the handbook to the shared drive.",
    "J'habite à dix minutes du bureau.",
    "It is my birthday on Thursday, cake in the kitchen.",
  ];
  const { kept, removed } = professionalOnly(messages);
  assert.deepEqual(kept, [messages[0], messages[6]]);
  assert.equal(removed, 7);
  assert.equal(isPrivate("The supplier confirmed the delivery."), undefined);
  assert.equal(isPrivate("She has a hospital appointment."), "health");
});

test("professional notes may name things and give figures, but carry nothing private and no way to reach anyone", () => {
  const ok = [
    "Acme Logistics delivers within 48 hours; above 20 parcels a pallet is booked.",
    "Invoices are approved on Fridays, and the 2027-08-20 closing is the reference date.",
    "During leave, the finance lead covers refunds.",
  ];
  for (const text of ok) assert.deepEqual(lintProfessional(text), [], text);
  const kinds = (text: string) => lintProfessional(text).map((f) => `${f.kind}${f.hint ? `:${f.hint}` : ""}`);
  assert.deepEqual(kinds("Write to sam@example.com for the keys."), ["email"]);
  assert.deepEqual(kinds("Call 01 23 45 67 89 or +44 20 7946 0958."), ["phone", "phone"]);
  assert.deepEqual(kinds("Works part-time because of a health problem."), ["topic:health"]);
  assert.deepEqual(kinds("Leaves early to fetch the children."), ["topic:family"]);
  assert.deepEqual(kinds("Keeps tabs on who answers late."), ["control"]);
  assert.deepEqual(kinds(`The key is ${fakeToken(["xo", "xb-"].join(""))}.`).slice(0, 1), ["secret"]);
  // A business word taken for a private one can be let through.
  assert.deepEqual(lintProfessional("Payroll: salaries are paid on the 28th.", { allow: ["salaries"] }), []);
});

test("contacts and credentials are masked in what is sampled; names and figures stay", () => {
  const masked = maskContacts(`Ask <@U0123ABCDEF> or sam@example.com (01 23 45 67 89) in <#C0123ABCDEF|support>: Acme pays 30 days.`);
  assert.equal(masked, "Ask [someone] or [email] ([phone]) in #support: Acme pays 30 days.");
});

// ---------------------------------------------------------------- the card

test("the example card passes the checks, and carries the person's consent", () => {
  assert.deepEqual(lintFantome(card), []);
  assert.equal(card.consent.given, true);
  assert.equal(card.name, "JulIA");
  assert.equal(card.shared.mbti, "ENFJ");
});

test("a fantôme does not start without the person's consent", () => {
  const draft = fresh();
  draft.consent = { given: false };
  assert.throws(() => parseFantomeCard(draft), /has not agreed to this card/);
  assert.equal(parseFantomeCard(draft, { requireConsent: false }).name, "JulIA", "the card can still be read, to be checked");
});

test("a card that carries something private, or a name without IA, is refused", () => {
  const rejected = (edit: (c: FantomeCard) => void, pattern: RegExp): void => {
    const draft = fresh();
    edit(draft);
    assert.throws(() => parseFantomeCard(draft), pattern);
  };
  rejected((c) => c.dossiers[0]!.points.push("Off sick most Mondays, so the review moves to Tuesday."), /dossiers\[0\]\.points\[3\]: topic \(health\)/);
  rejected((c) => c.shared.handover.push("Reachable at julia@example.com in an emergency."), /shared\.handover\[3\]: email/);
  rejected((c) => (c.shared.role = "Runs support, between two school runs for the kids."), /shared\.role: topic \(family\)/);
  rejected((c) => c.persona.strengths.push("Tends to forget the follow-up after a meeting."), /persona\.strengths\[5\]: flaw/);
  rejected((c) => (c.name = "Julia"), /name: name \(a first name that carries "IA" in capitals\)/);
  rejected((c) => Object.assign(c, { salary: "x" }), /Invalid fantôme card/);
});

test("what the person shares is theirs to choose: every field is optional", () => {
  assert.deepEqual(sharedSchema.parse({}), { expertise: [], preferences: [], handover: [] });
  const bare = fresh();
  bare.shared = sharedSchema.parse({});
  bare.dossiers = [];
  assert.equal(parseFantomeCard(bare).dossiers.length, 0);
  assert.equal(sharedSchema.safeParse({ mbti: "ABCD" }).success, false);
  assert.equal(sharedSchema.safeParse({ hobbies: ["sailing"] }).success, false, "there is no field for anything else");
  const share = parseYaml(readFileSync(path.join(import.meta.dirname, "..", "examples", "fantome-share.example.yaml"), "utf8"));
  assert.equal(sharedSchema.parse(share).mbti, "ENFJ");
});

// ---------------------------------------------------------------- the distillation

const WORK = [
  "the refund goes out once finance has signed, as usual",
  "can you add the new answer to the handbook before we use it again",
  "ten tickets drawn at random for the review, no names on them",
  "the delivery question belongs in the logistics channel",
  "one question at a time please, with the order number first",
];
const workMessages = (n = 40): string[] => Array.from({ length: n }, (_, i) => `${WORK[i % WORK.length]!} (ticket batch ${i})`);
const { persona: character, name: _name } = card;
const personaAnswer = JSON.stringify({ name: "Whatever", ...character });
const dossiersAnswer = JSON.stringify({ dossiers: card.dossiers });

test("the distillation builds a card from work messages and from what the person shared", async () => {
  const requests: { kind: string; system: string; user: string }[] = [];
  const result = await distillFantome({
    messages: [...workMessages(), "My husband picks up the kids on Tuesdays, so no late calls.", "Doctor at 9, I will be late."],
    firstName: "Julia",
    shared: card.shared,
    now: () => new Date("2027-03-01T10:00:00Z"),
    complete: async (request) => {
      requests.push(request);
      return request.kind === "persona" ? personaAnswer : dossiersAnswer;
    },
  });
  assert.ok(result.ok, JSON.stringify(result));
  assert.equal(result.removed, 2);
  assert.equal(result.card.name, "JulIA", "named after the person, with IA in capitals");
  assert.deepEqual(result.card.consent, { given: false }, "consent is the person's to give");
  assert.equal(result.card.generatedAt, "2027-03-01");
  assert.equal(result.card.dossiers.length, 3);
  assert.equal(result.card.shared.mbti, "ENFJ");
  assert.equal(result.card.style.messages, 40, "figures are measured on the work messages only");
  assert.deepEqual(requests.map((r) => r.kind), ["persona", "dossiers"]);
  // Nothing private reached the model, and the person's first name did not either.
  const sent = requests.map((r) => r.system + r.user).join("\n");
  for (const word of ["husband", "kids", "Doctor", "Julia"]) assert.ok(!sent.includes(word), word);
  assert.match(requests[1]!.user, /removed_as_private="2"/);
  assert.throws(() => parseFantomeCard(result.card), /has not agreed/);
});

test("a person whose first name has no \"ia\" gets the next free house name", async () => {
  const result = await distillFantome({
    messages: workMessages(),
    firstName: "Camille",
    taken: ["LucIA"],
    dossiers: false,
    complete: async () => personaAnswer,
  });
  assert.ok(result.ok);
  assert.equal(result.card.name, "CélIA");
  assert.deepEqual(result.card.dossiers, []);
});

test("notes that carry something private are sent back once, then there is no card", async () => {
  const bad = JSON.stringify({ dossiers: [{ subject: "Planning", points: ["Away every Wednesday afternoon for a medical treatment, so no meeting then."] }] });
  let calls = 0;
  const retried = await distillFantome({
    messages: workMessages(),
    complete: async (request) => {
      if (request.kind === "persona") return personaAnswer;
      calls += 1;
      if (calls === 2) assert.match(request.user, /rejected by the checks/);
      return calls === 1 ? bad : dossiersAnswer;
    },
  });
  assert.ok(retried.ok);
  const refused = await distillFantome({ messages: workMessages(), complete: async (r) => (r.kind === "persona" ? personaAnswer : bad) });
  assert.ok(!refused.ok);
  assert.equal(refused.step, "dossiers");
  assert.deepEqual(refused.findings.map((f) => f.hint), ["health"]);
});

test("notes may not quote the person's messages word for word", async () => {
  const quoting = JSON.stringify({ dossiers: [{ subject: "Refunds", points: ["The refund goes out once finance has signed, as usual, every week."] }] });
  const refused = await distillFantome({ messages: workMessages(), retries: 0, complete: async (r) => (r.kind === "persona" ? personaAnswer : quoting) });
  assert.ok(!refused.ok);
  assert.deepEqual(refused.findings.map((f) => f.kind), ["verbatim"]);
});

test("what the person shares is checked before any model call", async () => {
  let called = false;
  const refused = await distillFantome({
    messages: workMessages(),
    shared: { handover: ["Text me on 06 12 34 56 78 if the site is down."] },
    complete: async () => {
      called = true;
      return personaAnswer;
    },
  });
  assert.ok(!refused.ok);
  assert.equal(refused.step, "shared");
  assert.equal(called, false);
});

test("from Slack, only the person's own messages in public channels the agent is in are read", async () => {
  const asked: Record<string, unknown>[] = [];
  const slack = {
    conversations: {
      list: async (args: Record<string, unknown>) => {
        asked.push(args);
        return {
          channels: [
            { id: PUBLIC, is_member: true },
            { id: "CNOTIN00001", is_member: false },
            { id: SHARED, is_member: true, is_ext_shared: true },
          ],
        };
      },
      history: async (args: Record<string, unknown>) => {
        asked.push(args);
        return {
          messages: [
            { user: JULIA, text: "the handbook is up to date" },
            { user: ASKER, text: "thanks" },
            { user: JULIA, text: "joined", subtype: "channel_join" },
            { user: JULIA, bot_id: "B1", text: "posted by an app" },
          ],
        };
      },
    },
  } as unknown as WebClient;
  const read = await collectOwnMessages(slack, JULIA, { days: 30, now: () => IN_AUGUST });
  assert.deepEqual(read, { messages: ["the handbook is up to date"], channels: 1 });
  assert.equal(asked[0]!.types, "public_channel");
  assert.deepEqual(asked.slice(1).map((a) => a.channel), [PUBLIC]);
});

// ---------------------------------------------------------------- the prompt

test("a fantome's prompt says what it is, carries the house principle, and never names a personality type", () => {
  const prompt = buildFantomeSystemPrompt(makeConfig({ company: { name: "Acme" } }), card, { name: "JulIA", member: "Julia Martin", rule: "away" });
  assert.match(prompt, /^You are JulIA, the Fantôme IA of Julia Martin, in the Slack workspace of Acme\./);
  assert.match(prompt, /Acme lets you answer only while Julia Martin is on leave\./);
  assert.match(prompt, /You are not Julia Martin\./);
  assert.match(prompt, /Nothing that commits Julia Martin\./);
  assert.match(prompt, /You know nothing of Julia Martin's private life/);
  assert.match(prompt, /Never @-mention anyone, least of all Julia Martin/);
  assert.ok(prompt.includes(TEAM_PRINCIPLE));
  assert.match(prompt, /Refunds:\n- A refund asked within the return window/);
  assert.match(prompt, /For their absence \(who covers what, where things are\):/);
  assert.ok(!prompt.includes("ENFJ"), "the type colours the answers, it is not printed");
  assert.match(prompt, /never name a personality type in a message/);
  const always = buildFantomeSystemPrompt(makeConfig({ company: { name: "Acme" } }), card, { name: "JulIA", member: "Julia Martin", rule: "always" });
  assert.match(always, /Acme keeps you available at all times\./);
});

// ---------------------------------------------------------------- the desk

interface SetupOptions {
  now?: Date;
  reply?: string;
  mode?: "off" | "listen" | "on";
  role?: "founder" | "member";
  fantomes?: Record<string, unknown>;
  slack?: FakeSlackOptions;
  spent?: number;
  postError?: string;
}

function setup(options: SetupOptions = {}) {
  const config: Config = makeConfig({
    behavior: { mode: options.mode ?? "on" },
    fantomes: {
      members: [
        {
          user: options.role === "founder" ? FOUNDER : JULIA,
          role: options.role ?? "member",
          file: EXAMPLE,
          away: options.role === "founder" ? [] : [{ from: "2027-08-02", to: "2027-08-20" }],
        },
      ],
      ...options.fantomes,
    } as never,
  });
  const { client, calls } = fakeSlack({
    conversations: { [SHARED]: { id: SHARED, name: "partners", is_channel: true, is_ext_shared: true } },
    users: { [JULIA]: "Julia Martin", [FOUNDER]: "Julia Durand", [ASKER]: "Sam Lee" },
    ...options.slack,
  });
  if (options.postError) {
    const post = client.chat.postMessage.bind(client.chat);
    let failed = false;
    (client.chat as unknown as { postMessage: unknown }).postMessage = async (args: Record<string, unknown>) => {
      if (!failed && "username" in args) {
        failed = true;
        throw Object.assign(new Error(options.postError), { data: { error: options.postError } });
      }
      return post(args as never);
    };
  }
  const inputs: AgentInput[] = [];
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  if (options.spent) budget.record(options.spent);
  const handover = new MemoryStore<Record<string, HandoverItem[]>>(() => ({}));
  const dataDir = mkdtempSync(path.join(tmpdir(), "fantome-desk-"));
  const clock = { now: options.now ?? IN_AUGUST };
  const desk = new FantomeDesk({
    config,
    fantomes: loadFantomes(config),
    slack: client,
    botUserId: BOT,
    dir: new SlackDirectory(client, "https://example.slack.com/"),
    budget,
    daily: new DailyCap(new MemoryStore<Record<string, Record<string, number>>>(() => ({}))),
    runAgent: async (input): Promise<AgentResult> => {
      inputs.push(input);
      return {
        text: options.reply ?? "From Julia Martin's notes: a refund within the return window is granted without a reason.",
        usage: { ...emptyUsage(), input: 1000, output: 100 },
        stopReason: "end_turn",
        iterations: 1,
      };
    },
    handover,
    dataDir,
    logContent: false,
    now: () => clock.now,
    log: () => undefined,
  });
  const posts = () => calls.filter((c) => c.method === "chat.postMessage").map((c) => c.args);
  return { desk, calls, posts, inputs, handover, dataDir, clock, config };
}

let tick = 0;
const msg = (over: Partial<IncomingMessage> = {}): IncomingMessage => ({
  channel: PUBLIC,
  channelType: "channel",
  user: ASKER,
  text: `<@${JULIA}> can we refund an order returned after ten days?`,
  ts: `1700000000.${String((tick += 1)).padStart(6, "0")}`,
  ...over,
});

test("while a member is on leave, a question addressed to them is answered by their fantôme, signed", async () => {
  const { desk, posts, inputs, handover } = setup();
  const m = msg();
  const handled = await desk.handle(m);
  assert.equal(handled.claimed, true);
  assert.equal(handled.outcome?.action, "replied");
  const [post] = posts();
  assert.equal(post!.channel, PUBLIC);
  assert.equal(post!.thread_ts, m.ts, "in a thread under the question");
  assert.equal(post!.username, "JulIA", "under its own first name");
  const [first, ...rest] = (post!.text as string).split("\n");
  assert.equal(first, "_JulIA · Fantôme IA of Julia Martin, away until 2027-08-20. An AI, not Julia Martin: nothing here commits them._");
  assert.equal(rest.join("\n"), "From Julia Martin's notes: a refund within the return window is granted without a reason.");
  // The model saw the thread and the card, with the person named and never pinged.
  const turn = (inputs[0]!.content[0] as { text: string }).text;
  assert.match(turn, /<how_it_reached_you>member_mentioned<\/how_it_reached_you>/);
  assert.match(turn, /<member name="Julia Martin" away="true" back_after="2027-08-20"\/>/);
  assert.match(turn, /@Julia Martin can we refund/);
  assert.equal(inputs[0]!.toolbox.tools.length, 0, "no tools");
  assert.equal(handover.read()[JULIA]!.length, 1);
  assert.equal(handover.read()[JULIA]![0]!.by, "Sam Lee");
});

test("when the member is at work, their fantôme is not even asked", async () => {
  const { desk, posts, inputs } = setup({ now: IN_SEPTEMBER });
  assert.deepEqual(await desk.handle(msg()), { claimed: false });
  assert.deepEqual(await desk.handle(msg({ text: "JulIA, what is the refund rule?" })), { claimed: false });
  assert.equal(inputs.length, 0);
  assert.equal(posts().length, 0);
  assert.equal(desk.roster()[0]!.state.active, false);
});

test("a founder's fantôme answers when called by its name, and leaves mentions of the founder alone", async () => {
  const { desk, posts, handover } = setup({ role: "founder" });
  assert.deepEqual(await desk.handle(msg({ text: `<@${FOUNDER}> a view on the refund rule?` })), { claimed: false }, "the founder is there: the mention is theirs");
  const handled = await desk.handle(msg({ text: "JulIA, what is the refund rule?" }));
  assert.equal(handled.outcome?.action, "replied");
  assert.match(posts()[0]!.text as string, /^_JulIA · Fantôme IA of Julia Durand\. An AI, not Julia Durand/);
  assert.deepEqual(handover.read(), {}, "nothing to hand over: the founder was not away");
});

test("the capitals tell the fantôme from the person who bears the same first name", async () => {
  const { desk, inputs } = setup();
  assert.deepEqual(await desk.handle(msg({ text: "Julia, are you back on Monday?" })), { claimed: false });
  assert.deepEqual(await desk.handle(msg({ text: "julia, a question about refunds" })), { claimed: false });
  assert.equal((await desk.handle(msg({ text: "JulIA, a question about refunds?" }))).claimed, true);
  assert.equal(inputs.length, 1);
});

test("a fantôme stays silent on a thank-you, and the main agent does not answer in its place", async () => {
  const { desk, posts } = setup({ reply: "[[silent]]" });
  const handled = await desk.handle(msg({ text: `Thanks <@${JULIA}> for the handbook update!` }));
  assert.deepEqual(handled, { claimed: true, outcome: { action: "silent", reason: "the fantôme chose to stay silent" } });
  assert.equal(posts().length, 0);
});

test("nothing that commits the person is posted, and nobody is pinged", async () => {
  const { desk, posts } = setup({ reply: `It's approved. <@${JULIA}> <!channel> The usual rule is a refund within the return window.` });
  await desk.handle(msg());
  const text = posts()[0]!.text as string;
  assert.ok(!/approved/.test(text), text);
  assert.ok(!text.includes("<@") && !text.includes("<!"), text);
  assert.match(text, /The usual rule is a refund within the return window\.$/);
  const only = setup({ reply: "C'est validé." });
  assert.equal((await only.desk.handle(msg())).outcome?.action, "silent", "a verdict alone, and nobody called the fantome");
  const called = setup({ reply: "C'est validé." });
  await called.desk.handle(msg({ text: "JulIA, on rembourse ?" }));
  assert.match(called.posts()[0]!.text as string, /\nI can give a view, not a decision: that call belongs to a person\.$/);
});

test("in listen mode the fantôme writes a draft and posts nothing", async () => {
  const { desk, posts, dataDir, handover } = setup({ mode: "listen" });
  assert.equal((await desk.handle(msg())).outcome?.action, "drafted");
  assert.equal(posts().length, 0);
  const draft = JSON.parse(readFileSync(path.join(dataDir, "drafts.jsonl"), "utf8").trim()) as { agent: string; reply: string };
  assert.equal(draft.agent, "JulIA");
  assert.match(draft.reply, /^_JulIA · Fantôme IA of Julia Martin/);
  assert.deepEqual(handover.read(), {});
  const off = setup({ mode: "off" });
  assert.deepEqual(await off.desk.handle(msg()), { claimed: false });
});

test("a fantôme never speaks in a channel shared with another organisation, nor for a bot, nor in the agent's place", async () => {
  const { desk, inputs } = setup();
  assert.equal((await desk.handle(msg({ channel: SHARED }))).claimed, false);
  assert.deepEqual(await desk.handle(msg({ botId: "B1" })), { claimed: false });
  assert.deepEqual(await desk.handle(msg({ user: BOT })), { claimed: false });
  assert.deepEqual(await desk.handle(msg({ subtype: "message_changed" })), { claimed: false });
  assert.deepEqual(await desk.handle(msg({ text: `<@${BOT}> and <@${JULIA}>: where is the handbook?` })), { claimed: false }, "addressed to the agent");
  assert.deepEqual(await desk.handle(msg({ user: JULIA })), { claimed: false }, "the person mentioning themselves");
  assert.equal(inputs.length, 0);
});

test("the same Slack message, delivered twice, is answered once and stays claimed", async () => {
  const { desk, posts } = setup();
  const m = msg();
  assert.equal((await desk.handle(m)).claimed, true);
  assert.deepEqual(await desk.handle(m), { claimed: true, outcome: { action: "ignored", reason: "duplicate" } });
  assert.equal(posts().length, 1);
});

test("replies are capped per thread and per day", async () => {
  const { desk, posts } = setup({ fantomes: { maxPerThread: 1, maxPerDay: 2 } });
  const first = msg();
  await desk.handle(first);
  assert.deepEqual((await desk.handle(msg({ threadTs: first.ts }))).outcome, { action: "ignored", reason: "per-thread cap on fantôme replies" });
  await desk.handle(msg());
  assert.deepEqual((await desk.handle(msg())).outcome, { action: "ignored", reason: "daily cap on fantôme replies" });
  assert.equal(posts().length, 2);
});

test("the budget is shared with the other agents", async () => {
  const exhausted = setup({ spent: 10 });
  assert.equal((await exhausted.desk.handle(msg())).outcome?.action, "budget");
  const tight = setup({ spent: 8.5 });
  assert.deepEqual((await tight.desk.handle(msg())).outcome, { action: "ignored", reason: "budget: addressed messages only" });
  assert.equal((await tight.desk.handle(msg({ text: "JulIA, the refund rule?" }))).outcome?.action, "replied");
});

test("without the optional scope the message is still posted, and still names the fantome", async () => {
  const { desk, posts } = setup({ postError: "missing_scope" });
  assert.equal((await desk.handle(msg())).outcome?.action, "replied");
  const [post] = posts();
  assert.equal(post!.username, undefined);
  assert.match(post!.text as string, /^_JulIA · Fantôme IA of Julia Martin/);
});

test("back from leave, the person receives the list of places where their fantôme answered, once", async () => {
  const { desk, posts, calls, handover, clock } = setup();
  await desk.handle(msg());
  await desk.handle(msg());
  assert.equal(handover.read()[JULIA]!.length, 2);
  // Still away: writing a message does not trigger the handover.
  await desk.handle(msg({ user: JULIA, text: "quick look from the beach" }));
  assert.equal(posts().length, 2);

  clock.now = IN_SEPTEMBER;
  await desk.handle(msg({ user: JULIA, text: "Hello all, I am back." }));
  const open = calls.find((c) => c.method === "conversations.open");
  assert.deepEqual(open!.args, { users: JULIA });
  const dm = posts()[2]!;
  assert.equal(dm.channel, "D0ADMIN0000");
  const lines = (dm.text as string).split("\n");
  assert.equal(lines[0], "Welcome back. While you were away, JulIA, your Fantôme IA, answered 2 message(s) addressed to you:");
  assert.match(lines[1]!, /^• https:\/\/example\.slack\.com\/archives\/CPUBLIC0001\/p\d+ \(Sam Lee, 2027-08-10\)$/);
  assert.deepEqual(handover.read(), {});
  await desk.handle(msg({ user: JULIA, text: "And another message." }));
  assert.equal(posts().length, 3, "handed over once");
});

// ---------------------------------------------------------------- loading

test("the fantômes of a config are loaded with their checks", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "fantome-cards-"));
  const write = (name: string, edit: (c: FantomeCard) => void): string => {
    const draft = fresh();
    edit(draft);
    const file = path.join(dir, name);
    writeFileSync(file, JSON.stringify(draft));
    return file;
  };
  const config = (members: Record<string, unknown>[]): Config => makeConfig({ fantomes: { members } as never });

  const loaded = loadFantomes(config([{ user: JULIA, file: EXAMPLE }, { user: FOUNDER, role: "founder", file: EXAMPLE, name: "SylvIA" }]));
  assert.deepEqual(loaded.map((s) => s.name), ["JulIA", "SylvIA"]);

  assert.throws(() => loadFantomes(config([{ user: JULIA, file: EXAMPLE }, { user: FOUNDER, file: EXAMPLE }])), /cannot share the first name JulIA/);
  assert.throws(() => loadFantomes(config([{ user: JULIA, file: EXAMPLE, name: "LucIA" }])), /cannot share the first name LucIA/, "the main agent's name");
  assert.throws(() => loadFantomes(config([{ user: JULIA, file: EXAMPLE }, { user: JULIA, file: EXAMPLE, name: "SylvIA" }])), /a person has one/);
  assert.throws(() => loadFantomes(config([{ user: JULIA, file: path.join(dir, "missing.json") }])), FantomeError);
  const unsigned = write("unsigned.json", (c) => (c.consent = { given: false }));
  assert.throws(() => loadFantomes(config([{ user: JULIA, file: unsigned }])), /has not agreed to this card/);
});

test("a config written when the fantôme was called a shadow still loads, and the circumflex is accepted in a key", () => {
  const members = [{ user: "U1", file: "data/fantomes/U1.json" }];
  const former = renameFormerKeys({ shadows: { members }, messages: { shadowHandover: "Back: {name}, {count}" } }) as Record<string, any>;
  assert.deepEqual(former.fantomes, { members });
  assert.equal(former.messages.fantomeHandover, "Back: {name}, {count}");
  assert.equal("shadows" in former, false);
  assert.deepEqual((renameFormerKeys({ "fantômes": { members } }) as Record<string, any>).fantomes, { members });
  // The new name wins when both are written, and the old key is then reported like any unknown key.
  const both = renameFormerKeys({ fantomes: { members }, shadows: { members: [] } }) as Record<string, any>;
  assert.deepEqual(both.fantomes, { members });
  assert.ok("shadows" in both);
  assert.equal(renameFormerKeys(null), null);
});
