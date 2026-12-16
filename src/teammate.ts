import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import type { WebClient } from "@slack/web-api";
import type { AgentRunner } from "./agent.js";
import type { Approvals } from "./approvals.js";
import { costUsd, type Budget } from "./budget.js";
import type { Config } from "./config.js";
import type { CourrierBook } from "./courrier.js";
import type { PostedReply } from "./debate.js";
import { clampReply, parseDecision, RateCap, toSlackMrkdwn } from "./humanize.js";
import type { Memory } from "./memory.js";
import { buildSystemPrompt, buildTurn } from "./prompt.js";
import { redactSecrets } from "./redact.js";
import { isAddressed, route, threadKey, type IncomingMessage } from "./router.js";
import {
  renderTranscript,
  notAMember,
  slackErrorCode,
  slackFiles,
  type FileFetcher,
  type RawMessage,
  type SlackDirectory,
  type Visibility,
} from "./slack.js";
import type { JsonStore } from "./store.js";
import { buildTools } from "./tools.js";

export interface TeammateDeps {
  config: Config;
  slack: WebClient;
  botToken: string;
  /** How a file's bytes are fetched. Left out: from Slack, with the bot token. */
  fetchFile?: FileFetcher;
  botUserId: string;
  userSlack?: WebClient;
  userTokenOwner?: string;
  dir: SlackDirectory;
  visibility: Visibility;
  memory: Memory;
  /** Le courrier: who asked for the agent's private letters. */
  courrier?: JsonStore<CourrierBook>;
  budget: Budget;
  approvals: Approvals;
  /** Threads the agent has spoken in, as "channel:thread_ts". */
  threads: JsonStore<string[]>;
  runAgent: AgentRunner;
  dataDir: string;
  logContent: boolean;
  /** Bot user IDs of the other agents of this process. Their messages never start a turn. */
  siblings?: string[];
  /** Is this message calling another agent of this process? Then this one does not step in unasked. */
  calledElsewhere?: (msg: IncomingMessage) => boolean;
  /** Called after a reply is posted. The debate listens here. */
  onReply?: (reply: PostedReply) => void;
  log?: (event: string, fields: Record<string, unknown>) => void;
}

export type Outcome =
  | { action: "ignored"; reason: string }
  | { action: "silent"; reason: string }
  | { action: "replied"; text: string }
  | { action: "drafted"; text: string }
  | { action: "budget" }
  | { action: "error"; error: string };

type ContentBlock = Anthropic.Beta.Messages.BetaContentBlockParam;
type ImageType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";
const IMAGE_TYPES = new Set<string>(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/** The pipeline from a Slack message to a reply, or to silence. */
export class Teammate {
  private readonly seen = new Set<string>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly hourly = new RateCap(60 * 60_000);
  private readonly perThread = new RateCap(24 * 60 * 60_000);
  private readonly budgetNotices = new Set<string>();
  private readonly spoken: Set<string>;

  constructor(private readonly deps: TeammateDeps) {
    this.spoken = new Set(deps.threads.read());
  }

  private log(event: string, fields: Record<string, unknown>): void {
    (this.deps.log ?? ((e, f) => console.log(JSON.stringify({ at: new Date().toISOString(), event: e, ...f }))))(
      event,
      fields,
    );
  }

  /** Slack can deliver the same message twice (mention + channel message, or a retry). */
  private firstTime(key: string): boolean {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    if (this.seen.size > 5000) this.seen.delete(this.seen.values().next().value as string);
    return true;
  }

  private markSpoken(key: string): void {
    if (this.spoken.has(key)) return;
    this.spoken.add(key);
    this.deps.threads.write([...this.spoken].slice(-5000));
  }

  /** One message at a time per thread, so replies never cross. */
  private inOrder<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(key) ?? Promise.resolve();
    const next = previous.then(task, task);
    const tail = next.catch(() => undefined);
    this.queues.set(key, tail);
    void tail.then(() => {
      if (this.queues.get(key) === tail) this.queues.delete(key);
    });
    return next;
  }

  async handle(msg: IncomingMessage): Promise<Outcome> {
    const { config } = this.deps;
    const outcome = await this.process(msg).catch((error: unknown): Outcome => {
      return { action: "error", error: error instanceof Error ? error.message : String(error) };
    });
    this.log("message", {
      channel: msg.channel,
      ts: msg.ts,
      action: outcome.action,
      ...("reason" in outcome ? { reason: outcome.reason } : {}),
      ...("error" in outcome ? { error: outcome.error } : {}),
      ...(this.deps.logContent && "text" in outcome ? { text: outcome.text } : {}),
      spentToday: Number(this.deps.budget.spentToday().toFixed(4)),
      mode: config.behavior.mode,
    });
    return outcome;
  }

  private async process(msg: IncomingMessage): Promise<Outcome> {
    const { config, slack, dir, budget } = this.deps;
    const { behavior } = config;
    if (behavior.mode === "off") return { action: "ignored", reason: "agent is off" };

    const decision = route(msg, {
      botUserId: this.deps.botUserId,
      denyChannels: config.access.denyChannels,
      ambientChannels: behavior.ambient.channels,
      followThreads: behavior.followThreads,
      hasSpokenIn: (key) => this.spoken.has(key),
      ignoreUsers: this.deps.siblings,
    });
    if (decision.kind === "ignore") return { action: "ignored", reason: decision.reason };
    if (!isAddressed(decision) && this.deps.calledElsewhere?.(msg)) {
      return { action: "ignored", reason: "addressed to another agent" };
    }
    if (!this.firstTime(`${msg.channel}:${msg.ts}`)) return { action: "ignored", reason: "duplicate" };

    const conversation = await dir.conversation(msg.channel);
    if (conversation.isExtShared && !behavior.allowSharedChannels) {
      return { action: "ignored", reason: "channel shared with another organisation" };
    }

    const addressed = isAddressed(decision);
    const live = behavior.mode === "on";
    const replyThread =
      conversation.type === "dm" ? msg.threadTs : behavior.replyInThreads ? (msg.threadTs ?? msg.ts) : msg.threadTs;
    const key = threadKey(msg.channel, msg.threadTs ?? msg.ts);

    // Spending cap, checked before any model call.
    const state = budget.state();
    if (state === "exhausted") {
      if (addressed && live && !this.budgetNotices.has(key)) {
        this.budgetNotices.add(key);
        await slack.chat.postMessage({ channel: msg.channel, thread_ts: replyThread, text: config.messages.budgetReached });
      }
      return { action: "budget" };
    }
    if (!addressed) {
      if (state === "addressed_only") return { action: "ignored", reason: "budget: addressed messages only" };
      if (this.hourly.count("all") >= behavior.ambient.maxPerHour) {
        return { action: "ignored", reason: "hourly cap on unprompted replies" };
      }
      if (this.perThread.count(key) >= behavior.ambient.maxPerThread) {
        return { action: "ignored", reason: "per-thread cap on unprompted replies" };
      }
    }

    return this.inOrder(key, async (): Promise<Outcome> => {
      const ack = addressed && live && behavior.acknowledgeReaction ? behavior.acknowledgeReaction : undefined;
      if (ack) await this.react("add", msg, ack);
      try {
        const requester = await dir.user(msg.user!);
        const isAdmin = config.access.admins.includes(requester.id);
        const permalink = dir.permalink(msg.channel, msg.ts, msg.threadTs);

        const toolbox = buildTools({
          config,
          slack,
          botToken: this.deps.botToken,
          fetchFile: this.deps.fetchFile,
          userSlack: this.deps.userSlack,
          userTokenOwner: this.deps.userTokenOwner,
          dir,
          visibility: this.deps.visibility,
          memory: this.deps.memory,
          courrier: this.deps.courrier,
          approvals: this.deps.approvals,
          botUserId: this.deps.botUserId,
          requester: { id: requester.id, isAdmin },
          conversation,
          threadTs: replyThread,
          messagePermalink: permalink,
          live,
        });

        const system = buildSystemPrompt(config, {
          search: toolbox.names.includes("slack_search"),
          web: config.access.web,
          mcp: config.access.mcpServers.map((s) => s.name),
        });

        const text = msg.text.replaceAll(`<@${this.deps.botUserId}>`, `@${config.agent.name}`).trim();
        const turn = buildTurn(config, {
          now: new Date(),
          route: decision.kind,
          conversation,
          requester: { id: requester.id, name: requester.name, title: requester.title, isAdmin },
          notes: this.deps.memory.search(text, msg.channel, 8),
          ...(await this.earlierMessages(msg, live)),
          message: { text, ts: msg.ts, permalink },
          files: (msg.files ?? []).map((f) => ({
            id: f.id,
            name: f.name ?? f.id,
            mimetype: f.mimetype ?? "unknown",
            size: f.size ?? 0,
          })),
        });

        // Credentials pasted in a channel are masked before anything is sent to the model.
        const content: ContentBlock[] = [...(await this.images(msg)), { type: "text", text: redactSecrets(turn) }];
        const result = await this.deps.runAgent({ config, system, content, toolbox });
        budget.record(costUsd(result.usage, config.model.pricing));

        const parsed = parseDecision(result.text);
        if (parsed.silent) return { action: "silent", reason: "the agent chose to stay silent" };
        if (!addressed) {
          // Nobody asked: anything short of a confident, non-empty answer means silence.
          if (result.stopReason === "refusal") return { action: "silent", reason: "declined, and nobody asked" };
          if (!parsed.text) return { action: "silent", reason: "nothing to say" };
          if ((parsed.confidence ?? 0) < behavior.ambient.minConfidence) {
            return { action: "silent", reason: `confidence ${parsed.confidence ?? "missing"} below threshold` };
          }
        }
        // Someone asked and the model wrote nothing (for instance, it ran out of steps): say so.
        const body = parsed.text || config.messages.error;
        const reply = clampReply(toSlackMrkdwn(redactSecrets(body)), behavior.maxReplyChars);

        if (!live) {
          this.draft({ channel: msg.channel, ts: msg.ts, route: decision.kind, reply });
          return { action: "drafted", text: reply };
        }
        await slack.chat.postMessage({
          channel: msg.channel,
          thread_ts: replyThread,
          text: reply,
          unfurl_links: false,
          unfurl_media: false,
        });
        this.markSpoken(threadKey(msg.channel, replyThread ?? msg.ts));
        if (!addressed) {
          this.hourly.hit("all");
          this.perThread.hit(key);
        }
        this.deps.onReply?.({
          channel: msg.channel,
          threadTs: replyThread,
          botUserId: this.deps.botUserId,
          text: reply,
          addressed,
          conversation,
        });
        return { action: "replied", text: reply };
      } catch (error) {
        if (addressed && live) {
          await slack.chat
            .postMessage({ channel: msg.channel, thread_ts: replyThread, text: config.messages.error })
            .catch(() => undefined);
        }
        throw error;
      } finally {
        if (ack) await this.react("remove", msg, ack);
      }
    });
  }

  private async react(op: "add" | "remove", msg: IncomingMessage, name: string): Promise<void> {
    try {
      await this.deps.slack.reactions[op]({ channel: msg.channel, timestamp: msg.ts, name });
    } catch {
      // A missing reaction is not worth failing a reply for.
    }
  }

  /** What was said before the new message: the thread, or the last few messages. */
  private async earlierMessages(msg: IncomingMessage, live: boolean): Promise<{ transcript: string[]; unread: boolean }> {
    const { slack, dir, config } = this.deps;
    const read = async (): Promise<RawMessage[]> => {
      if (msg.threadTs) {
        const res = await slack.conversations.replies({ channel: msg.channel, ts: msg.threadTs, limit: 60 });
        return (res.messages ?? []) as RawMessage[];
      }
      const res = await slack.conversations.history({
        channel: msg.channel,
        latest: msg.ts,
        inclusive: false,
        limit: msg.channelType === "im" ? 12 : 8,
      });
      return ((res.messages ?? []) as RawMessage[]).slice().reverse();
    };
    let messages: RawMessage[] = [];
    // Not a member of this conversation: the agent is told so, and asks to be added (see "Know where you are").
    let unread = false;
    try {
      messages = await read();
    } catch (error) {
      unread = notAMember(error);
      // Joining a channel is visible to its members: only when live.
      if (live && slackErrorCode(error) === "not_in_channel") {
        try {
          await slack.conversations.join({ channel: msg.channel });
          messages = await read();
          unread = false;
        } catch {
          // Answer without context rather than not at all.
        }
      }
    }
    const transcript = await renderTranscript(
      dir,
      messages.filter((m) => m.ts !== msg.ts),
      { botUserId: this.deps.botUserId, timezone: config.timezone },
    );
    return { transcript, unread };
  }

  /** Images attached to the new message, so the agent can look at a screenshot. */
  private async images(msg: IncomingMessage): Promise<ContentBlock[]> {
    const blocks: ContentBlock[] = [];
    for (const file of msg.files ?? []) {
      if (blocks.length >= 3) break;
      if (!file.mimetype || !IMAGE_TYPES.has(file.mimetype)) continue;
      if (!file.urlPrivate && !this.deps.fetchFile) continue;
      try {
        const fetchFile = this.deps.fetchFile ?? slackFiles(this.deps.botToken);
        const { bytes, contentType } = await fetchFile({ id: file.id, url: file.urlPrivate }, 3_500_000);
        if (!contentType.startsWith("image/")) continue;
        blocks.push({
          type: "image",
          source: { type: "base64", media_type: file.mimetype as ImageType, data: bytes.toString("base64") },
        });
      } catch {
        // Skip an image that cannot be fetched; the file is still listed in the turn.
      }
    }
    return blocks;
  }

  /** Listen mode: keep what the agent would have said, for review. */
  private draft(entry: Record<string, unknown>): void {
    mkdirSync(this.deps.dataDir, { recursive: true });
    appendFileSync(
      path.join(this.deps.dataDir, "drafts.jsonl"),
      `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`,
    );
  }

  /** The agent's card, as plain Slack text. Used when it joins a channel. */
  introduction(): string {
    const { agent, messages } = this.deps.config;
    const lead = messages.intro
      .replace("{name}", agent.name)
      .replace("{role}", agent.role.trim())
      .replace("{whenToAsk}", agent.whenToAsk.trim());
    if (agent.examples.length === 0) return lead;
    return `${lead}\n${messages.introExamples}\n${agent.examples.map((e) => `• ${e}`).join("\n")}`;
  }
}
