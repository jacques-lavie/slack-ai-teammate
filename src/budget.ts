import type { Config } from "./config.js";
import type { JsonStore } from "./store.js";

export interface UsageTotals {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  webSearches: number;
}

export const emptyUsage = (): UsageTotals => ({
  input: 0,
  output: 0,
  cacheRead: 0,
  cacheWrite: 0,
  webSearches: 0,
});

export type Pricing = Config["model"]["pricing"];

export function costUsd(usage: UsageTotals, pricing: Pricing): number {
  return (
    (usage.input * pricing.inputPerMTok +
      usage.output * pricing.outputPerMTok +
      usage.cacheRead * pricing.cacheReadPerMTok +
      usage.cacheWrite * pricing.cacheWritePerMTok) /
      1_000_000 +
    usage.webSearches * pricing.webSearchPerRequest
  );
}

/** ok: everything runs. addressed_only: only mentions and DMs. exhausted: no model call. */
export type BudgetState = "ok" | "addressed_only" | "exhausted";

/**
 * A daily spending cap, enforced in code rather than left to the model.
 * Days are UTC. The figure is an estimate from token counts and the configured prices.
 */
export class Budget {
  constructor(
    private readonly store: JsonStore<Record<string, number>>,
    private readonly dailyUsd: number,
    private readonly addressedOnlyAt: number,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }

  spentToday(): number {
    return this.store.read()[this.today()] ?? 0;
  }

  state(): BudgetState {
    const spent = this.spentToday();
    if (spent >= this.dailyUsd) return "exhausted";
    if (spent >= this.dailyUsd * this.addressedOnlyAt) return "addressed_only";
    return "ok";
  }

  record(usd: number): void {
    const today = this.today();
    this.store.update((days) => {
      const next: Record<string, number> = {};
      // Keep a month of history, drop the rest.
      for (const [day, value] of Object.entries(days).sort().slice(-30)) next[day] = value;
      next[today] = (next[today] ?? 0) + usd;
      return next;
    });
  }
}
