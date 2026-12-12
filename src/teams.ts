/**
 * The agent in Microsoft Teams.
 *
 *   MICROSOFT_APP_ID=... MICROSOFT_APP_PASSWORD=... MICROSOFT_APP_TENANT_ID=... npm run start:teams
 *
 * Teams calls the bot: put an HTTPS address in front of PORT (3978 by default) and give
 * https://your-address/api/messages as the bot's messaging endpoint.
 */
import { loadConfig, loadDotEnv } from "./config.js";
import { main, runOn } from "./platforms/run.js";
import { TeamsDriver } from "./platforms/teams.js";

loadDotEnv();
const need = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    console.error(`Missing environment variable ${key}. See .env.example.`);
    process.exit(1);
  }
  return value;
};

await main(() => {
  const config = loadConfig(process.env.AGENT_CONFIG || "config/agent.yaml");
  const driver = new TeamsDriver({
    appId: need("MICROSOFT_APP_ID"),
    appPassword: need("MICROSOFT_APP_PASSWORD"),
    tenantId: process.env.MICROSOFT_APP_TENANT_ID || undefined,
    botName: config.agent.name,
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
  });
  return runOn(driver, { config, dataDir: process.env.DATA_DIR || "data", logContent: process.env.LOG_CONTENT === "1" });
});
