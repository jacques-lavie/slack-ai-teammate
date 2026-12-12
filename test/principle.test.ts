import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { buildDebateSystem } from "../src/debate.js";
import { buildPersonaSystemPrompt } from "../src/founder.js";
import { MBTI_TYPES } from "../src/mbti.js";
import { buildDistillSystem, loadPersona } from "../src/persona.js";
import { TEAM_PRINCIPLE, TEAM_PRINCIPLE_TITLE } from "../src/principle.js";
import { buildSystemPrompt } from "../src/prompt.js";
import { demoConfig, rehearsalDebaters } from "../src/rehearsal.js";
import { VOICE_INTENSITIES, VOICE_PACKS, voicePackLines } from "../src/voice.js";
import { makeConfig } from "./helpers.js";

const card = loadPersona(path.join(import.meta.dirname, "..", "examples", "persona.example.json"));
const caps = { search: false, web: true, mcp: [] as string[] };
const settings = { droitDeReponse: 2, maxReplyChars: 420, minConfidence: 75, motDeLaFinMaxChars: 200 };

/** Every system prompt the code can build for an agent, under a few different configs. */
function everyPrompt(): { name: string; prompt: string }[] {
  const configs = [
    makeConfig({ persona: { founder: "Florian" }, debate: { enabled: true } }),
    makeConfig({ persona: {}, language: "French", behavior: { mode: "listen" } }),
    makeConfig({ agent: { voicePack: "french-touch", voiceIntensity: "marque" }, persona: { voicePack: "french-touch" } }),
    demoConfig(),
    ...MBTI_TYPES.map((mbti) => makeConfig({ leader: { mbti }, persona: {} })),
  ];
  return configs.flatMap((config, i) => {
    const debaters = rehearsalDebaters(config, card);
    return [
      { name: `teammate #${i}`, prompt: buildSystemPrompt(config, caps) },
      { name: `teammate with search #${i}`, prompt: buildSystemPrompt(config, { search: true, web: false, mcp: ["crm"] }) },
      { name: `persona #${i}`, prompt: buildPersonaSystemPrompt(config, card) },
      ...debaters.map((debater) => ({
        name: `debate, ${debater.name} #${i}`,
        prompt: buildDebateSystem(config, debater, debaters.filter((d) => d !== debater), settings),
      })),
    ];
  });
}

test("the house principle says both sides, and what empowering means", () => {
  assert.ok(TEAM_PRINCIPLE.startsWith(TEAM_PRINCIPLE_TITLE));
  for (const part of [
    /You serve the company and the people who work in it\. Both, every time\./,
    /the company's interest \(margin, customer, deadline\)/,
    /their workload, their time, their autonomy, what they\s+learn from it, the credit for their work/,
    /When the two pull in opposite directions, say so plainly\. Never settle it silently for one side\./,
    /Leave the team stronger, not dependent on you/,
    /where the information\s+lives, how to do it again without you/,
    /Leave the decision to the person whose job it is\./,
    /Give the credit to whoever did the work\./,
    /Never monitor, rate or rank anyone, never compare colleagues with one another, and never lecture\./,
    /Be empathetic by default\./,
    /never a reproach for a mistake/,
    /No acted emotion, never lend anyone a feeling they did not express, and never hold back what is\s+true: say it with care\./,
    /Speak without being asked only when you bring something that changes what is being decided\./,
    /A debate with another agent is a service to the team, never a show\./,
  ]) {
    assert.match(TEAM_PRINCIPLE, part);
  }
});

test("the principle is in every prompt the code builds, word for word, once", () => {
  const prompts = everyPrompt();
  assert.ok(prompts.length >= 100);
  for (const { name, prompt } of prompts) {
    assert.ok(prompt.includes(TEAM_PRINCIPLE), `${name} goes out without the principle`);
    assert.equal(prompt.split(TEAM_PRINCIPLE_TITLE).length, 2, `${name} carries it more than once`);
  }
});

test("in a debate, the last word also says what the decision changes for those who carry it out", () => {
  for (const { name, prompt } of everyPrompt().filter((p) => p.name.startsWith("debate"))) {
    assert.match(prompt, /what the people have to decide, and what the decision changes\s+for those who will carry it out/, name);
  }
});

test("the card a persona is distilled into is held to the same principle", () => {
  assert.match(buildDistillSystem(), /on the team's side: nothing about watching, rating, ranking or pressuring people/);
});

test("the French touch is a voice pack: off by default, two strengths", () => {
  assert.deepEqual([...VOICE_PACKS], ["french-touch"]);
  assert.deepEqual([...VOICE_INTENSITIES], ["discret", "marque"]);
  assert.deepEqual(voicePackLines(undefined), []);
  const plain = buildSystemPrompt(makeConfig(), caps);
  assert.ok(!plain.includes("French touch"));

  const discret = voicePackLines("french-touch").join("\n");
  const marque = voicePackLines("french-touch", "marque").join("\n");
  for (const text of [discret, marque]) {
    for (const part of [
      /Short replies/,
      /Le sens de la formule/,
      /A hint of irony, dry and kind\. It is aimed at plans, jargon and situations, never at a person/,
      /Le franc-parler/,
      /Le bon sens/,
      /the morning coffee,\s+the market, the bistro, the lunch break nobody touches/,
      /on refait le monde/,
      /No heavy cliché/,
      /No forced franglais/,
      /nothing\s+of this on an urgent or delicate subject/,
    ]) {
      assert.match(text, part);
    }
  }
  assert.match(discret, /Strength: understated/);
  assert.match(marque, /Strength: pronounced/);
  assert.ok(!discret.includes("Strength: pronounced"));
});

test("the pack reaches the agent it is set on, and only that one", () => {
  const onAgent = makeConfig({ agent: { voicePack: "french-touch", voiceIntensity: "marque" }, persona: {} });
  assert.match(buildSystemPrompt(onAgent, caps), /House voice, the French touch/);
  assert.match(buildSystemPrompt(onAgent, caps), /Strength: pronounced/);
  assert.ok(!buildPersonaSystemPrompt(onAgent, card).includes("House voice, the French touch"));

  const onPersona = makeConfig({ persona: { voicePack: "french-touch" } });
  assert.ok(!buildSystemPrompt(onPersona, caps).includes("House voice, the French touch"));
  assert.match(buildPersonaSystemPrompt(onPersona, card), /House voice, the French touch/);
  assert.match(buildPersonaSystemPrompt(onPersona, card), /Strength: understated/);
  assert.throws(() => makeConfig({ agent: { voicePack: "british-wit" as never } }), /voicePack/);
});
