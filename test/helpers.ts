import type { WebClient } from "@slack/web-api";
import { parseConfig, type Config } from "../src/config.js";

type DeepPartial<T> = { [K in keyof T]?: NonNullable<T[K]> extends object ? DeepPartial<NonNullable<T[K]>> : T[K] };

export function makeConfig(overrides: DeepPartial<Config> = {}): Config {
  return parseConfig({
    ...overrides,
    agent: {
      name: "LucIA",
      role: "I answer questions about the project.",
      whenToAsk: "Ask me where things stand.",
      character: "calm and precise",
      voice: "You speak plainly.",
      ...(overrides.agent ?? {}),
    },
  });
}

export interface Call {
  method: string;
  args: Record<string, unknown>;
}

export interface FakeSlackOptions {
  /** Conversation info by channel ID. Unknown IDs are public channels. */
  conversations?: Record<string, Record<string, unknown>>;
  members?: Record<string, string[]>;
  history?: Record<string, unknown[]>;
  /** Thread messages by "channel:thread_ts". */
  replies?: Record<string, unknown[]>;
  /** Conversations the agent was never added to: reading them fails the way Slack fails for a private channel. */
  notAMember?: string[];
  /** Real names by user ID. Unknown IDs are called "Person <ID>". */
  users?: Record<string, string>;
}

/** A stand-in for Slack's WebClient that records every call. */
export function fakeSlack(options: FakeSlackOptions = {}): { client: WebClient; calls: Call[] } {
  const calls: Call[] = [];
  const record =
    (method: string, result: (args: Record<string, unknown>) => unknown = () => ({ ok: true })) =>
    async (args: Record<string, unknown> = {}) => {
      calls.push({ method, args });
      return result(args);
    };
  const closed = (a: Record<string, unknown>): void => {
    if (options.notAMember?.includes(a.channel as string)) throw Object.assign(new Error("channel_not_found"), { data: { error: "channel_not_found" } });
  };
  const client = {
    chat: {
      postMessage: record("chat.postMessage", () => ({ ok: true, ts: "1700000000.000900" })),
      update: record("chat.update"),
      postEphemeral: record("chat.postEphemeral"),
      scheduleMessage: record("chat.scheduleMessage"),
    },
    reactions: { add: record("reactions.add"), remove: record("reactions.remove") },
    conversations: {
      info: record("conversations.info", (a) => ({
        channel: options.conversations?.[a.channel as string] ?? { id: a.channel, name: "general", is_channel: true },
      })),
      members: record("conversations.members", (a) => ({ members: options.members?.[a.channel as string] ?? [] })),
      history: record("conversations.history", (a) => (closed(a), { messages: options.history?.[a.channel as string] ?? [] })),
      replies: record("conversations.replies", (a) => (closed(a), {
        messages: options.replies?.[`${a.channel as string}:${a.ts as string}`] ?? [],
      })),
      list: record("conversations.list", () => ({ channels: [] })),
      join: record("conversations.join"),
      open: record("conversations.open", () => ({ channel: { id: "D0ADMIN0000" } })),
    },
    users: {
      info: record("users.info", (a) => ({
        user: { id: a.user, real_name: options.users?.[a.user as string] ?? `Person ${a.user as string}` },
      })),
      list: record("users.list", () => ({ members: [] })),
    },
    files: { info: record("files.info", () => ({ file: undefined })) },
    search: { messages: record("search.messages", () => ({ messages: { matches: [] } })) },
  };
  return { client: client as unknown as WebClient, calls };
}

/** Looks like a credential to the redactor, without being one (and without tripping secret scanners). */
export const fakeToken = (prefix: string, length = 40): string => prefix + "A1b2".repeat(Math.ceil(length / 4)).slice(0, length);
