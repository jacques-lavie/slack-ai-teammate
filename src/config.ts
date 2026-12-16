import { existsSync, readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { AVATAR_STYLES } from "./avatar.js";
import { DEBATE_DEFAULTS } from "./debate.js";
import { MBTI_TYPES } from "./mbti.js";
import { GUEST_FAMILIES } from "./invites/types.js";
import { isHousePrenom, PRENOMS_FRANCAIS, proposePrenom } from "./prenoms.js";
import { VOICE_INTENSITIES, VOICE_PACKS } from "./voice.js";

const slackUserId = z
  .string()
  .regex(/^[UW][A-Z0-9]{2,}$/, "expected a Slack user ID such as U0123ABCDEF");
/** Who reads the guests of le salon. It sets how they speak when `salon.naturalness` is left unset. */
export const GUEST_PROFILES = ["company", "academic"] as const;
export type GuestProfile = (typeof GUEST_PROFILES)[number];
export const PROFILE_NATURALNESS: Record<GuestProfile, number> = { company: 25, academic: 100 };

const slackChannelId = z
  .string()
  .regex(/^[CGD][A-Z0-9]{2,}$/, "expected a Slack channel ID such as C0123ABCDEF");
const mbti = z.enum(MBTI_TYPES);
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected a date such as 2027-08-02");
/** When a Fantôme IA may speak. always: at any time. away: only during the person's leave. never: not at all. */
export const FANTOME_ACTIVATIONS = ["always", "away", "never"] as const;
const fantomeActivation = z.enum(FANTOME_ACTIVATIONS);
/** A sentence the code signs every fantôme message with: it must carry the fantome's first name. */
const signature = (fallback: string) =>
  z
    .string()
    .refine((s) => s.includes("{name}") && s.includes("{member}"), "must contain {name} and {member}")
    .default(fallback);

/** A sentence the code signs every guest message with: it must carry the guest's name, followed by "IA". */
const guestSignature = (fallback: string) =>
  z
    .string()
    .refine((s) => s.includes("{name} IA"), 'must contain "{name} IA"')
    .default(fallback);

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
        /** A first name. Left out, the first free name of `prenoms` is used. */
        name: z.string().min(1).optional(),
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
        /** Optional ready-made voice, on top of `voice`. See voice.ts. */
        voicePack: z.enum(VOICE_PACKS).optional(),
        /** How strong the pack is. discret: understated. marque: pronounced. */
        voiceIntensity: z.enum(VOICE_INTENSITIES).default("discret"),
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

    /**
     * Les prénoms: the first names proposed when an agent has none. French first names with
     * "IA" in capitals by default; give your own list to change language.
     */
    prenoms: z.array(z.string().min(1)).min(1).default([...PRENOMS_FRANCAIS]),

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
        /** Once a year, on one date, one post in one channel: le poete on the first day of spring. Off unless set. */
        yearly: z
          .object({
            /** "MM-DD", read in the timezone of this config. */
            date: z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "MM-DD, for example 03-21"),
            /** A channel ID, or "#name" for a public channel the agent is a member of. */
            channel: z.string().min(1),
            /** What to write that day. */
            brief: z.string().min(10),
            maxChars: z.number().int().min(200).max(3500).default(1500),
          })
          .strict()
          .optional(),
        /**
         * Le courrier: now and then, a private word to the people who asked for it, in a direct
         * message, and to nobody else. "stop" ends it. Written for the Toolsmith and the
         * Psychologist; it works for any agent. Off unless set.
         */
        courrier: z
          .object({
            /** What each letter is. The agent writes it from this and from what the person told it about themselves. */
            brief: z.string().min(10),
            /** Days between two letters to the same person. */
            everyDays: z.number().int().min(1).default(14),
            /** Letters per day (UTC), everyone together. */
            maxPerDay: z.number().int().min(0).default(5),
            /** The hour (0-17) from which letters leave, on working days, in the timezone of this config. Never after 18. */
            hour: z.number().int().min(0).max(17).default(10),
            maxChars: z.number().int().min(200).max(3500).default(900),
            /** Once, in one channel: how the agent tells the team it writes to those who ask. */
            invitation: z
              .object({
                /** A channel ID, or "#name" for a public channel the agent is a member of. */
                channel: z.string().min(1),
                text: z.string().min(10),
              })
              .strict()
              .optional(),
          })
          .strict()
          .optional(),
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

    /**
     * The founder persona: a second agent, with its own Slack app, whose character comes from
     * a card distilled from the founder's own messages (see persona.ts). Absent: no second agent.
     */
    persona: z
      .object({
        /** Its first name. Default: the one on the card. */
        name: z.string().min(1).optional(),
        /** Used for grammatical agreement in gendered languages, and for its avatar. */
        pronouns: z.enum(["she", "he", "they"]).default("they"),
        /** Other spellings people use to call it. */
        aliases: z.array(z.string().min(1)).default([]),
        /** The card, read and approved by a person ("reviewed": true). */
        file: z.string().default("config/persona.json"),
        /** The founder's first name. Only used to tell the agent who it is not. */
        founder: z.string().min(1).optional(),
        voicePack: z.enum(VOICE_PACKS).optional(),
        voiceIntensity: z.enum(VOICE_INTENSITIES).default("discret"),
        maxReplyChars: z.number().int().min(200).max(3500).default(600),
        /** Keep answering in a thread it already spoke in. */
        followThreads: z.boolean().default(true),
        /** Speaking up on its own, on a message that looks like an idea. Off unless channels are listed. */
        spontaneous: z
          .object({
            /** Public channels only ("*" = all of them). Private and shared channels are never eligible. */
            channels: z.array(z.union([slackChannelId, z.literal("*")])).default([]),
            minConfidence: z.number().min(0).max(100).default(85),
            maxPerDay: z.number().int().min(0).default(3),
            maxPerThread: z.number().int().min(0).default(1),
          })
          .strict()
          .prefault({}),
      })
      .strict()
      .optional(),

    /**
     * Les Fantôme IA: an AI stand-in for a member of the team, built from a card distilled from
     * their own work messages and from what they chose to share (see fantome.ts). The member
     * agrees to the card; the company decides here when the fantôme may speak.
     */
    fantomes: z
      .object({
        /** The company-wide rule, by role. Founders: at any time. Members: only while on leave. */
        activation: z
          .object({
            founders: fantomeActivation.default("always"),
            members: fantomeActivation.default("away"),
          })
          .strict()
          .prefault({}),
        maxReplyChars: z.number().int().min(200).max(3500).default(600),
        /** Replies per day (UTC), all fantômes together. */
        maxPerDay: z.number().int().min(0).default(20),
        /** Replies of one fantôme in one thread, per day. */
        maxPerThread: z.number().int().min(0).default(3),
        members: z
          .array(
            z
              .object({
                /** The person the fantôme stands in for. */
                user: slackUserId,
                role: z.enum(["founder", "member"]).default("member"),
                /** The card, read and agreed to by that person ("consent": { "given": true }). */
                file: z.string().min(1),
                /** The fantome's first name. Default: the one on the card. */
                name: z.string().min(2).optional(),
                /** Leave, as inclusive dates in the config's time zone. */
                away: z.array(z.object({ from: isoDay, to: isoDay }).strict()).default([]),
                /** Overrides the company-wide rule for this person. */
                activation: fantomeActivation.optional(),
              })
              .strict(),
          )
          .default([]),
      })
      .strict()
      .optional(),

    /**
     * Le salon: guests a team invites for one subject. "Invite Nietzsche", "qu'en dirait Sun Tzu ?":
     * an AI answers with a reading of the thread through that author's work, under the name
     * "Nietzsche IA", and leaves. A guest has no tools and reads nothing but the thread.
     * Closed unless `enabled: true`. See "npm run salon -- list".
     */
    salon: z
      .object({
        enabled: z.boolean().default(false),
        /** The families let in: auteurs, ecoles, fiction, mbti, pays, disciplines, dieux, types, nations, regards. Default: all of them. */
        families: z.array(z.enum(GUEST_FAMILIES)).default([...GUEST_FAMILIES]),
        /** Or only these guests, by slug. When set, `families` is ignored. */
        only: z.array(z.string().min(1)).default([]),
        /** Who answers when a message invites the salon without naming anyone ("invite quelqu'un"). Empty: nobody. */
        defaultGuest: z.string().default("nietzsche"),
        /** How many guests one message may invite. They answer in the order they are named. */
        maxGuestsPerMessage: z.number().int().min(1).max(3).default(2),
        /** Replies per day (UTC), all guests together. */
        maxPerDay: z.number().int().min(0).default(30),
        /** Replies of one guest in one thread, per day. */
        maxPerThread: z.number().int().min(0).default(4),
        maxReplyChars: z.number().int().min(200).max(3500).default(700),
        /**
         * Who reads the guests. "company": a team at work, so a guest keeps the person's thought and temper
         * and says it in today's plain words. "academic": a class, a seminar, readers of the author, so a
         * guest speaks and writes the way the person did.
         */
        profile: z.enum(GUEST_PROFILES).default("company"),
        /**
         * The cursor between the two: 0 is as intelligible as possible, 100 as natural as possible (the
         * person's own manner, period turns and feelings included). Unset, the profile decides: 25 for a
         * company, 100 for academics.
         */
        naturalness: z.number().int().min(0).max(100).optional(),
        /** Guests stay out of channels shared with another organisation unless this is true. */
        allowSharedChannels: z.boolean().default(false),
        /**
         * Guests in residence: the thinkers a leader wants at the table all year ("I read Sun Tzu:
         * let Sun Tzu sit in"). Nobody has to invite them. Now and then, when a message opens a
         * subject that is squarely in their work, one of them gives a short reading in the thread.
         * Three at most, by slug, among the guests let in above. A living author is never one.
         */
        residents: z.array(z.string().min(1)).max(3).default([]),
        /** How rarely a guest in residence speaks without being invited. */
        residence: z
          .object({
            /** Public channels where they listen: channel IDs, or "*" for every public channel the agent is in. */
            channels: z.array(z.union([slackChannelId, z.literal("*")])).default(["*"]),
            /**
             * How sure the guest must be (0-100) that its reading changes how the team looks at the subject.
             * Guests judge themselves severely: on a subject squarely theirs they say 60 to 70.
             */
            minConfidence: z.number().min(0).max(100).default(60),
            /** Uninvited readings per day (UTC), all residents together. They count in maxPerDay too. */
            maxPerDay: z.number().int().min(0).default(2),
            /** Messages shown to a resident per hour. Each one is a call to the model, whether or not it speaks. */
            maxLooksPerHour: z.number().int().min(0).default(6),
            /** Only a message that opens a subject and says enough: shorter ones are never shown. */
            minChars: z.number().int().min(40).default(160),
          })
          .strict()
          .prefault({}),
      })
      .strict()
      .optional(),

    /** Debates between the agents of this process, in a thread. Short by construction. */
    debate: z
      .object({
        enabled: z.boolean().default(false),
        /** Le droit de réponse: how many replies each agent may post in one thread. */
        droitDeReponse: z.number().int().min(1).max(4).default(DEBATE_DEFAULTS.droitDeReponse),
        /** Longest reply, in characters. Cut at the end of a sentence. */
        maxReplyChars: z.number().int().min(160).max(1500).default(DEBATE_DEFAULTS.maxReplyChars),
        /** Debates opened per day (UTC), all threads together. */
        maxPerDay: z.number().int().min(0).default(DEBATE_DEFAULTS.maxPerDay),
        /** Below this confidence a reply is dropped, and the debate stops there (la trêve). */
        minConfidence: z.number().min(0).max(100).default(DEBATE_DEFAULTS.minConfidence),
        /** What a person writes to ask for a debate. Matched without case or accents. */
        triggers: z.array(z.string().min(3)).default([...DEBATE_DEFAULTS.triggers]),
        /** The agents may debate on their own, after one of them answered someone at length. */
        auto: z
          .object({
            enabled: z.boolean().default(false),
            /** What "at length" means, in characters. */
            minChars: z.number().int().min(0).default(DEBATE_DEFAULTS.autoMinChars),
          })
          .strict()
          .prefault({}),
      })
      .strict()
      .prefault({}),

    /** The look of the avatars written by `npm run avatar`. */
    avatar: z
      .object({
        style: z.enum(AVATAR_STYLES).default("atelier"),
        /** Accent colour, in words or as a hex code. */
        accent: z.string().min(1).default("warm gold"),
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
        /** How the founder persona introduces itself when it joins a channel, and on its Home tab. */
        personaIntro: z
          .string()
          .default(
            "{name} is an AI teammate of {company}. Its way of looking at an idea was modelled on how the founder works. " +
              "It is not the founder: it gives a view, never a decision, and it reads nothing but the thread it is called in.",
          ),
        /** Posted by the founder persona when all it had written was a verdict. */
        opinionOnly: z.string().default("I can give a view, not a decision: that call belongs to a person."),
        /** The first line of every message of a Fantôme IA. Written by the code, never by the model. */
        fantomeSignature: signature("_{name} · Fantôme IA of {member}. An AI, not {member}: nothing here commits them._"),
        /** The same, while the person is on leave. {until} is the last day of the leave. */
        fantomeSignatureAway: signature(
          "_{name} · Fantôme IA of {member}, away until {until}. An AI, not {member}: nothing here commits them._",
        ),
        /** What a person receives when they come back: where their fantôme answered for them. */
        fantomeHandover: z
          .string()
          .default("Welcome back. While you were away, {name}, your Fantôme IA, answered {count} message(s) addressed to you:"),
        /** The first line of every message of a guest of le salon. Written by the code, never by the model. */
        salonSignature: guestSignature("_{name} IA · an AI reading this through the works of {name}. A pastiche, never a quotation._"),
        /** The same, for an author who is alive: the guest never speaks as them. */
        salonSignatureLiving: guestSignature(
          "_{name} IA · an AI applying the published method of {name}, who is alive and has said none of this._",
        ),
        /** The same, for a character of fiction. {work} and {author} name where it comes from. */
        salonSignatureFiction: guestSignature(
          "_{name} IA · an AI in the manner of a character of {work}, by {author}. Fiction, and no line of the original._",
        ),
        /** The same, for a school of thought. */
        salonSignatureSchool: guestSignature("_{name} IA · an AI applying the theses of a school of thought. A reading, not a verdict._"),
        /** The same, for a god of myth. */
        salonSignatureMyth: guestSignature("_{name} IA · an AI playing a god of Greek and Roman myth, as the ancient poets told it. A story, not a belief._"),
        /** The same, for a type of character: one of the sixteen types, a nation, a way of thinking. */
        salonSignatureComposite: guestSignature(
          "_{name} IA · an AI playing a type of character written for this project. A way of looking: not a person, not a diagnosis._",
        ),
        /** The last line of every letter of le courrier. Written by the code, never by the model. */
        courrierFooter: z.string().default('_You receive this because you asked me to write to you. Reply "stop" and I stop._'),
        /** What a person reads after "stop". */
        courrierStopped: z.string().default("Done: I will not write to you again unless you ask, and what you had told me about yourself is deleted."),
        /** The second line of a message a guest in residence posts without having been invited. Written by the code. */
        salonUninvited: z.string().default("_In residence here: nobody called, this guest drops in now and then._"),
        /** Le mot de la fin: what opens the last line of a debate. */
        motDeLaFin: z.string().default("To decide:"),
        /** The last line when the agent wrote none. */
        motDeLaFinFallback: z.string().default("which of the positions above to follow, and what it changes for the people who will carry it out."),
      })
      .strict()
      .prefault({}),
  })
  .strict();

type ParsedConfig = z.infer<typeof configSchema>;

/** The config once its defaults are settled: every agent has a first name. */
export type Config = Omit<ParsedConfig, "agent"> & { agent: ParsedConfig["agent"] & { name: string } };

export function parseConfig(raw: unknown): Config {
  const result = configSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid agent config:\n${issues}`);
  }
  const { data } = result;
  // An agent is told from a person by its first name, in every message: the name says "IA".
  const names: [string, string | undefined][] = [
    ["agent.name", data.agent.name],
    ["persona.name", data.persona?.name],
    ...(data.fantomes?.members ?? []).map((m, i): [string, string | undefined] => [`fantomes.members.${i}.name`, m.name]),
  ];
  const unmarked = names.filter(([, name]) => name !== undefined && !isHousePrenom(name, data.prenoms));
  if (unmarked.length > 0) {
    throw new Error(
      `Invalid agent config:\n${unmarked
        .map(
          ([where, name]) =>
            `  - ${where}: "${name}" does not say that it is an AI. Give a French first name with "IA" in capitals ` +
            "(LucIA, FlorIAn, MarIAnne), or a name taken from your own `prenoms` list.",
        )
        .join("\n")}`,
    );
  }
  const taken = data.persona?.name ? [data.persona.name] : [];
  return { ...data, agent: { ...data.agent, name: data.agent.name ?? proposePrenom({ prenoms: data.prenoms, taken }) } };
}

/**
 * The Fantôme IA was first called the Shadow IA. A config written under the old name still loads:
 * its keys are read as the new ones. `fantômes`, with its circumflex, is accepted as well.
 */
const FORMER_KEYS: Record<string, string> = {
  shadows: "fantomes",
  "fantômes": "fantomes",
  shadowSignature: "fantomeSignature",
  shadowSignatureAway: "fantomeSignatureAway",
  shadowHandover: "fantomeHandover",
  "fantômeSignature": "fantomeSignature",
  "fantômeSignatureAway": "fantomeSignatureAway",
  "fantômeHandover": "fantomeHandover",
};

export function renameFormerKeys(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const rename = (o: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [FORMER_KEYS[k] && !(FORMER_KEYS[k] in o) ? FORMER_KEYS[k] : k, v]));
  const top = rename(raw as Record<string, unknown>);
  const messages = top.messages;
  if (messages && typeof messages === "object" && !Array.isArray(messages)) top.messages = rename(messages as Record<string, unknown>);
  return top;
}

export function loadConfig(file: string): Config {
  if (!existsSync(file)) {
    throw new Error(
      `Config file not found: ${file}. Copy config/agent.example.yaml to config/agent.yaml and edit it.`,
    );
  }
  return parseConfig(renameFormerKeys(parseYaml(readFileSync(file, "utf8"))));
}

export interface Env {
  slackBotToken: string;
  slackAppToken: string;
  slackUserToken?: string;
  /** The founder persona is a second Slack app, with its own two tokens. */
  persona?: { slackBotToken: string; slackAppToken: string };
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
  const hasPersona = Boolean(env.PERSONA_SLACK_BOT_TOKEN || env.PERSONA_SLACK_APP_TOKEN);
  return {
    slackBotToken: required("SLACK_BOT_TOKEN", "xoxb-"),
    slackAppToken: required("SLACK_APP_TOKEN", "xapp-"),
    slackUserToken: env.SLACK_USER_TOKEN || undefined,
    persona: hasPersona
      ? {
          slackBotToken: required("PERSONA_SLACK_BOT_TOKEN", "xoxb-"),
          slackAppToken: required("PERSONA_SLACK_APP_TOKEN", "xapp-"),
        }
      : undefined,
    configFile: env.AGENT_CONFIG || "config/agent.yaml",
    dataDir: env.DATA_DIR || "data",
    logContent: env.LOG_CONTENT === "1",
  };
}
