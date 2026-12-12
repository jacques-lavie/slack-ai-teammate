import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  AVATAR_SIZE,
  AVATAR_STYLES,
  buildAvatarPrompt,
  openAiImages,
  pickImageProvider,
  traitsOf,
  type AvatarSubject,
  type ImageProvider,
} from "../src/avatar.js";
import { parseConfig } from "../src/config.js";
import { fakeToken } from "./helpers.js";

const root = path.join(import.meta.dirname, "..");

const subject = (overrides: Partial<AvatarSubject> = {}): AvatarSubject => ({
  name: "LucIA",
  pronouns: "she",
  traits: ["calm", "quick", "a little dry"],
  accent: "warm gold",
  ...overrides,
});

const everyPrompt = (): string[] =>
  AVATAR_STYLES.flatMap((style) =>
    (["she", "he", "they"] as const).flatMap((pronouns) =>
      [false, true].map((fromPhoto) => buildAvatarPrompt(subject({ pronouns }), { style, fromPhoto })),
    ),
  );

/**
 * Works, studios and artists a portrait prompt could be tempted to lean on. They are kept
 * encoded so that this repository names none of them, even here.
 */
const BLACKLIST = [
  "QXJjYW5l",
  "Rm9ydGljaGU=",
  "TGVhZ3VlIG9mIExlZ2VuZHM=",
  "UmlvdCBHYW1lcw==",
  "UGl4YXI=",
  "RGlzbmV5",
  "RHJlYW1Xb3Jrcw==",
  "R2hpYmxp",
  "TWl5YXpha2k=",
  "TWFydmVs",
  "U3BpZGVyLVZlcnNl",
  "Q3liZXJwdW5rIDIwNzc=",
  "QmxhZGUgUnVubmVy",
  "RXggTWFjaGluYQ==",
  "V2VzdHdvcmxk",
  "RGV0cm9pdDogQmVjb21lIEh1bWFu",
  "T3ZlcndhdGNo",
  "QmxpenphcmQ=",
  "VmFsb3JhbnQ=",
  "RGlzaG9ub3JlZA==",
  "VGludGlu",
  "SGVyZ8Op",
  "TW9lYml1cw==",
  "TXVjaGE=",
  "S2xpbXQ=",
  "R2hvc3QgaW4gdGhlIFNoZWxs",
  "QWxpdGE=",
  "TG92ZSwgRGVhdGg=",
  "VGVybWluYXRvcg==",
  "U3RhciBXYXJz",
].map((encoded) => Buffer.from(encoded, "base64").toString("utf8"));

const named = (text: string): string[] =>
  BLACKLIST.filter((name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text));

const BORROWED = /in the style of|\bstyle of\b|inspired by|reminiscent of|a nod to|homage|tradition of|à la manière|dans le style|as seen in|from the (?:series|film|movie|game)/i;

test("the default look: half human, half android, readable as a thumbnail", () => {
  const prompt = buildAvatarPrompt(subject());
  for (const part of [
    /Portrait avatar of LucIA, an AI teammate: a woman, calm, quick, a little dry\./,
    /Half human, half android: elegant and understated, never frightening/,
    /temple, jawline, side of the neck/,
    /brushed graphite metal and ivory ceramic, separated by fine gold inlay lines/,
    /The iris on that side\s+glows faintly/,
    /Tight head-and-shoulders framing\. The face is large and centred/,
    /small\s+round thumbnail/,
    /Plain, very dark background\. A golden rim light from behind\./,
    /Accent colour: warm gold/,
    /Square image, 1024 by 1024 pixels\. No text, no letters, no logo/,
  ]) {
    assert.match(prompt, part);
  }
  assert.equal(AVATAR_SIZE, 1024);
});

test('the default style is "atelier": a hand-painted portrait, described in our own words', () => {
  const prompt = buildAvatarPrompt(subject());
  assert.equal(prompt, buildAvatarPrompt(subject(), { style: "atelier" }));
  for (const part of [/semi-realistic portrait painted by hand/, /Visible brushstrokes/, /angular\s+flat planes/, /lightly inked contours/, /warm palette against a night-dark ground/, /Art Nouveau curves/, /realistic proportions/]) {
    assert.match(prompt, part);
  }
});

test("two other styles can be chosen, and the look stays the same in all three", () => {
  assert.deepEqual([...AVATAR_STYLES], ["atelier", "studio", "ligne-claire"]);
  assert.match(buildAvatarPrompt(subject(), { style: "studio" }), /an editorial photograph/);
  assert.match(buildAvatarPrompt(subject(), { style: "ligne-claire" }), /clear-line illustration\. Crisp outlines of even weight, flat colour fills/);
  for (const style of AVATAR_STYLES) {
    const prompt = buildAvatarPrompt(subject(), { style });
    assert.match(prompt, /Half human, half android/);
    assert.match(prompt, /golden rim light/);
    assert.equal(prompt.match(/Rendering:/g)?.length, 1);
  }
  assert.equal(parseConfig({ agent: { role: "r", whenToAsk: "w", character: "c", voice: "v" } }).avatar.style, "atelier");
});

test("the card shapes the prompt: name, gender, two or three traits, accent colour", () => {
  assert.match(buildAvatarPrompt(subject({ name: "FlorIAn", pronouns: "he" })), /Portrait avatar of FlorIAn, an AI teammate: a man,/);
  assert.match(buildAvatarPrompt(subject({ pronouns: "they" })), /a person of androgynous appearance/);
  assert.match(buildAvatarPrompt(subject({ accent: "#0f766e" })), /Accent colour: #0f766e, used sparingly/);
  assert.match(buildAvatarPrompt(subject({ traits: ["a", "b", "c", "d", "e"] })), /a woman, a, b, c\. /);
  assert.match(buildAvatarPrompt(subject({ traits: [] })), /a woman\. /);
  assert.deepEqual(traitsOf("a calm chief of staff, quick, practical, a little dry"), ["calm chief of staff", "quick", "practical"]);
  assert.deepEqual(traitsOf("cheffe de cabinet posée et vive"), ["cheffe de cabinet posée", "vive"]);
  assert.deepEqual(traitsOf("Dry and brief, with a taste for the well-turned phrase."), ["dry", "brief", "with a taste for the well-turned phrase"]);
  assert.deepEqual(traitsOf("AI-savvy; Calm"), ["AI-savvy", "calm"]);
});

test("from a photograph, the likeness is kept and the android side is added", () => {
  const prompt = buildAvatarPrompt(subject(), { fromPhoto: true });
  assert.match(prompt, /Start from the supplied photograph and keep the likeness/);
  assert.match(prompt, /it is what tells the agent from the person/);
  assert.ok(!buildAvatarPrompt(subject()).includes("photograph and keep"));
});

test("no prompt names a work, a studio or an artist, and none borrows a style", () => {
  assert.equal(BLACKLIST.length, 30);
  assert.ok(BLACKLIST.every((name) => name.length >= 5 && /^\p{Lu}/u.test(name)), "the list decodes to proper names");
  assert.deepEqual(named(`a portrait, ${BLACKLIST[4]} look`), [BLACKLIST[4]], "the check itself works");
  assert.match("a portrait in the style of someone", BORROWED);
  for (const prompt of everyPrompt()) {
    assert.deepEqual(named(prompt), []);
    assert.ok(!BORROWED.test(prompt), prompt);
  }
});

test("neither do the files that describe the avatars", () => {
  for (const file of ["src/avatar.ts", "scripts/generate-avatar.ts", "README.md", "README.en.md", "config/agent.example.yaml", "config/agent.exemple.fr.yaml"]) {
    const text = readFileSync(path.join(root, file), "utf8");
    assert.deepEqual(named(text), [], file);
  }
});

test("no image file is kept in the repository", () => {
  const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" });
  const images = tracked.split("\n").filter((file) => /\.(png|jpe?g|gif|webp|avif|bmp|tiff?)$/i.test(file));
  assert.deepEqual(images, []);
  assert.match(readFileSync(path.join(root, ".gitignore"), "utf8"), /^\*\.png$/m);
});

test("without a key, no provider is picked: the command prints the prompt and stops", () => {
  assert.equal(pickImageProvider({}), undefined);
  assert.equal(pickImageProvider({ AVATAR_PROVIDER: "openai" }), undefined);
  assert.throws(() => pickImageProvider({ AVATAR_PROVIDER: "nope" }), /Unknown image provider "nope"/);
});

test("the provider is interchangeable, and the default one is used only with its key", () => {
  const key = fakeToken("sk-test-");
  const picked = pickImageProvider({ OPENAI_API_KEY: key });
  assert.equal(picked?.provider.name, "openai");
  assert.equal(picked?.key, key);

  const other: ImageProvider = { name: "other", keyEnv: "OTHER_IMAGE_KEY", generate: async () => Buffer.from("x") };
  const providers = { other: () => other };
  assert.equal(pickImageProvider({ AVATAR_PROVIDER: "other", OPENAI_API_KEY: key }, providers), undefined, "the other provider's key is missing");
  assert.equal(pickImageProvider({ AVATAR_PROVIDER: "other", OTHER_IMAGE_KEY: key }, providers)?.provider, other);
});

test("the default provider asks for one square PNG, and sends the key to its own host only", async () => {
  const key = fakeToken("sk-test-");
  const png = Buffer.from("not really a png");
  const requests: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }), { status: 200 });
  }) as typeof fetch;

  const image = await openAiImages(fakeFetch).generate({ prompt: "a portrait", size: AVATAR_SIZE }, key);
  assert.deepEqual(image, png);
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0]!.url).hostname, "api.openai.com");
  assert.equal(new URL(requests[0]!.url).pathname, "/v1/images/generations");
  assert.equal((requests[0]!.init.headers as Record<string, string>).Authorization, `Bearer ${key}`);
  assert.deepEqual(JSON.parse(requests[0]!.init.body as string), { model: "gpt-image-1", prompt: "a portrait", size: "1024x1024", n: 1 });
});

test("with a photograph, the default provider edits it instead of drawing from nothing", async () => {
  const requests: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify({ data: [{ b64_json: Buffer.from("edited").toString("base64") }] }), { status: 200 });
  }) as typeof fetch;
  const photo = { bytes: new Uint8Array([1, 2, 3]), mimetype: "image/jpeg", filename: "portrait.jpg" };
  const image = await openAiImages(fakeFetch, "some-model").generate({ prompt: "keep the likeness", size: 1024, photo }, fakeToken("sk-test-"));
  assert.equal(image.toString(), "edited");
  assert.equal(new URL(requests[0]!.url).pathname, "/v1/images/edits");
  const form = requests[0]!.init.body as FormData;
  assert.equal(form.get("model"), "some-model");
  assert.equal(form.get("prompt"), "keep the likeness");
  assert.equal(form.get("size"), "1024x1024");
  assert.equal((form.get("image") as File).name, "portrait.jpg");
});

test("a provider error is reported without the key in it", async () => {
  const key = fakeToken("sk-test-");
  const failing = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(openAiImages(failing).generate({ prompt: "p", size: 1024 }, key), (error: Error) => {
    assert.match(error.message, /answered 401/);
    assert.ok(!error.message.includes(key));
    return true;
  });
  const empty = (async () => new Response(JSON.stringify({ data: [] }), { status: 200 })) as unknown as typeof fetch;
  await assert.rejects(openAiImages(empty).generate({ prompt: "p", size: 1024 }, key), /returned no image/);
});
