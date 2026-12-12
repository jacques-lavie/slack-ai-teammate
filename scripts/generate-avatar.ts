/**
 * Make an agent's avatar: a square portrait, half human and half android.
 *
 *   npm run avatar                              the agent of config/agent.yaml
 *   npm run avatar -- --persona                 the founder persona of the same config
 *   npm run avatar -- --style studio            atelier (default) | studio | ligne-claire
 *   npm run avatar -- --accent "deep teal"      accent colour, in words or as a hex code
 *   npm run avatar -- --photo portrait.jpg      start from a photograph and keep the likeness
 *   npm run avatar -- --out data/avatars/a.png  where to write the image
 *   npm run avatar -- --prompt                  print the image prompt only
 *
 * Without an image key in the environment, the command prints the prompt, to paste in
 * the tool of your choice. With OPENAI_API_KEY set, it calls OpenAI's Images API and
 * writes a 1024 x 1024 PNG under data/avatars/, which git ignores: no image belongs in
 * this repository. A photograph given with --photo is sent to that provider.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { AVATAR_SIZE, AVATAR_STYLES, buildAvatarPrompt, pickImageProvider, traitsOf, type AvatarStyle, type AvatarSubject } from "../src/avatar.js";
import { loadConfig, loadDotEnv } from "../src/config.js";
import { personaName } from "../src/founder.js";
import { loadPersona } from "../src/persona.js";

loadDotEnv();
const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const config = loadConfig(option("--config") ?? process.env.AGENT_CONFIG ?? "config/agent.yaml");
const style = (option("--style") ?? config.avatar.style) as AvatarStyle;
if (!AVATAR_STYLES.includes(style)) {
  console.error(`Unknown style "${style}". Known: ${AVATAR_STYLES.join(", ")}.`);
  process.exit(2);
}
const accent = option("--accent") ?? config.avatar.accent;

let subject: AvatarSubject;
if (args.includes("--persona")) {
  if (!config.persona) {
    console.error("This config has no `persona` section.");
    process.exit(2);
  }
  const card = loadPersona(path.resolve(config.persona.file), { requireReviewed: false });
  // The card holds sentences; an avatar needs two or three words. The register of its wit gives the tone.
  const traits = option("--traits")?.split(",") ?? traitsOf(card.esprit.register);
  subject = { name: personaName(config, card), pronouns: config.persona.pronouns, traits, accent };
} else {
  subject = {
    name: config.agent.name,
    pronouns: config.agent.pronouns,
    traits: option("--traits")?.split(",") ?? traitsOf(config.agent.character),
    accent,
  };
}

const photoFile = option("--photo");
const prompt = buildAvatarPrompt(subject, { style, fromPhoto: Boolean(photoFile) });
const picked = args.includes("--prompt") ? undefined : pickImageProvider();
if (!picked) {
  console.log(prompt);
  if (!args.includes("--prompt")) {
    console.error("\nNo image key found (OPENAI_API_KEY): the prompt is printed above, nothing was generated.");
  }
  process.exit(0);
}

const mimetypes: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const photo = photoFile
  ? {
      bytes: new Uint8Array(readFileSync(photoFile)),
      mimetype: mimetypes[path.extname(photoFile).toLowerCase()] ?? "image/png",
      // The file keeps a neutral name on its way out: the original one may carry a person's name.
      filename: `portrait${path.extname(photoFile).toLowerCase() || ".png"}`,
    }
  : undefined;

const out = option("--out") ?? path.join(process.env.DATA_DIR ?? "data", "avatars", `${subject.name.toLowerCase()}-${style}.png`);
const image = await picked.provider.generate({ prompt, size: AVATAR_SIZE, photo }, picked.key);
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, image);
console.error(`Avatar written to ${out} (${picked.provider.name}, ${style}). Upload it in the Slack app's settings, under "Display Information".`);
