// GLM 5.3 Flash on OpenRouter, answering in JSON: SERVER ONLY.

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const MODEL = "z-ai/glm-5.3-flash";

interface GlmRequest {
  instructions: string;
  content: string;
  maxTokens: number;
  timeoutMs: number;
  apiKey: string;
}

export async function askGlm({ instructions, content, maxTokens, timeoutMs, apiKey }: GlmRequest): Promise<string> {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content },
      ],
      response_format: { type: "json_object" },
      reasoning: { effort: "low" },
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
  const data = await res.json();
  return String(data?.choices?.[0]?.message?.content ?? "");
}

/** The JSON object in an answer, which may come wrapped in a code block. */
export function readJsonAnswer(answer: string): Record<string, unknown> {
  return JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1));
}
