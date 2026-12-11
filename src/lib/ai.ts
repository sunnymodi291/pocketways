/**
 * Calls Groq (an OpenAI-compatible API) and returns the JSON the model wrote, or says why it could not.
 * Env: GROQ_API_KEY (from console.groq.com), optional GROQ_MODEL. Server only: the key never reaches the browser.
 *
 * Groq retires models from time to time, so instead of trusting a fixed name the models this key can use are listed
 * and the best chat models are tried in order.
 */
import { logAi } from "./ai-log";

export const aiConfigured = () => !!process.env.GROQ_API_KEY;

export type AiResult = { data: unknown } | { error: string };
type Opts = {
  timeoutMs?: number; maxTokens?: number;
  /** where the call comes from and what kind it is, for the admin log. Labels only, never the text. */
  source?: string; note?: string;
  /** for live chat: think less before answering (the reasoning models spend most of their time thinking) */
  fast?: boolean;
};
type Usage = { prompt: number; completion: number };
type Limits = { reqLeft?: number; reqLimit?: number; tokLeft?: number; tokLimit?: number };

const API = "https://api.groq.com/openai/v1";
const FALLBACK = ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.1-8b-instant"];
const NOT_CHAT = /whisper|guard|safeguard|tts|playai|orpheus|embed|moderation|transcri|speech|distil/i;
const TTL = 6 * 3600_000;
const g = globalThis as unknown as { __twmodels?: { at: number; key: string; list: string[] } };
export const _resetAiCache = () => { g.__twmodels = undefined; };

/** Bigger, general models first. */
const rank = (id: string) =>
  (/gpt-oss-120b|70b|405b|maverick|235b|versatile/i.test(id) ? 3 : 0) + (/kimi|qwen|gpt-oss|llama|gemma|mixtral|deepseek/i.test(id) ? 1 : 0) - (/8b|instant|20b|mini|small/i.test(id) ? 1 : 0);

/** The chat models this key can use, best first. Falls back to well-known names if the list cannot be read. */
async function candidates(key: string): Promise<string[]> {
  const set = process.env.GROQ_MODEL?.trim();
  let listed: string[] | null = null;
  const hit = g.__twmodels;
  if (hit && hit.key === key && Date.now() - hit.at < TTL) listed = hit.list;
  else {
    const r = await fetch(`${API}/models`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => null)) as { data?: { id?: string; active?: boolean }[] } | null) : null;
    const ids = (j?.data ?? []).filter((m) => m.id && m.active !== false && !NOT_CHAT.test(m.id)).map((m) => m.id!);
    if (ids.length) { listed = ids.sort((a, b) => rank(b) - rank(a)); g.__twmodels = { at: Date.now(), key, list: listed }; }
  }
  return [...new Set([set, ...(listed ?? FALLBACK)].filter(Boolean) as string[])].slice(0, 4);
}

const parse = (text: string): unknown | null => {
  try { return JSON.parse(text); } catch { /* the model wrapped it in text or a code block */ }
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch { /* fall through */ } }
  return null;
};

type Once = AiResult & { next?: boolean; plain?: boolean; usage?: Usage; limits?: Limits };
const int = (h: Headers | undefined, k: string) => { const v = Number.parseInt(h?.get?.(k) ?? "", 10); return Number.isFinite(v) ? v : undefined; };
const limitsOf = (h: Headers | undefined): Limits => ({ reqLeft: int(h, "x-ratelimit-remaining-requests"), reqLimit: int(h, "x-ratelimit-limit-requests"), tokLeft: int(h, "x-ratelimit-remaining-tokens"), tokLimit: int(h, "x-ratelimit-limit-tokens") });
async function once(key: string, model: string, system: string, user: string, opts: Opts, jsonMode: boolean): Promise<Once> {
  let r: Response;
  try {
    r = await fetch(`${API}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model, temperature: 0.4, max_tokens: opts.maxTokens ?? 2500,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
        ...(opts.fast && /gpt-oss/i.test(model) ? { reasoning_effort: "low" } : {}),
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
    const limits = limitsOf(r.headers);
    if (r.status === 401 || r.status === 403) return { error: "Groq rejected the API key. Check GROQ_API_KEY.", limits };
    // Groq counts its limits for each model separately, so when one model is out of allowance the next one may still have some.
    if (r.status === 429) return { error: "Groq's rate limit was reached. Try again in a minute.", limits, next: true };
    const noJson = r.status === 400 && /json|response_format/i.test(msg);
    return { error: `Groq returned ${r.status}${msg ? `: ${msg}` : ""} (model ${model}).`, next: r.status === 400 || r.status === 404, plain: noJson, limits };
  }
  const j = (await r.json().catch(() => null)) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } } | null;
  const usage: Usage = { prompt: j?.usage?.prompt_tokens ?? 0, completion: j?.usage?.completion_tokens ?? 0 };
  const limits = limitsOf(r.headers);
  const text = j?.choices?.[0]?.message?.content;
  if (!text) return { error: "Groq sent an empty answer.", next: true, usage, limits };
  const data = parse(text);
  return data === null ? { error: "The AI answered in an unexpected format. Try again.", next: true, usage, limits } : { data, usage, limits };
}

export async function groqCall(system: string, user: string, opts: Opts = {}): Promise<AiResult> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return { error: "AI is not set up. Add GROQ_API_KEY." };
  const t0 = Date.now();
  const tried: string[] = [];
  const used: Usage = { prompt: 0, completion: 0 };
  let limits: Limits = {};
  const take = (r: Once) => { if (r.usage) { used.prompt += r.usage.prompt; used.completion += r.usage.completion; } if (r.limits) limits = { ...limits, ...Object.fromEntries(Object.entries(r.limits).filter(([, v]) => v !== undefined)) }; };
  const record = (ok: boolean, error?: string) => void logAi({ source: opts.source ?? "other", note: opts.note, model: tried[tried.length - 1] ?? "", ok, error, promptTokens: used.prompt, completionTokens: used.completion, ms: Date.now() - t0, tried: tried.length, ...limits });
  let last: Once = { error: "The AI did not answer." };
  for (const model of await candidates(key)) {
    tried.push(model);
    let res = await once(key, model, system, user, opts, true);
    take(res);
    if ("error" in res && res.plain) { res = await once(key, model, system, user, opts, false); take(res); } // this model has no JSON mode
    if ("data" in res) { record(true); return { data: res.data }; }
    last = res;
    if (!res.next) break; // a bad key or a rate limit will not get better with another model
  }
  console.error("groq:", (last as { error: string }).error, "tried:", tried.join(", "));
  const error = (last as { error: string }).error;
  record(false, error);
  return { error: tried.length > 1 ? `${error} Models tried: ${tried.join(", ")}. If none are available to your Groq account, set GROQ_MODEL in your settings to one from console.groq.com.` : error };
}

/** Same, for callers that only want the JSON. */
export async function groqJson(system: string, user: string, opts: Opts = {}): Promise<unknown | null> {
  const r = await groqCall(system, user, opts);
  return "data" in r ? r.data : null;
}