import assert from "node:assert/strict";
import { test } from "node:test";
import { findArchetype } from "../src/archetypes.js";
import { findTechnique, gain, speedupFrom, TECHNIQUES, total, WAKING_HOURS_PER_MONTH, WORKING_DAYS, WORKING_HOURS_PER_MONTH } from "../src/productivite.js";

const near = (actual: number, expected: number, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not ${expected}`);

test("a habit frees the share (1 - 1 / speed-up) of the time spent on the task", () => {
  const g = gain({ hoursPerDay: 2, speedup: 2 });
  near(g.hoursPerDay, 1);
  near(g.hoursPerYear, WORKING_DAYS);
  near(g.netHours, WORKING_DAYS);
  near(g.monthsOfLife, WORKING_DAYS / WAKING_HOURS_PER_MONTH);
  near(g.monthsOfWork, WORKING_DAYS / WORKING_HOURS_PER_MONTH);
});

test("the learning is subtracted, and the break-even is counted in working days", () => {
  const g = gain({ hoursPerDay: 1.5, speedup: speedupFrom(40, 65), learnHours: 30, years: 30 });
  near(g.hoursPerDay, 1.5 * (1 - 40 / 65));
  near(g.netHours, 1.5 * (1 - 40 / 65) * WORKING_DAYS * 30 - 30);
  assert.equal(g.breakEvenDays, Math.ceil(30 / (1.5 * (1 - 40 / 65))));
  // Thirty years of typing faster: several months of waking life, not years.
  assert.ok(g.monthsOfLife > 7 && g.monthsOfLife < 8.5, String(g.monthsOfLife));
});

test("no speed-up, no gain: the learning is then a loss", () => {
  const g = gain({ hoursPerDay: 3, speedup: 1, learnHours: 10 });
  assert.equal(g.hoursPerYear, 0);
  assert.equal(g.netHours, -10);
  assert.equal(g.breakEvenDays, Infinity);
  assert.equal(gain({ hoursPerDay: 3, speedup: 0.8 }).hoursPerYear, 0);
});

test("figures that make no sense are refused", () => {
  assert.throws(() => gain({ hoursPerDay: -1, speedup: 2 }), /zero or more/);
  assert.throws(() => gain({ hoursPerDay: 25, speedup: 2 }), /twenty-four/);
  assert.throws(() => gain({ hoursPerDay: Number.NaN, speedup: 2 }), /number/);
  assert.throws(() => speedupFrom(0, 60), /positive/);
});

test("a month of life is a month of waking hours, and constants say what they are", () => {
  near(WAKING_HOURS_PER_MONTH, 487.04, 0.01);
  near(WORKING_HOURS_PER_MONTH, 151.67, 0.01);
  assert.equal(WORKING_DAYS, 218);
});

test("every habit says what is known about it, and its example stays modest", () => {
  assert.equal(new Set(TECHNIQUES.map((t) => t.slug)).size, TECHNIQUES.length);
  for (const t of TECHNIQUES) {
    assert.ok(t.evidence.length > 60, t.slug);
    assert.ok(t.example.speedup > 1 && t.example.speedup <= 2, t.slug);
    assert.ok(t.example.hoursPerDay > 0 && t.example.hoursPerDay <= 3, t.slug);
    assert.equal(findTechnique(` ${t.slug.toUpperCase()} `), t);
  }
  // Speed reading is never sold as doubling both speed and understanding.
  assert.match(findTechnique("lecture")!.evidence, /no trick that doubles both/);
  assert.match(findTechnique("double-ecran")!.evidence, /paid for by screen makers/);
});

test("habits are summed", () => {
  const a = { hoursPerDay: 1, speedup: 2, years: 10 };
  const b = { hoursPerDay: 2, speedup: 1.25, learnHours: 20, years: 10 };
  near(total([a, b]).netHours, gain(a).netHours + gain(b).netHours);
  near(total([a, b]).hoursPerYear, 0.5 * WORKING_DAYS + 0.4 * WORKING_DAYS);
});

test("the Productivist's card points to the calculator and refuses miracles; the statistician knows data and prices", () => {
  const coach = findArchetype("productiviste")!;
  assert.equal(coach.name, "MaximilIAn");
  assert.match(coach.expertise, /npm run productiviste/);
  assert.match(coach.expertise, /months of waking life/);
  assert.ok(coach.never.some((n) => /costs comprehension/.test(n)));
  assert.ok(coach.never.some((n) => /sleep, health/.test(n)));

  const stat = findArchetype("haenl1")!;
  assert.match(stat.title.en, /PhD in statistics/);
  for (const needle of ["Data quality", "Simpson's paradox", "difference-in-differences", "price elasticity", "Littlewood", "two-part", "Vickrey", "decoy effect", "van Westendorp"]) {
    assert.ok(stat.expertise.includes(needle), needle);
  }
  assert.ok(stat.never.some((n) => /agreeing prices with competitors/.test(n)));
});
