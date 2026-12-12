/**
 * Le chat: the salon and the agents in your browser, without Slack, Teams or Mattermost.
 *
 *   npm run chat                                   then open http://localhost:3210
 *
 * Which model answers:
 *   ANTHROPIC_API_KEY=...            npm run chat   Claude (the best answers; reads photos; you pay for the tokens)
 *   CHAT_BACKEND=local CHAT_MODEL=llama3.2 npm run chat
 *                                                  a model on your own machine through Ollama: no key, no bill
 *
 * Settings, all optional (environment or .env):
 *   CHAT_PORT            3210
 *   CHAT_HOST            127.0.0.1 (this computer only). 0.0.0.0 opens the room to your network: there is no login.
 *   CHAT_BACKEND         claude | local. Default: claude when ANTHROPIC_API_KEY is set, local otherwise.
 *   CHAT_MODEL           the model's name. Default: the config's model for Claude, "llama3.2" for local.
 *   CHAT_BASE_URL        for local: any server that speaks the OpenAI chat format. Default: http://localhost:11434/v1 (Ollama).
 *   CHAT_API_KEY         for local: only if that server asks for one.
 *   CHAT_TEAM            the name of your team, told to the guests. Default: "the team".
 *   CHAT_LANGUAGE        "auto" (the language of each message), or a language.
 *   CHAT_MAX_CALLS       model calls per day, so that a debate left running cannot empty a wallet. Default: 300.
 *   DATA_DIR             where the conversation is kept (data/chat.json).
 */
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { createAgentRunner } from "../src/agent.js";
import { claudeModel, localModel, OLLAMA_URL } from "../src/chat/models.js";
import { ChatRoom, emptyChatState, type ChatModel, type ChatState } from "../src/chat/room.js";
import { createChatServer } from "../src/chat/server.js";
import { loadDotEnv, parseConfig } from "../src/config.js";
import { JsonStore } from "../src/store.js";

loadDotEnv();
const env = process.env;

const backend = env.CHAT_BACKEND ?? (env.ANTHROPIC_API_KEY ? "claude" : "local");
if (backend !== "claude" && backend !== "local") {
  console.error('CHAT_BACKEND is "claude" or "local".');
  process.exit(1);
}

const config = parseConfig({
  agent: { role: "A teammate.", whenToAsk: "Ask me.", character: "calm", voice: "Plain." },
  company: { name: env.CHAT_TEAM || "the team" },
  language: env.CHAT_LANGUAGE || "auto",
  salon: { enabled: true },
  ...(backend === "claude" && env.CHAT_MODEL ? { model: { id: env.CHAT_MODEL } } : {}),
});

let model: ChatModel;
let label: string;
if (backend === "claude") {
  if (!env.ANTHROPIC_API_KEY) {
    console.error("Set ANTHROPIC_API_KEY, or run a free local model: CHAT_BACKEND=local CHAT_MODEL=llama3.2 npm run chat");
    process.exit(1);
  }
  model = claudeModel(createAgentRunner(new Anthropic()), config);
  label = config.model.id;
} else {
  const name = env.CHAT_MODEL || "llama3.2";
  const baseUrl = env.CHAT_BASE_URL || OLLAMA_URL;
  model = localModel({ baseUrl, model: name, apiKey: env.CHAT_API_KEY });
  label = `${name} (${new URL(baseUrl).host})`;
}

const room = new ChatRoom({
  config,
  model,
  store: new JsonStore<ChatState>(path.join(env.DATA_DIR || "data", "chat.json"), emptyChatState),
  maxCallsPerDay: Number(env.CHAT_MAX_CALLS) || 300,
});

const host = env.CHAT_HOST || "127.0.0.1";
const port = Number(env.CHAT_PORT) || 3210;
createChatServer(room, { host, backend: label }).listen(port, host, () => {
  console.log(`la.vie · the room is open: http://${host === "0.0.0.0" ? "localhost" : host}:${port}`);
  console.log(`${room.participants.length} guests and agents · model: ${label}`);
  if (host !== "127.0.0.1" && host !== "localhost") console.log("Open to your network: anyone who reaches this address can use your model.");
});
