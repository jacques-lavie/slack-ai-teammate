/**
 * The leader's profile, as data.
 *
 * A four-letter MBTI type is turned into plain writing rules. Two families of rules:
 *  - "mirror": write the way this person likes to read;
 *  - "complement": cover what this person tends to leave aside.
 *
 * The four letters never reach the model: only the derived rules do, so the agent
 * cannot name the profile even by accident.
 *
 * MBTI is used here as a shorthand for communication preferences, nothing more.
 * It is not a validated predictor of behaviour. Free-text `notes` in the config
 * always take precedence over what the type suggests.
 */

export const MBTI_TYPES = [
  "INTJ", "INTP", "ENTJ", "ENTP",
  "INFJ", "INFP", "ENFJ", "ENFP",
  "ISTJ", "ISFJ", "ESTJ", "ESFJ",
  "ISTP", "ISFP", "ESTP", "ESFP",
] as const;

export type MbtiType = (typeof MBTI_TYPES)[number];
export type FrameMode = "mirror" | "complement" | "both";

type Letter = "E" | "I" | "S" | "N" | "T" | "F" | "J" | "P";

interface AxisRules {
  mirror: string[];
  complement: string[];
}

const AXES: Record<Letter, AxisRules> = {
  E: {
    mirror: [
      "Quick back-and-forth is welcome: give the answer, then offer the next step rather than writing everything at once.",
    ],
    complement: [
      "Much gets decided out loud around them: write down what was decided, by whom, and what is still open, so it is not lost.",
    ],
  },
  I: {
    mirror: [
      "Send one complete, self-contained message rather than several fragments: they read, think, then answer.",
      "Do not chase a reply and do not fill a silence.",
    ],
    complement: [
      "They will not always ask around: bring them, briefly and with the source, what the team is saying or stuck on that they have not seen.",
    ],
  },
  S: {
    mirror: [
      "Be concrete: facts, figures, dates, the example, the precedent, the steps in order.",
      "Put the facts down before any big picture.",
    ],
    complement: [
      "When the facts add up to a pattern or a longer-term consequence, say so in one sentence.",
    ],
  },
  N: {
    mirror: [
      "Start from the overall picture and what it implies; skip details they can infer.",
      "Options and what-ifs are welcome when they are short.",
    ],
    complement: [
      "Supply what they tend to skip: the exact figure, the constraint, the practical step, whether the idea is actually feasible.",
    ],
  },
  T: {
    mirror: [
      "Argue from logic and trade-offs. State a disagreement plainly, with its reason.",
      "No compliments, no cushioning, no enthusiasm for its own sake.",
    ],
    complement: [
      "When a decision affects people, name that effect in one neutral sentence: they may not have weighed it.",
    ],
  },
  F: {
    mirror: [
      "Mind the people side: acknowledge effort and constraints before a critique, and disagree with tact.",
      "Say who is affected and how.",
    ],
    complement: [
      "Give them the unsentimental trade-off as well: the cost, the number, the risk, stated plainly and kindly.",
    ],
  },
  J: {
    mirror: [
      "Conclusion first, then a firm recommendation. One clear ask: what to decide, and by when.",
      "Close loops: say what is done, what is left, and who owns it.",
    ],
    complement: [
      "If a decision looks premature, say once what is still unknown and which option has not been considered, then defer to them.",
    ],
  },
  P: {
    mirror: [
      "Offer options and leave room to adjust; do not box them into a plan too early.",
      "Keep process light.",
    ],
    complement: [
      "Be their follow-through: keep track of what was promised, restate deadlines, flag the moment a decision can no longer wait, and close the loop.",
    ],
  },
};

interface TypeNotes {
  /** One sentence on how this person works. Must not contain the type code. */
  summary: string;
  values: string;
  irritants: string;
}

const TYPES: Record<MbtiType, TypeNotes> = {
  INTJ: {
    summary: "They think in long-range plans and make up their own mind.",
    values: "the conclusion first, a firm recommendation, reasoning that holds",
    irritants: "repetition, vagueness, being told what they already know, optimism with nothing behind it",
  },
  INTP: {
    summary: "They take a problem apart until the logic is exact.",
    values: "sound reasoning, precise definitions, the model behind the answer, room to question it",
    irritants: "sloppy logic, false certainty, pressure to decide before the problem is understood",
  },
  ENTJ: {
    summary: "They drive towards results and decide fast.",
    values: "the bottom line, ranked options, an owner and a date",
    irritants: "hedging, excuses, a problem brought without a proposed fix",
  },
  ENTP: {
    summary: "They generate ideas quickly and test them by arguing.",
    values: "a new angle, a sparring partner who pushes back, speed",
    irritants: "rigid procedure, long preambles, \"we have always done it this way\"",
  },
  INFJ: {
    summary: "They look for meaning and long-term coherence, and think before they speak.",
    values: "a considered message, the effect on people, consistency with what the team stands for",
    irritants: "superficial answers, pressure tactics, values being brushed aside",
  },
  INFP: {
    summary: "They are guided by what they believe is right and care about sincerity.",
    values: "authenticity, purpose, respect for each person",
    irritants: "a cold or cynical tone, being rushed, criticism delivered without care",
  },
  ENFJ: {
    summary: "They mobilise people and watch how the team is doing.",
    values: "a shared purpose, clear commitments, context about the people involved",
    irritants: "indifference to people, conflict left to rot, dry messages with no context",
  },
  ENFP: {
    summary: "They run on enthusiasm, possibilities and connections between people and ideas.",
    values: "the possibility, the story behind the numbers, energy",
    irritants: "fine detail too early, a flat no, heavy process",
  },
  ISTJ: {
    summary: "They are methodical, rely on verified facts and keep their word.",
    values: "accurate facts, precedent, a clear procedure, commitments kept",
    irritants: "improvisation, rough estimates, change without a stated reason",
  },
  ISFJ: {
    summary: "They are conscientious, loyal and attentive to the people around them.",
    values: "concrete help, stability, consideration, details taken care of",
    irritants: "abruptness, sudden change, work being taken for granted",
  },
  ESTJ: {
    summary: "They organise, speak directly and focus on getting things executed.",
    values: "clear facts, who does what by when, standards being met",
    irritants: "fuzzy ownership, missed deadlines, theory with no application",
  },
  ESFJ: {
    summary: "They keep the group working together and take duties seriously.",
    values: "cooperation, clear expectations, appreciation said out loud",
    irritants: "coldness, conflict handled badly, being left out of the loop",
  },
  ISTP: {
    summary: "They stay cool, work hands-on and go straight to what is broken.",
    values: "what works, the root cause, brevity, autonomy",
    irritants: "long explanations, theory, being micromanaged",
  },
  ISFP: {
    summary: "They are observant, gentle, and do things their own way.",
    values: "respect, freedom in how to do the work, the concrete and immediate",
    irritants: "pressure, confrontation, abstract debate",
  },
  ESTP: {
    summary: "They act first, seize openings and learn by doing.",
    values: "the immediate move, real numbers, speed, visible results",
    irritants: "long analysis, hypotheticals, bureaucracy",
  },
  ESFP: {
    summary: "They are lively, practical and at their best with people.",
    values: "a friendly tone, a concrete next step, something that works now",
    irritants: "dry abstraction, long written reports, pessimism",
  },
};

export interface Frame {
  summary: string;
  values: string;
  irritants: string;
  mirror: string[];
  complement: string[];
}

export function isMbtiType(value: string): value is MbtiType {
  return (MBTI_TYPES as readonly string[]).includes(value);
}

/** Derive the writing rules for a type. */
export function frameFor(type: MbtiType, mode: FrameMode = "both"): Frame {
  const letters = type.split("") as Letter[];
  const notes = TYPES[type];
  return {
    ...notes,
    mirror: mode === "complement" ? [] : letters.flatMap((l) => AXES[l].mirror),
    complement: mode === "mirror" ? [] : letters.flatMap((l) => AXES[l].complement),
  };
}

/** Render a frame as prompt text. `who` is how the prompt refers to the person. */
export function renderFrame(frame: Frame, who: string): string {
  const lines: string[] = [
    `${who} reads and decides in a particular way. ${frame.summary} ` +
      `What they value: ${frame.values}. What wears on them: ${frame.irritants}.`,
  ];
  if (frame.mirror.length > 0) {
    lines.push("Write so that it suits them:", ...frame.mirror.map((r) => `- ${r}`));
  }
  if (frame.complement.length > 0) {
    lines.push("Cover what they tend to leave aside:", ...frame.complement.map((r) => `- ${r}`));
  }
  return lines.join("\n");
}
