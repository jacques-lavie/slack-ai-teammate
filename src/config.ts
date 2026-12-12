import { existsSync, readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { MBTI_TYPES } from "./mbti.js";

const slackUserId = z
  .string()
  .regex(/^[UW][A-Z0-9]{2,}$/, "expected a Slack user ID such as U0123ABCDEF");
const slackChannelId = z
  .string()
  .regex(/^[CGD][A-Z0-9]{2,}$/, "expected a Slack channel ID such as C0123ABCDEF");
const mbti = z.enum(MBTI_TYPES);

const toolPolicy = z
  .object({
    enabled: z.boolean().optional(),
    /** Who may trigger the tool. */
    audience: z.enum(["everyone", "admins"]).optional(),
    /** auto: runs straight away. ask: the requester confirms. admin: an admin confirms. */
    approval: z.enum(["auto", "ask", "admin"]).optional(),
  })
  .strict();

export type ToolPolicyOverride = z.infer<typeof toolPolicy>;

const configSchema = z
  .object({
    /** The agent's card: who it is, what it is for, how it sounds. */
    agent: z
      .object({
        name: z.string().min(1),
        /** Used for grammatical agreement in gendered languages. */
        pronouns: z.enum(["she", "he", "they"]).default("they"),
        /** One sentence, first person: what the agent does. */
        role: z.string().min(1),
        /** One sentence, first person or imperative: when to come to it. */
        whenToAsk: z.string().min(1),
        /** A few words: the character, as a colleague would describe it. */
        character: z.string().min(1),
        /** Second person, a few sentences: how the agent speaks. */
        voice: z.string().min(1),
        /** Two to four requests it handles well. Shown in its introduction. */
        examples: z.array(z.string()).max(6).default([]),
        /** Optional: domain knowledge the agent should bring. */
        expertise: z.string().optional(),
        /** Things the agent must never do or discuss. */
        never: z.array(z.string()).default([]),
        emoji: z.boolean().default(false),
      })
      .strict(),

    company: z
      .object({
        name: z.string().default("the team"),
        about: z.string().optional(),
      })
      .strict()
      .prefault({}),

    /** Language of the replies: a language name ("French"), or "auto" to follow the person. */
    language: z.string().default("auto"),
    timezone: z.string().default("UTC"),

    /** The person the team reports to. Their profile sets the house style. */
    leader: z
      .object({
        slackUserId: slackUserId.optional(),
        mbti: mbti.optional(),
        /** mirror: write the way they like. complement: cover their blind spots. */
        mode: z.enum(["mirror", "complement", "both"]).default("both"),
        /** everyone: house style for all replies. leader: only when answering them. */
        scope: z.enum(["everyone", "leader"]).default("everyone"),
        /** Free text. Takes precedence over what the type suggests. */
        notes: z.string().optional(),
      })
      .strict()
      .optional(),

    /** Optional per-person styles. Applied when that person is the one asking. */
    people: z
      .array(
        z
          .object({
            slackUserId,
            mbti: mbti.optional(),
            notes: z.string().optional(),
          })
          .strict(),
      )
      .default([]),

    behavior: z
      .object({
        /** off: ignores everything. listen: thinks but posts nothing. on: live. */
        mode: z.enum(["off", "listen", "on"]).default("on"),
        replyInThreads: z.boolean().default(true),
        /** Reaction added while working on an addressed message. false to disable. */
        acknowledgeReaction: z.union([z.string(), z.literal(false)]).default("eyes"),
        maxReplyChars: z.number().int().min(200).max(3500).default(900),
        /** Keep answering in a thread it already spoke in, without a new mention. */
        followThreads: z.boolean().default(true),
        introduceOnJoin: z.boolean().default(true),
        allowSharedChannels: z.boolean().default(false),
        /** Unprompted replies: off unless channels are listed here ("*" = every public channel). */
        ambient: z
          .object({
            channels: z.array(z.union([slackChannelId, z.literal("*")])).default([]),
            minConfidence: z.number().min(0).max(100).default(80),
            maxPerHour: z.number().int().min(0).default(6),
            maxPerThread: z.number().int().min(0).default(5),
          })
          .strict()
          .prefault({}),
      })
      .strict()
      .prefault({}),

    access: z
      .object({
        /** People allowed to trigger admin-only tools and to approve "admin" actions. */
        admins: z.array(slackUserId).default([]),
        /** Channels the agent never reads and never answers in. */
        denyChannels: z.array(slackChannelId).default([]),
        /** Per-tool overrides, keyed by tool name. */
        tools: z.record(z.string(), toolPolicy).default({}),
        /** Anthropic-hosted web search and web fetch. */
        web: z.boolean().default(true),
        /** Hosts the http_get tool may call. Empty: the tool is not offered. */
        http: z
          .array(
            z
              .object({
                host: z.string().min(1),
                /** Name of an environment variable whose value is sent as the Authorization header. */
                authEnv: z.string().optional(),
              })
              .strict(),
          )
          .default([]),
        /** Remote MCP servers, called by Anthropic's MCP connector. Admin-only unless stated. */
        mcpServers: z
          .array(
            z
              .object({
                name: z.string().regex(/^[a-zA-Z0-9_-]+$/),
                url: z.string().url(),
                /** Name of an environment variable holding the bearer token. */
                tokenEnv: z.string().optional(),
                audience: z.enum(["everyone", "admins"]).default("admins"),
              })
              .strict(),
          )
          .default([]),
      })
      .strict()
      .prefault({}),

    budget: z
      .object({
        dailyUsd: z.number().positive().default(10),
        /** From this share of the budget, only addressed messages are handled. */
        addressedOnlyAt: z.number().min(0).max(1).default(0.8),
      })
      .strict()
      .prefault({}),

    model: z
      .object({
        id: z.string().default("claude-opus-5-5"),
        effort: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
        maxTokens: z.number().int().min(1024).default(16000),
        maxIterations: z.number().int().min(1).max(50).default(12),
        /** Server-side fallback when the model declines a request. */
        fallbacks: z.enum(["default", "off"]).default("default"),
        /** USD per million tokens, used for the daily budget. Defaults: Claude Opus 5.5. */
        pricing: z
          .object({
            inputPerMTok: z.number().nonnegative().default(4),
            outputPerMTok: z.number().nonnegative().default(20),
            cacheReadPerMTok: z.number().nonnegative().default(0.2),
            cacheWritePerMTok: z.number().nonnegative().default(5),
            webSearchPerRequest: z.number().nonnegative().default(0.01),
          })
          .strict()
          .prefault({}),
      })
      .strict()
      .prefault({}),

    /** Fixed sentences the agent posts without calling the model. */
    messages: z
      .object({
        error: z.string().default("I could not answer that (technical error). Please try again in a moment."),
        budgetReached: z.string().default("I have reached my spending limit for today, so I am pausing until tomorrow."),
        refused: z.string().default("I cannot help with that one."),
        approvalPrompt: z.string().default("Before I do this, I need a go-ahead from {approver}:"),
        approve: z.string().default("Go ahead"),
        decline: z.string().default("Don't"),
        approved: z.string().default("Approved by {user}."),
        declined: z.string().default("Declined by {user}."),
        expired: z.string().default("No answer, so I did nothing."),
        notYours: z.string().default("Only {approver} can answer this one."),
        intro: z.string().default("Hi, I'm {name}, an AI teammate. {role} {whenToAsk}"),
        introExamples: z.string().default("For example:"),
        disclosure: z
          .string()
          .default("{name} is an AI. Messages addressed to it are sent to Anthropic's API to write its replies."),
      })
      .strict()
      .prefault({}),
  })
  .strict();

export type Config = z.infer<typeof configSchema>;

export function parseConfig(raw: unknown): Config {
  const result = configSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid agent config:\n${issues}`);
  }
  return result.data;
}

export function loadConfig(file: string): Config {
  if (!existsSync(file)) {
    throw new Error(
      `Config file not found: ${file}. Copy config/agent.example.yaml to config/agent.yaml and edit it.`,
    );
  }
  return parseConfig(parseYaml(readFileSync(file, "utf8")));
}

export interface Env {
  slackBotToken: string;
  slackAppToken: string;
  slackUserToken?: string;
  configFile: string;
  dataDir: string;
  logContent: boolean;
}

/** Load .env if present (Node >= 20.12), without overriding the real environment. */
export function loadDotEnv(file = ".env"): void {
  if (existsSync(file)) process.loadEnvFile(file);
}

export function loadEnv(env: NodeJS.ProcessEnv = process.env): Env {
  const required = (key: string, prefix: string): string => {
    const value = env[key];
    if (!value) throw new Error(`Missing environment variable ${key}. See .env.example.`);
    if (!value.startsWith(prefix)) throw new Error(`${key} should start with "${prefix}".`);
    return value;
  };
  return {
    slackBotToken: required("SLACK_BOT_TOKEN", "xoxb-"),
    slackAppToken: required("SLACK_APP_TOKEN", "xapp-"),
    slackUserToken: env.SLACK_USER_TOKEN || undefined,
    configFile: env.AGENT_CONFIG || "config/agent.yaml",
    dataDir: env.DATA_DIR || "data",
    logContent: env.LOG_CONTENT === "1",
  };
}
