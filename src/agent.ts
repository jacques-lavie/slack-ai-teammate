import type Anthropic from "@anthropic-ai/sdk";
import { emptyUsage, type UsageTotals } from "./budget.js";
import type { Config } from "./config.js";
import type { Toolbox } from "./tools.js";

type ContentBlock = Anthropic.Beta.Messages.BetaContentBlockParam;

export interface AgentInput {
  config: Config;
  system: string;
  content: ContentBlock[];
  toolbox: Toolbox;
}

export interface AgentResult {
  text: string;
  usage: UsageTotals;
  stopReason: string | null;
  iterations: number;
}

export type AgentRunner = (input: AgentInput) => Promise<AgentResult>;

/**
 * The empty toolbox. An agent run with it can read nothing and do nothing: it reasons on
 * the text it was given. The founder persona and every debate turn run with it.
 */
export const NO_TOOLS: Toolbox = Object.freeze({
  tools: Object.freeze([]) as unknown as Toolbox["tools"],
  mcpServers: Object.freeze([]) as unknown as Toolbox["mcpServers"],
  names: Object.freeze([]) as unknown as string[],
});

const FALLBACK_BETA = "server-side-fallback-2026-07-01";
const MCP_BETA = "mcp-client-2025-11-20";

/**
 * One turn of the agent: the model reads the message, calls tools as many times as it
 * needs (the SDK's tool runner drives the loop), and ends with the text to post.
 */
export function createAgentRunner(client: Anthropic): AgentRunner {
  return async ({ config, system, content, toolbox }) => {
    const betas: string[] = [];
    const useFallbacks = config.model.fallbacks === "default";
    if (useFallbacks) betas.push(FALLBACK_BETA);
    if (toolbox.mcpServers.length > 0) betas.push(MCP_BETA);

    const runner = client.beta.messages.toolRunner({
      model: config.model.id,
      max_tokens: config.model.maxTokens,
      max_iterations: config.model.maxIterations,
      // Plain request/response loop: the full (short) history is sent at each step.
      thread: false,
      // The system prompt is identical from one message to the next: cache it.
      system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
      // And cache the growing tail of the tool loop as well.
      cache_control: { type: "ephemeral" },
      messages: [{ role: "user", content }],
      tools: toolbox.tools,
      output_config: { effort: config.model.effort },
      ...(betas.length > 0 ? { betas } : {}),
      // If the model declines a request for policy reasons, let the API retry it on the
      // model's default fallback instead of failing the turn.
      ...(useFallbacks ? { fallbacks: "default" as const } : {}),
      ...(toolbox.mcpServers.length > 0 ? { mcp_servers: toolbox.mcpServers } : {}),
    });

    const usage = emptyUsage();
    let last: Anthropic.Beta.Messages.BetaMessage | undefined;
    let iterations = 0;
    for await (const message of runner) {
      last = message;
      iterations += 1;
      usage.input += message.usage.input_tokens;
      usage.output += message.usage.output_tokens;
      usage.cacheRead += message.usage.cache_read_input_tokens ?? 0;
      usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0;
      usage.webSearches += message.usage.server_tool_use?.web_search_requests ?? 0;
    }

    if (!last) throw new Error("The model returned nothing.");
    if (last.stop_reason === "refusal") {
      return { text: config.messages.refused, usage, stopReason: last.stop_reason, iterations };
    }
    const text = last.content
      .filter((block): block is Anthropic.Beta.Messages.BetaTextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
    return { text, usage, stopReason: last.stop_reason, iterations };
  };
}
