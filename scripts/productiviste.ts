/**
 * Le Productiviste's calculator: what a habit gives back, in hours and in months of life.
 *
 *   npm run productiviste                                  every habit with its default example, over 30 years
 *   npm run productiviste -- --years 10                    the same, over 10 years
 *   npm run productiviste -- frappe                        one habit, with what is known about it
 *   npm run productiviste -- frappe --hours 2 --from 35 --to 70       your own figures: hours a day, speed before and after
 *   npm run productiviste -- lecture --hours 1 --speedup 1.25 --learn 4 --years 20
 *
 * The examples are assumptions, not promises: enter your own hours. Nothing is sent anywhere.
 * To hire the agent that teaches these habits: npm run archetype -- new productiviste
 */
import { findTechnique, gain, speedupFrom, TECHNIQUES, total, WORKING_DAYS, type GainInput, type Technique } from "../src/productivite.js";

const args = process.argv.slice(2);
const number = (name: string): number | undefined => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const [, value] = args.splice(i, 2);
  const n = Number(value);
  if (!Number.isFinite(n)) {
    console.error(`${name} expects a number.`);
    process.exit(1);
  }
  return n;
};

const years = number("--years") ?? 30;
const hours = number("--hours");
const from = number("--from");
const to = number("--to");
const speedup = number("--speedup");
const learn = number("--learn");
const slug = args[0];

const round = (n: number, digits = 1): string => n.toFixed(digits);

function inputFor(t: Technique): GainInput {
  return {
    hoursPerDay: hours ?? t.example.hoursPerDay,
    speedup: speedup ?? (from !== undefined && to !== undefined ? speedupFrom(from, to) : t.example.speedup),
    learnHours: learn ?? t.example.learnHours,
    years,
  };
}

if (slug) {
  const t = findTechnique(slug);
  if (!t) {
    console.error(`No habit called "${slug}". Habits: ${TECHNIQUES.map((x) => x.slug).join(", ")}`);
    process.exit(1);
  }
  const input = inputFor(t);
  const g = gain(input);
  console.log(`${t.title.fr} · ${t.title.en}\n${t.what}\n`);
  console.log(`With ${round(input.hoursPerDay, 2)} h a day on the task, ${round(input.speedup, 2)} times faster, ${input.learnHours} h to learn:`);
  console.log(`  ${round(g.hoursPerDay * 60, 0)} minutes a day · ${round(g.hoursPerYear, 0)} hours a year (${WORKING_DAYS} working days)`);
  console.log(`  over ${years} years: ${round(g.netHours, 0)} hours, learning subtracted`);
  console.log(`  = ${round(g.monthsOfLife)} months of waking life, or ${round(g.monthsOfWork)} months of full-time work`);
  console.log(`  paid back after ${Number.isFinite(g.breakEvenDays) ? `${g.breakEvenDays} working days` : "never"}`);
  console.log(`\nWhat is known: ${t.evidence}`);
  if (hours === undefined && speedup === undefined && from === undefined) {
    console.log(`\nThis is the default example (${t.example.because}). Enter your own: --hours, --from and --to, or --speedup.`);
  }
} else {
  console.log(`What each habit gives back over ${years} years, with its default example. Assumptions, not promises.\n`);
  for (const t of TECHNIQUES) {
    const g = gain({ ...t.example, years });
    console.log(
      `  ${t.slug.padEnd(14)} ${round(g.hoursPerYear, 0).padStart(4)} h a year · ${round(g.monthsOfLife).padStart(5)} months of life · ${t.example.because}`,
    );
  }
  const all = total(TECHNIQUES.map((t) => ({ ...t.example, years })));
  console.log(
    `\n  together       ${round(all.hoursPerYear, 0).padStart(4)} h a year · ${round(all.monthsOfLife).padStart(5)} months of life` +
      ` (${round(all.monthsOfWork)} months of full-time work)`,
  );
  console.log("\nThe habits are added, which is only right when they bear on different tasks. One at a time: npm run productiviste -- frappe");
}
