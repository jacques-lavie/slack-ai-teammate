/** The parts of a Slack message event the agent needs. */
export interface IncomingMessage {
  channel: string;
  /** "channel" (public), "group" (private), "im" or "mpim". */
  channelType?: string;
  user?: string;
  text: string;
  ts: string;
  threadTs?: string;
  subtype?: string;
  botId?: string;
  files?: SlackFileRef[];
}

export interface SlackFileRef {
  id: string;
  name?: string;
  mimetype?: string;
  size?: number;
  urlPrivate?: string;
}

/**
 * How a message reached the agent:
 *  - mention / dm: someone is talking to it, it always answers;
 *  - thread_follow: a new message in a thread it already spoke in;
 *  - ambient: nobody asked, the agent may speak only if it is sure it helps.
 */
export type Route =
  | { kind: "ignore"; reason: string }
  | { kind: "mention" | "dm" | "thread_follow" | "ambient" };

export interface RouteContext {
  botUserId: string;
  denyChannels: string[];
  ambientChannels: string[];
  followThreads: boolean;
  /** Has the agent already posted in this thread? */
  hasSpokenIn: (threadKey: string) => boolean;
  /** User IDs of the other agents of this process. Turns between agents are queued by the code, never by Slack events. */
  ignoreUsers?: string[];
}

const HANDLED_SUBTYPES = new Set([undefined, "file_share", "thread_broadcast"]);

export const threadKey = (channel: string, threadTs: string): string => `${channel}:${threadTs}`;

/** Decide, without calling a model, whether a message deserves the agent's attention. */
export function route(msg: IncomingMessage, ctx: RouteContext): Route {
  if (msg.botId || msg.subtype === "bot_message") return { kind: "ignore", reason: "bot message" };
  if (!msg.user) return { kind: "ignore", reason: "no author" };
  if (msg.user === ctx.botUserId) return { kind: "ignore", reason: "own message" };
  if (ctx.ignoreUsers?.includes(msg.user)) return { kind: "ignore", reason: "another agent" };
  if (!HANDLED_SUBTYPES.has(msg.subtype)) return { kind: "ignore", reason: `subtype ${msg.subtype}` };
  if (!msg.text.trim() && !(msg.files && msg.files.length > 0)) return { kind: "ignore", reason: "empty" };
  if (ctx.denyChannels.includes(msg.channel)) return { kind: "ignore", reason: "denied channel" };

  if (msg.channelType === "im") return { kind: "dm" };
  if (msg.text.includes(`<@${ctx.botUserId}>`)) return { kind: "mention" };

  if (ctx.followThreads && msg.threadTs && ctx.hasSpokenIn(threadKey(msg.channel, msg.threadTs))) {
    return { kind: "thread_follow" };
  }

  // Unprompted replies only in public channels that were opted in.
  const ambient = ctx.ambientChannels.includes("*") || ctx.ambientChannels.includes(msg.channel);
  if (ambient && msg.channelType === "channel") return { kind: "ambient" };

  return { kind: "ignore", reason: "not addressed" };
}

export const isAddressed = (route: Route): boolean => route.kind === "mention" || route.kind === "dm";
