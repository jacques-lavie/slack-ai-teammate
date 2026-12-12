/**
 * Avatars. An agent's picture says what it is at a glance: half human, half android.
 *
 * This file writes the image prompt from the agent's card, and hands it to an image
 * provider when a key for one is present. The look is described in our own words, on
 * purpose: no prompt built here names a work, a studio or an artist, and none asks for
 * "the style of" anything. A test keeps it that way.
 */

/**
 * - atelier (the default; French for a painter's workshop): a hand-painted portrait.
 * - studio: an editorial photograph.
 * - ligne-claire ("clear line"): crisp outlines and flat colours.
 */
export const AVATAR_STYLES = ["atelier", "studio", "ligne-claire"] as const;
export type AvatarStyle = (typeof AVATAR_STYLES)[number];

export const AVATAR_SIZE = 1024;

export interface AvatarSubject {
  name: string;
  pronouns: "she" | "he" | "they";
  /** Two or three traits of character, as a colleague would say them. */
  traits: string[];
  /** Accent colour, in words or as a hex code. */
  accent: string;
}

const WHO: Record<AvatarSubject["pronouns"], string> = {
  she: "a woman",
  he: "a man",
  they: "a person of androgynous appearance",
};

/** The default, whatever the style: what makes the picture an agent of this house. */
const LOOK = [
  "Half human, half android: elegant and understated, never frightening, never a machine pretending to be a person.",
  "On one side of the face and neck (temple, jawline, side of the neck) the skin gives way to panels of " +
    "brushed graphite metal and ivory ceramic, separated by fine gold inlay lines. The iris on that side " +
    "glows faintly. The other side is entirely human.",
  "Tight head-and-shoulders framing. The face is large and centred, so that it stays readable as a small " +
    "round thumbnail in a chat application.",
  "Plain, very dark background. A golden rim light from behind.",
];

const STYLES: Record<AvatarStyle, string> = {
  atelier:
    "Rendering: a semi-realistic portrait painted by hand. Visible brushstrokes, light laid down in angular " +
    "flat planes, lightly inked contours, a warm palette against a night-dark ground, gold accents with " +
    "Art Nouveau curves, realistic proportions.",
  studio:
    "Rendering: an editorial photograph. Studio portrait, one soft key light and a narrow golden rim light, " +
    "shallow depth of field, natural skin texture, fine material detail on the metal and the ceramic, " +
    "restrained colour grading, realistic proportions.",
  "ligne-claire":
    "Rendering: a clear-line illustration. Crisp outlines of even weight, flat colour fills without " +
    "gradients, almost no hatching, clean shapes that stay readable at small size, realistic proportions.",
};

/** Two or three traits out of a card's `character` line ("a calm chief of staff, quick, a little dry"). */
export function traitsOf(character: string): string[] {
  return character
    .split(/[,;]|\s+(?:and|et)\s+/)
    .map((t) => t.trim().replace(/[.!?]+$/, "").replace(/^(?:an?|une?|the|le|la)\s+/i, ""))
    // A trait sits in the middle of a sentence: "Dry" becomes "dry", an acronym stays as it is.
    .map((t) => (/^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t))
    .filter((t) => t.length > 0)
    .slice(0, 3);
}

export interface AvatarOptions {
  style?: AvatarStyle;
  /** The picture starts from a supplied photograph, and keeps the likeness. */
  fromPhoto?: boolean;
}

/** The image prompt for an agent. Depends only on its arguments, so it can be read before anything is sent. */
export function buildAvatarPrompt(subject: AvatarSubject, options: AvatarOptions = {}): string {
  const style = options.style ?? "atelier";
  const traits = subject.traits.map((t) => t.trim()).filter(Boolean).slice(0, 3);
  const lines = [
    `Portrait avatar of ${subject.name}, an AI teammate: ${WHO[subject.pronouns]}` +
      `${traits.length > 0 ? `, ${traits.join(", ")}` : ""}. The expression carries the character; no props.`,
    ...(options.fromPhoto
      ? [
          "Start from the supplied photograph and keep the likeness: the same face shape, features, hair and " +
            "expression. The android side below is added to that face; it is what tells the agent from the person.",
        ]
      : []),
    ...LOOK,
    `Accent colour: ${subject.accent}, used sparingly (the inlay lines, the rim light, one detail of clothing).`,
    STYLES[style],
    `Square image, ${AVATAR_SIZE} by ${AVATAR_SIZE} pixels. No text, no letters, no logo, no watermark, no frame.`,
  ];
  return lines.join("\n");
}

// ---------------------------------------------------------------- image providers

export interface ImageRequest {
  prompt: string;
  /** Side of the square image, in pixels. */
  size: number;
  photo?: { bytes: Uint8Array; mimetype: string; filename: string };
}

/** Anything that turns a prompt into a PNG. Add yours to IMAGE_PROVIDERS. */
export interface ImageProvider {
  name: string;
  /** The environment variable that holds its key. Without it the provider is never called. */
  keyEnv: string;
  generate(request: ImageRequest, key: string): Promise<Buffer>;
}

type Fetch = typeof fetch;

/** OpenAI's Images API: generations, or edits when a photograph is supplied. */
export function openAiImages(fetchImpl: Fetch = fetch, model = "gpt-image-1"): ImageProvider {
  return {
    name: "openai",
    keyEnv: "OPENAI_API_KEY",
    async generate(request, key) {
      const size = `${request.size}x${request.size}`;
      const headers = { Authorization: `Bearer ${key}` };
      let response: Response;
      if (request.photo) {
        const form = new FormData();
        form.set("model", model);
        form.set("prompt", request.prompt);
        form.set("size", size);
        form.set("image", new Blob([new Uint8Array(request.photo.bytes)], { type: request.photo.mimetype }), request.photo.filename);
        response = await fetchImpl("https://api.openai.com/v1/images/edits", { method: "POST", headers, body: form });
      } else {
        response = await fetchImpl("https://api.openai.com/v1/images/generations", {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ model, prompt: request.prompt, size, n: 1 }),
        });
      }
      if (!response.ok) throw new Error(`The image provider answered ${response.status}.`);
      const body = (await response.json()) as { data?: { b64_json?: string; url?: string }[] };
      const image = body.data?.[0];
      if (image?.b64_json) return Buffer.from(image.b64_json, "base64");
      if (image?.url) return Buffer.from(await (await fetchImpl(image.url)).arrayBuffer());
      throw new Error("The image provider returned no image.");
    },
  };
}

export const IMAGE_PROVIDERS: Record<string, (env: NodeJS.ProcessEnv) => ImageProvider> = {
  openai: (env) => openAiImages(fetch, env.AVATAR_IMAGE_MODEL || undefined),
};

/**
 * The provider to use, or undefined when there is no key for it: the prompt is then
 * printed instead, to be pasted into the tool of one's choice.
 */
export function pickImageProvider(
  env: NodeJS.ProcessEnv = process.env,
  providers: Record<string, (env: NodeJS.ProcessEnv) => ImageProvider> = IMAGE_PROVIDERS,
): { provider: ImageProvider; key: string } | undefined {
  const name = env.AVATAR_PROVIDER || "openai";
  const make = providers[name];
  if (!make) throw new Error(`Unknown image provider "${name}". Known: ${Object.keys(providers).join(", ")}.`);
  const provider = make(env);
  const key = env[provider.keyEnv];
  return key ? { provider, key } : undefined;
}
