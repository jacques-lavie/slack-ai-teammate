/**
 * Replay an invented debate in the terminal. No Slack, no API key, no network: the model
 * is scripted, the debate code is the real one.
 *
 *   npm run demo:debate            the scene in English
 *   npm run demo:debate -- --fr    the same scene in French
 *
 * The scripted replies are a little too polite and a little too long on purpose: compare
 * them (src/rehearsal.ts) with what comes out to see what the code removes and where it stops.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPersona } from "../src/persona.js";
import { DEMO_DEBATE, DEMO_DEBATE_FR, playDemo } from "../src/rehearsal.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const card = loadPersona(path.join(here, "..", "examples", "persona.example.json"));
const run = await playDemo(card, process.argv.includes("--fr") ? DEMO_DEBATE_FR : DEMO_DEBATE);
console.log(run.text);
