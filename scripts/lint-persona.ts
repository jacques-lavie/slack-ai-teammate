/**
 * Check a persona card: its schema, then the privacy lint. Exits with 1 if anything is found.
 *
 *   npm run lint-persona                              checks config/persona.json
 *   npm run lint-persona -- examples/persona.example.json
 *   npm run lint-persona -- card.json --allow Word,Other    words that are not private names
 *
 * Run it after every edit of the card. The agent runs the same check when it starts, and
 * also refuses a card that still says "reviewed": false.
 */
import { loadPersona, PersonaError } from "../src/persona.js";

const args = process.argv.slice(2);
const allowAt = args.indexOf("--allow");
const allow = allowAt === -1 ? [] : (args[allowAt + 1] ?? "").split(",").map((w) => w.trim()).filter(Boolean);
const file = args.find((a, i) => !a.startsWith("--") && (allowAt === -1 || i !== allowAt + 1)) ?? "config/persona.json";

try {
  const card = loadPersona(file, { allow, requireReviewed: false });
  console.log(`${file}: nothing found. Agent name: ${card.name}. Reviewed: ${card.reviewed ? "yes" : "not yet"}.`);
} catch (error) {
  if (!(error instanceof PersonaError)) throw error;
  console.error(error.message);
  process.exit(1);
}
