// LLM agnóstico: una interfaz mínima + adaptadores por REST (fetch), sin SDKs.
// Se elige el proveedor con LLM_PROVIDER. Solo se usa para /wiki ask.

import type { Config } from "./config.js";

export interface Llm {
  ask(question: string, context: string): Promise<string>;
}

const SYSTEM =
  "You are an assistant that answers questions about the wiki of a kriegspiel game. " +
  "Answer clearly and concisely, using ONLY the provided context. " +
  "If the context does not contain the answer, say so explicitly.";

function anthropic(cfg: Config["llm"]): Llm {
  return {
    async ask(question, context) {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": cfg.anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: cfg.anthropicModel,
          max_tokens: 1024,
          system: SYSTEM,
          messages: [{ role: "user", content: `Context:\n${context}\n\nQuestion: ${question}` }],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
      const data = (await res.json()) as { content: { text: string }[] };
      return data.content.map((c) => c.text).join("");
    },
  };
}

function openai(cfg: Config["llm"]): Llm {
  return {
    async ask(question, context) {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.openaiKey}` },
        body: JSON.stringify({
          model: cfg.openaiModel,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: `Context:\n${context}\n\nQuestion: ${question}` },
          ],
        }),
      });
      if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
      const data = (await res.json()) as { choices: { message: { content: string } }[] };
      return data.choices[0]?.message.content ?? "";
    },
  };
}

function ollama(cfg: Config["llm"]): Llm {
  return {
    async ask(question, context) {
      const res = await fetch(`${cfg.ollamaUrl}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: cfg.ollamaModel,
          stream: false,
          messages: [
            { role: "system", content: SYSTEM },
            { role: "user", content: `Context:\n${context}\n\nQuestion: ${question}` },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
      const data = (await res.json()) as { message: { content: string } };
      return data.message.content;
    },
  };
}

export function makeLlm(cfg: Config["llm"]): Llm | null {
  switch (cfg.provider) {
    case "claude":
      return anthropic(cfg);
    case "openai":
      return openai(cfg);
    case "ollama":
      return ollama(cfg);
    default:
      return null; // 'none': /wiki ask avisará de que la IA está desactivada
  }
}
