/**
 * The same agents, on a platform other than Slack: the agent of the config, the guests of the
 * salon and the fantômes. The founder persona and the debates need two apps side by side and
 * stay in Slack for now.
 */
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner, type AgentRunner } from "../agent.js";
import { Budget } from "../budget.js";
import type { Config } from "../config.js";
import { DailyCap } from "../humanize.js";
import { Memory, type Note } from "../memory.js";
import { loadGuests, SalonDesk } from "../salon.js";
import { loadFantomes, FantomeDesk, type HandoverItem } from "../fantome.js";
import { SlackDirectory, Visibility } from "../slack.js";
import { JsonStore } from "../store.js";
import { Teammate } from "../teammate.js";
import { IdMap, newIdTable, NO_APPROVALS, platformFiles, slackFacade, toIncoming, type ChatDriver } from "./bridge.js";

type Log = (event: string, fields: Record<string, unknown>) => void;

export interface PlatformRun {
  config: Config;
  dataDir: string;
  logContent?: boolean;
  /** Left out: the Claude API, with the credentials of the environment. */
  runAgent?: AgentRunner;
  log?: Log;
}

export interface Running {
  botUserId: string;
  ids: IdMap;
  stop: () => Promise<void>;
}

const print: Log = (event, fields) => console.log(JSON.stringify({ at: new Date().toISOString(), event, ...fields }));

export async function runOn(driver: ChatDriver, options: PlatformRun): Promise<Running> {
  const { config, dataDir } = options;
  const log = options.log ?? print;
  const logContent = options.logContent ?? false;
  const store = <T>(file: string, fallback: () => T) => new JsonStore<T>(path.join(dataDir, file), fallback);

  const ids = new IdMap(store(`${driver.platform}-ids.json`, newIdTable));
  const slack = slackFacade(driver, ids);
  const identity = await slack.auth.test();
  const botUserId = identity.user_id as string;
  const dir = new SlackDirectory(slack, identity.url as string);
  if (config.persona) log("not_on_this_platform", { feature: "persona and debates", platform: driver.platform });

  const budget = new Budget(store<Record<string, number>>("budget.json", () => ({})), config.budget.dailyUsd, config.budget.addressedOnlyAt);
  const runAgent = options.runAgent ?? createAgentRunner(new Anthropic());
  const daily = new DailyCap(store<Record<string, Record<string, number>>>("daily.json", () => ({})));

  const teammate = new Teammate({
    config,
    slack,
    // No Slack token here: a file is fetched by the driver, when the platform's driver can.
    botToken: "",
    fetchFile: platformFiles(driver, ids),
    botUserId,
    dir,
    visibility: new Visibility(dir, { denyChannels: config.access.denyChannels, allowSharedChannels: config.behavior.allowSharedChannels }),
    memory: new Memory(store<Note[]>("notes.json", () => [])),
    budget,
    approvals: NO_APPROVALS,
    threads: store<string[]>("threads.json", () => []),
    runAgent,
    dataDir,
    logContent,
    log: options.log,
  });

  const fantomeDesk =
    config.fantomes && config.fantomes.members.length > 0
      ? new FantomeDesk({
          config,
          fantomes: loadFantomes(config),
          slack,
          botUserId,
          dir,
          budget,
          daily,
          runAgent,
          handover: store<Record<string, HandoverItem[]>>("fantome-handover.json", () => ({})),
          dataDir,
          logContent,
          siblings: [],
        })
      : undefined;

  const guests = loadGuests(config);
  const salonDesk =
    guests.length > 0
      ? new SalonDesk({ config, guests, slack, botUserId, dir, budget, daily, runAgent, dataDir, logContent, siblings: [], log: options.log })
      : undefined;

  // The same order as in Slack: an invitation goes to the guest, a message for a fantôme to the
  // fantôme, everything else to the agent.
  await driver.start(async (message) => {
    const msg = await toIncoming(driver, ids, botUserId, message);
    if (salonDesk && (await salonDesk.handle(msg)).claimed) return;
    if (fantomeDesk && (await fantomeDesk.handle(msg)).claimed) return;
    await teammate.handle(msg);
  });

  log("started", {
    platform: driver.platform,
    agent: config.agent.name,
    mode: config.behavior.mode,
    model: config.model.id,
    guests: guests.length,
    fantomes: config.fantomes?.members.length ?? 0,
  });

  return {
    botUserId,
    ids,
    stop: async () => {
      await driver.stop();
      ids.flush();
    },
  };
}

/** Start, and stop cleanly on Ctrl-C. Used by the two entry points. */
export async function main(start: () => Promise<Running>): Promise<void> {
  try {
    const running = await start();
    const stop = (): void => void running.stop().finally(() => process.exit(0));
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("Anthropic credentials were rejected. Set ANTHROPIC_API_KEY, or run `ant auth login`.");
    } else {
      console.error(error instanceof Error ? error.message : error);
    }
    process.exit(1);
  }
}
