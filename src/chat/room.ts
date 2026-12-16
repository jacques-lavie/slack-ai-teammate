import { ARCHETYPES, archetypeConfig, type Archetype } from "../archetypes.js";
import { parseConfig, type Config } from "../config.js";
import { enforceOpinionOnly } from "../founder.js";
import { clampReply, parseDecision } from "../humanize.js";
import { DEBATS_PAR_DISCIPLINE, DEFAULT_GUEST, GUESTS, type Guest } from "../invites/index.js";
import { TEAM_PRINCIPLE } from "../principle.js";
import { buildIdentity } from "../prompt.js";
import { redactSecrets } from "../redact.js";
import { buildGuestSystemPrompt, buildGuestTurn, findInvitations, guestLabel, guestSignature } from "../salon.js";
import type { JsonStore } from "../store.js";
import { escapeRegExp, fold } from "../text.js";

/**
 * Le chat: a room of one's own, for those who have no Slack, no Teams and no Mattermost.
 *
 * `npm run chat` opens a small chat in the browser, on this computer. The guests of the salon
 * and the ready-made agents are all there: invite one ("invite Zeus", "CamélIA, here is a photo
 * of my office"), or let two of them argue a question between themselves. In the channel
 * #salon, a message that names nobody is answered by the house guest: Nietzsche.
 *
 * The software is free. The model is yours to choose: Claude with an API key, or a model that
 * runs on your own machine through Ollama, which costs nothing.
 *
 * This file is the room itself, with no network in it: who is called, what they are told, what
 * is kept. The server (server.ts) only carries messages to and from the page.
 */
export interface ChatImage {
  mediaType: "image/png" | "image/jpeg" | "image/gif" | "image/webp";
  /** Base64, without the "data:" prefix. */
  data: string;
}

/** What the room asks of a model: one system prompt, one turn, perhaps one image. */
export type ChatModel = (request: { system: string; text: string; image?: ChatImage }) => Promise<string>;

export interface ChatMessage {
  id: number;
  channel: string;
  at: string;
  author: string;
  kind: "human" | "guest" | "agent" | "room";
  text: string;
  /** For a guest or an agent: the line that says what it is. Written by the code. */
  signature?: string;
  image?: true;
}

export interface Participant {
  id: string;
  label: string;
  /** What to write to call it: "Nietzsche", "INFP", "CamélIA". */
  call: string;
  kind: "guest" | "agent";
  family: string;
  signature: string;
  system: string;
}

export interface ChatState {
  channels: string[];
  messages: ChatMessage[];
  /** Model calls per day (UTC), so that a loop left running does not empty a wallet. */
  calls: Record<string, number>;
}

export const emptyChatState = (): ChatState => ({ channels: ["salon", "general"], messages: [], calls: {} });

export interface ChatRoomDeps {
  config: Config;
  model: ChatModel;
  store: JsonStore<ChatState>;
  maxCallsPerDay?: number;
  now?: () => Date;
}

const CHANNEL = /^[a-z0-9][a-z0-9-]{0,30}$/;
export const MAX_DEBATE_ROUNDS = 4;

const agentSystem = (a: Archetype, config: Config): string => {
  const own = parseConfig({ ...archetypeConfig(a), company: { name: config.company.name } });
  const max = config.salon?.maxReplyChars ?? 700;
  return [
    buildIdentity(own),
    TEAM_PRINCIPLE,
    [
      "# Here",
      "You are in a small chat room, with people and with other AIs. Answer the message addressed to you: lead with the answer, " +
        `three to six sentences, never more than ${max} characters.`,
      "- You have no tools here: you read the conversation in front of you, and an image when one is attached. Nothing else.",
      "- You are an AI and you say so if asked. A line that names you is added above your reply by the program: do not write one.",
      "- You give an opinion, never a decision in someone's name. Never write out a secret.",
      "- When another AI has just spoken, you may take up one point of theirs, courteously, once.",
      "- Reply in the language of the message. If, on reading it, nobody is actually talking to you, reply with exactly [[silent]].",
    ].join("\n"),
  ].join("\n\n");
};

/** Everyone a room can call: the guests of the salon, and the ready-made agents under their first name. */
export function buildParticipants(config: Config, guests: readonly Guest[] = GUESTS, agents: readonly Archetype[] = ARCHETYPES): Participant[] {
  return [
    ...guests.map(
      (g): Participant => ({ id: g.slug, label: guestLabel(g), call: g.callOnlyBy?.[0] ?? g.name, kind: "guest", family: g.family, signature: guestSignature(config, g), system: buildGuestSystemPrompt(config, g) }),
    ),
    ...agents.map(
      (a): Participant => ({
        id: `agent-${a.slug}`,
        label: a.name,
        call: a.name,
        kind: "agent",
        family: "agents",
        signature: `_${a.name} · ${a.title.en} · an AI. An opinion, never a decision._`,
        system: agentSystem(a, config),
      }),
    ),
  ];
}

/**
 * What is kept of what the model wrote: nothing when it chose silence, never a decision in
 * someone's name, never a secret, never more than the length of a reply of le salon.
 * The room uses it, and so does the open demo of the site (src/demo.ts).
 */
export function keepReply(config: Config, raw: string): string | undefined {
  const parsed = parseDecision(raw);
  if (parsed.silent || !parsed.text) return undefined;
  const guarded = enforceOpinionOnly(parsed.text.replace(/<[@!][^>]+>/g, "").trim());
  return clampReply(redactSecrets(guarded.text || config.messages.opinionOnly), config.salon?.maxReplyChars ?? 700);
}

export class ChatRoom {
  readonly participants: Participant[];
  private readonly guests: readonly Guest[];
  private readonly listeners = new Set<(message: ChatMessage) => void>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: ChatRoomDeps, guests: readonly Guest[] = GUESTS, agents: readonly Archetype[] = ARCHETYPES) {
    this.guests = guests;
    this.participants = buildParticipants(deps.config, guests, agents);
  }

  private now(): Date {
    return (this.deps.now ?? (() => new Date()))();
  }

  state(): ChatState {
    return this.deps.store.read();
  }

  onMessage(listener: (message: ChatMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  openChannel(name: string): string {
    const channel = fold(name).replace(/^#/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!CHANNEL.test(channel)) throw new Error("A channel name is one to thirty letters, digits or hyphens.");
    this.deps.store.update((s) => (s.channels.includes(channel) ? s : { ...s, channels: [...s.channels, channel] }));
    return channel;
  }

  private add(message: Omit<ChatMessage, "id" | "at">): ChatMessage {
    let added!: ChatMessage;
    this.deps.store.update((s) => {
      added = { ...message, id: (s.messages.at(-1)?.id ?? 0) + 1, at: this.now().toISOString() };
      // The room keeps its last two thousand messages.
      return { ...s, messages: [...s.messages, added].slice(-2000) };
    });
    for (const listener of this.listeners) listener(added);
    return added;
  }

  private thread(channel: string, before: number): string[] {
    return this.state()
      .messages.filter((m) => m.channel === channel && m.id < before && m.kind !== "room")
      .slice(-12)
      .map((m) => `[${m.author}] ${m.text}`);
  }

  /** Who a message calls: guests by invitation, agents by their first name; in #salon, the house guest when nobody is named. */
  called(channel: string, text: string): Participant[] {
    const salon = this.deps.config.salon;
    const max = salon?.maxGuestsPerMessage ?? 2;
    const byId = (id: string): Participant | undefined => this.participants.find((p) => p.id === id);
    const guests = findInvitations(text, this.guests, max).map((i) => byId(i.guest.slug));
    const plain = fold(text);
    const agents = this.participants.filter((p) => p.kind === "agent" && new RegExp(`(?<![a-z0-9])${escapeRegExp(fold(p.label))}(?![a-z0-9])`, "u").test(plain));
    const all = [...guests, ...agents].filter((p): p is Participant => p !== undefined).slice(0, max + 1);
    if (all.length > 0) return all;
    const fallback = salon?.defaultGuest || DEFAULT_GUEST;
    const unnamed = findInvitations(text, this.guests, 1, fallback).map((i) => byId(i.guest.slug));
    if (unnamed[0]) return [unnamed[0]];
    return channel === "salon" && byId(fallback) ? [byId(fallback)!] : [];
  }

  private async ask(p: Participant, turn: { channel: string; requester: string; message: string; before: number; also: string[]; justSaid: { name: string; text: string }[]; image?: ChatImage }): Promise<string | undefined> {
    const day = this.now().toISOString().slice(0, 10);
    const cap = this.deps.maxCallsPerDay ?? 300;
    if ((this.state().calls[day] ?? 0) >= cap) throw new Error(`The room has reached its ${cap} model calls for today.`);
    this.deps.store.update((s) => ({ ...s, calls: { [day]: (s.calls[day] ?? 0) + 1 } }));
    const config = this.deps.config;
    const timesAnswered = this.state().messages.filter((m) => m.channel === turn.channel && m.author === p.label).length;
    const text = buildGuestTurn(config, {
      now: this.now(),
      how: "invited",
      conversation: { type: "public_channel", name: turn.channel },
      requester: { name: turn.requester },
      alsoInvited: turn.also,
      thread: this.thread(turn.channel, turn.before),
      message: turn.message,
      justSaid: turn.justSaid,
      timesAnswered,
    });
    const raw = await this.deps.model({ system: p.system, text: redactSecrets(text), ...(turn.image ? { image: turn.image } : {}) });
    return keepReply(config, raw);
  }

  /** One thing at a time: two messages sent together are answered in the order they arrived. */
  private inOrder<T>(task: () => Promise<T>): Promise<T> {
    const next = this.queue.then(task, task);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** A person writes. Whoever the message calls answers, in the order they are named. */
  say(input: { channel: string; author: string; text: string; image?: ChatImage }): Promise<ChatMessage[]> {
    return this.inOrder(async () => {
      const channel = this.openChannel(input.channel);
      const author = input.author.trim().slice(0, 40) || "Someone";
      const text = input.text.trim().slice(0, 4000);
      if (!text && !input.image) return [];
      const human = this.add({ channel, author, kind: "human", text: text || "(an image)", ...(input.image ? { image: true as const } : {}) });
      const out = [human];
      const called = this.called(channel, text);
      const justSaid: { name: string; text: string }[] = [];
      for (const p of called) {
        try {
          const reply = await this.ask(p, {
            channel,
            requester: author,
            message: text || "(an image is attached)",
            before: human.id,
            also: called.filter((o) => o !== p).map((o) => o.label),
            justSaid,
            ...(input.image ? { image: input.image } : {}),
          });
          if (!reply) continue;
          out.push(this.add({ channel, author: p.label, kind: p.kind, text: reply, signature: p.signature }));
          justSaid.push({ name: p.label, text: reply });
        } catch (error) {
          out.push(this.add({ channel, author: "la.vie", kind: "room", text: error instanceof Error ? error.message : String(error) }));
          break;
        }
      }
      return out;
    });
  }

  /** Two participants argue a question between themselves, a few rounds, and the last word goes back to the people. */
  debate(input: { channel: string; author: string; participants: [string, string]; question: string; rounds?: number }): Promise<ChatMessage[]> {
    return this.inOrder(async () => {
      const channel = this.openChannel(input.channel);
      const pair = input.participants.map((id) => this.participants.find((p) => p.id === id));
      const [a, b] = pair;
      if (!a || !b || a === b) throw new Error("A debate takes two different participants.");
      const question = input.question.trim().slice(0, 600);
      if (!question) throw new Error("A debate takes a question.");
      const rounds = Math.max(1, Math.min(MAX_DEBATE_ROUNDS, Math.floor(input.rounds ?? 2)));
      const author = input.author.trim().slice(0, 40) || "Someone";
      const opening = this.add({ channel, author, kind: "human", text: `${a.label} · ${b.label} : ${question}` });
      const out = [opening];
      let last: { name: string; text: string } | undefined;
      try {
        for (let round = 1; round <= rounds; round++) {
          for (const p of [a, b]) {
            const other = p === a ? b : a;
            const message =
              round === 1
                ? question
                : `Round ${round} of ${rounds} on the same question: "${question}". Answer ${other.label}'s last point, briefly and in your own manner: hold what you hold, grant what you would have granted, and do not sum the debate up. Write in the language of the question.`;
            const reply = await this.ask(p, { channel, requester: author, message, before: Number.MAX_SAFE_INTEGER, also: [other.label], justSaid: last ? [last] : [] });
            if (!reply) continue;
            out.push(this.add({ channel, author: p.label, kind: p.kind, text: reply, signature: p.signature }));
            last = { name: p.label, text: reply };
          }
        }
        out.push(this.add({ channel, author: "la.vie", kind: "room", text: this.deps.config.messages.motDeLaFin + " " + question }));
      } catch (error) {
        out.push(this.add({ channel, author: "la.vie", kind: "room", text: error instanceof Error ? error.message : String(error) }));
      }
      return out;
    });
  }

  /** What the page needs to draw itself. */
  describe(): { channels: string[]; participants: Pick<Participant, "id" | "label" | "call" | "kind" | "family">[]; debats: typeof DEBATS_PAR_DISCIPLINE; defaultGuest: string } {
    return {
      channels: this.state().channels,
      participants: this.participants.map(({ id, label, call, kind, family }) => ({ id, label, call, kind, family })),
      debats: DEBATS_PAR_DISCIPLINE,
      defaultGuest: this.deps.config.salon?.defaultGuest || DEFAULT_GUEST,
    };
  }
}
