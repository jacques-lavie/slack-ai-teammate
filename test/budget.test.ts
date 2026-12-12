import assert from "node:assert/strict";
import { test } from "node:test";
import { Budget, costUsd, emptyUsage } from "../src/budget.js";
import { MemoryStore } from "../src/store.js";
import { makeConfig } from "./helpers.js";

const pricing = makeConfig().model.pricing;

test("cost adds up tokens and web searches at the configured prices", () => {
  const usage = { ...emptyUsage(), input: 1_000_000, output: 100_000, cacheRead: 2_000_000, webSearches: 3 };
  // 4 + 2 + 0.4 + 0.03
  assert.equal(Number(costUsd(usage, pricing).toFixed(2)), 6.43);
});

test("the budget goes from ok to addressed-only to exhausted", () => {
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), 10, 0.8, () => new Date("2026-03-02T12:00:00Z"));
  assert.equal(budget.state(), "ok");
  budget.record(7.9);
  assert.equal(budget.state(), "ok");
  budget.record(0.2);
  assert.equal(budget.state(), "addressed_only");
  budget.record(2);
  assert.equal(budget.state(), "exhausted");
});

test("a new day starts from zero", () => {
  let now = new Date("2026-03-02T23:00:00Z");
  const budget = new Budget(new MemoryStore<Record<string, number>>(() => ({})), 5, 0.8, () => now);
  budget.record(6);
  assert.equal(budget.state(), "exhausted");
  now = new Date("2026-03-03T00:10:00Z");
  assert.equal(budget.state(), "ok");
  assert.equal(budget.spentToday(), 0);
});
