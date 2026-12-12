/**
 * The agent in Mattermost.
 *
 *   MATTERMOST_URL=https://chat.example.com MATTERMOST_TOKEN=... npm run start:mattermost
 *
 * The token is the access token of a bot account. Add the bot to the channels where it works.
 */
import { loadConfig, loadDotEnv } from "./config.js";
import { MattermostDriver } from "./platforms/mattermost.js";
import { main, runOn } from "./platforms/run.js";

loadDotEnv();
const need = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    console.error(`Missing environment variable ${key}. See .env.example.`);
    process.exit(1);
  }
  return value;
};

await main(() =>
  runOn(new MattermostDriver({ url: need("MATTERMOST_URL"), token: need("MATTERMOST_TOKEN") }), {
    config: loadConfig(process.env.AGENT_CONFIG || "config/agent.yaml"),
    dataDir: process.env.DATA_DIR || "data",
    logContent: process.env.LOG_CONTENT === "1",
  }),
);
