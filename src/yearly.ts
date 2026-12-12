import type { AgentRunner } from "./agent.js";
import { NO_TOOLS } from "./agent.js";
import type { Budget } from "./budget.js";
import { costUsd } from "./budget.js";
import type { Config } from "./config.js";
import { TEAM_PRINCIPLE } from "./principle.js";
import { buildIdentity } from "./prompt.js";
import { redactSecrets } from "./redact.js";
import type { JsonStore } from "./store.js";

/**
 * Once a year: one post, in one channel, on one date. Written for le poète, who comes on the
 * first day of spring with a poem and says nothing unasked for the rest of the year; it works
 * for any agent (an anniversary, a new year's letter).
 *
 * The date is read in the config's timezone. A year is done once the post has gone out: a
 * restart on the same day posts nothing twice.
 */
export type YearlyOutcome = "off" | "not-due" | "already" | "budget" | "empty" | "drafted" | "posted";

/** "03-21" and the year, as the calendar on the wall of the config's timezone shows them. */
export function calendarDay(now: Date, timezone: string): { day: string; year: string } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${get("month")}-${get("day")}`, year: get("year") };
}

export function buildYearlySystemPrompt(config: Config): string {
  const yearly = config.behavior.yearly!;
  return [
    buildIdentity(config),
    TEAM_PRINCIPLE,
    [
      "# Today, and only today",
      "Once a year you post without being asked, in one channel. Today is that day. What you are asked to write:",
      yearly.brief.trim(),
    ].join("\n"),
    [
      "# Rules",
      "- Your own words: never reproduce a line of an existing work. You may name, in one last line, whose manner inspired you.",
      "- Nothing about a named person, no invented fact about the company, no @-mention.",
      `- Never more than ${yearly.maxChars} characters. Slack formatting only: *bold*, _italic_. No headings.`,
      config.language === "auto" ? "- Write in the language of the company." : `- Write in ${config.language}.`,
    ].join("\n"),
  ].join("\n\n");
}

export interface YearlyDeps {
  config: Config;
  runAgent: AgentRunner;
  budget: Budget;
  /** Which years are done: { "2027": "2027-03-21T08:00:00.000Z" }. */
  done: JsonStore<Record<string, string>>;
  post: (message: { channel: string; text: string }) => Promise<void>;
  now?: () => Date;
  log?: (event: string, fields: Record<string, unknown>) => void;
}

export class YearlyPost {
  constructor(private readonly deps: YearlyDeps) {}

  /** Call it at start and every hour: it does something one day a year. */
  async tick(): Promise<YearlyOutcome> {
    const { config, budget, done } = this.deps;
    const yearly = config.behavior.yearly;
    if (!yearly || config.behavior.mode === "off") return "off";
    const now = (this.deps.now ?? (() => new Date()))();
    const { day, year } = calendarDay(now, config.timezone);
    if (day !== yearly.date) return "not-due";
    if (done.read()[year]) return "already";
    if (budget.state() === "exhausted") return "budget";

    // Marked before the model is asked: two ticks at once must not post two poems.
    done.update((years) => ({ ...years, [year]: now.toISOString() }));
    const result = await this.deps.runAgent({
      config,
      system: buildYearlySystemPrompt(config),
      content: [{ type: "text", text: `<today>${year}-${day}</today>\n<company>${config.company.name}</company>\nWrite it now.` }],
      toolbox: NO_TOOLS,
    });
    budget.record(costUsd(result.usage, config.model.pricing));
    const text = redactSecrets(result.text.replace(/<[@!][^>]+>/g, "").trim()).slice(0, yearly.maxChars);
    const log = this.deps.log ?? ((event, fields) => console.log(JSON.stringify({ at: now.toISOString(), event, ...fields })));
    if (!text || result.stopReason === "refusal") {
      log("yearly", { action: "empty", year });
      return "empty";
    }
    if (config.behavior.mode !== "on") {
      log("yearly", { action: "drafted", year, text });
      return "drafted";
    }
    await this.deps.post({ channel: yearly.channel, text });
    log("yearly", { action: "posted", year, channel: yearly.channel });
    return "posted";
  }
}
