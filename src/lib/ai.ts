/**
 * Calls Groq (an OpenAI-compatible API) and returns the JSON the model wrote, or null if it is not set up or fails.
 * Env: GROQ_API_KEY (from console.groq.com), optional GROQ_MODEL. Server only: the key never reaches the browser.
 */
export const aiConfigured = () => !!process.env.GROQ_API_KEY;

export async function groqJson(system: string, user: string, opts: { timeoutMs?: number; maxTokens?: number } = {}): Promise<unknown | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.4,
      max_tokens: opts.maxTokens ?? 2500,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const text = j?.choices?.[0]?.message?.content;
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}