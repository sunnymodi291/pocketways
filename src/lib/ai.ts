/**
 * Calls Groq (an OpenAI-compatible API) and returns the JSON the model wrote, or says why it could not.
 * Env: GROQ_API_KEY (from console.groq.com), optional GROQ_MODEL. Server only: the key never reaches the browser.
 */
export const aiConfigured = () => !!process.env.GROQ_API_KEY;

export type AiResult = { data: unknown } | { error: string };

/** The configured model first, then fallbacks, in case a model has been retired or does not take JSON mode. */
const models = () => [...new Set([process.env.GROQ_MODEL, "llama-3.3-70b-versatile", "openai/gpt-oss-120b", "llama-3.1-8b-instant"].filter(Boolean) as string[])];

async function once(key: string, model: string, system: string, user: string, opts: { timeoutMs?: number; maxTokens?: number }): Promise<AiResult & { retry?: boolean }> {
  let r: Response;
  try {
    r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model, temperature: 0.4, max_tokens: opts.maxTokens ?? 2500, response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 25_000),
    });
  } catch (e) {
    return { error: (e as Error)?.name === "TimeoutError" ? "Groq took too long to answer. Try again." : "Couldn't reach Groq. Check the internet connection." };
  }
  if (!r.ok) {
    const body = (await r.json().catch(() => null)) as { error?: { message?: string } } | null;
    const msg = (body?.error?.message ?? "").slice(0, 200);
    if (r.status === 401 || r.status === 403) return { error: "Groq rejected the API key. Check GROQ_API_KEY." };
    if (r.status === 429) return { error: "Groq's rate limit was reached. Try again in a minute." };
    return { error: `Groq returned ${r.status}${msg ? `: ${msg}` : ""} (model ${model}).`, retry: r.status === 400 || r.status === 404 };
  }
  const j = (await r.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const text = j?.choices?.[0]?.message?.content;
  if (!text) return { error: "Groq sent an empty answer." };
  try { return { data: JSON.parse(text) }; } catch { return { error: "The AI answered in an unexpected format. Try again." }; }
}

export async function groqCall(system: string, user: string, opts: { timeoutMs?: number; maxTokens?: number } = {}): Promise<AiResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { error: "AI is not set up. Add GROQ_API_KEY." };
  let last: AiResult = { error: "The AI did not answer." };
  for (const model of models()) {
    const res = await once(key, model, system, user, opts);
    if ("data" in res) return res;
    last = res;
    if (!res.retry) break; // a bad key or a rate limit will not get better with another model
  }
  const error = (last as { error: string }).error;
  console.error("groq:", error);
  return { error };
}

/** Same, for callers that only want the JSON. */
export async function groqJson(system: string, user: string, opts: { timeoutMs?: number; maxTokens?: number } = {}): Promise<unknown | null> {
  const r = await groqCall(system, user, opts);
  return "data" in r ? r.data : null;
}