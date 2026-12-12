import { NO_TOOLS, type AgentInput, type AgentRunner } from "../agent.js";
import type { Config } from "../config.js";
import type { ChatModel } from "./room.js";

/**
 * The two ways the chat can think.
 *
 *  - Claude, through the same runner as the Slack agent (ANTHROPIC_API_KEY). The best answers,
 *    and it reads photos. You pay Anthropic for the tokens.
 *  - A model on your own machine, through any server that speaks the OpenAI chat format: Ollama
 *    (the default address below), LM Studio, llama.cpp. No key, no bill. The guests are as good
 *    as the model you run, and a photo needs a model that sees (llava, llama3.2-vision).
 */
export function claudeModel(runAgent: AgentRunner, config: Config): ChatModel {
  return async ({ system, text, image }) => {
    const content: AgentInput["content"] = [
      ...(image ? [{ type: "image" as const, source: { type: "base64" as const, media_type: image.mediaType, data: image.data } }] : []),
      { type: "text", text },
    ];
    const result = await runAgent({ config, system, content, toolbox: NO_TOOLS });
    return result.text;
  };
}

export const OLLAMA_URL = "http://localhost:11434/v1";

export interface LocalModelOptions {
  /** Where the server listens, up to and including /v1. Default: Ollama on this machine. */
  baseUrl?: string;
  /** The model as the server names it: "llama3.2", "mistral", "qwen2.5"... */
  model: string;
  /** Only for a hosted server that asks for one. A local one needs none. */
  apiKey?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export function localModel(options: LocalModelOptions): ChatModel {
  const base = (options.baseUrl ?? OLLAMA_URL).replace(/\/+$/, "");
  const call = options.fetch ?? fetch;
  return async ({ system, text, image }) => {
    let response: Response;
    try {
      response = await call(`${base}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(options.apiKey ? { authorization: `Bearer ${options.apiKey}` } : {}) },
        body: JSON.stringify({
          model: options.model,
          stream: false,
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: image
                ? [
                    { type: "text", text },
                    { type: "image_url", image_url: { url: `data:${image.mediaType};base64,${image.data}` } },
                  ]
                : text,
            },
          ],
        }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 180_000),
      });
    } catch (error) {
      throw new Error(`No model answered at ${base}. Is Ollama running ("ollama serve"), and is the model pulled ("ollama pull ${options.model}")?`, { cause: error });
    }
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 200);
      throw new Error(`The model server at ${base} answered ${response.status}${detail ? `: ${detail}` : ""}`);
    }
    const body = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const content = body.choices?.[0]?.message?.content;
    return typeof content === "string" ? content : "";
  };
}
