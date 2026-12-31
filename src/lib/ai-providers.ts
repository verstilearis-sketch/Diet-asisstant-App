import { GoogleGenAI, ThinkingLevel } from '@google/genai';

// ── Shared AI provider chain: Groq first, then Gemini ───────────────
// Used by the recipe and meal-parsing API routes. Callers pass their own
// prompts; this file only handles model selection, requests and fallbacks.

const GROQ_MODEL_PREFERENCE = [
  process.env.GROQ_MODEL,
  // llama-3.1-8b-instant was decommissioned by Groq on 2026-08-16;
  // openai/gpt-oss-20b is Groq's official replacement.
  'openai/gpt-oss-20b',
  // qwen3-32b is gone from Groq (404s) — qwen3.8-27b is the current Qwen.
  'qwen/qwen3.8-27b',
  'openai/gpt-oss-120b', // production; kimi-k2 was decommissioned
].filter((m): m is string => !!m);
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
// OpenRouter: third link in the chain — separate free-model quota pool.
// Verified live Nov 12, 2026 — the old free list is gone from OpenRouter.
const OPENROUTER_MODEL_PREFERENCE = [
  process.env.OPENROUTER_MODEL,
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
].filter((m): m is string => !!m);
const OPENROUTER_VISION_PREFERENCE = [
  process.env.OPENROUTER_VISION_MODEL,
  'nvidia/nemotron-3.5-super-vl:free',
].filter((m): m is string => !!m);
const OPENROUTER_REFERER = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : 'https://diet-asisstant-app.vercel.app';
// NOTE: GitHub Models was retired by GitHub on July 30, 2026 — removed from
// all chains. Chain is now: Groq → Gemini → OpenRouter → Pollinations.

export type ProviderName = 'groq' | 'gemini' | 'openrouter' | 'pollinations';

/** Public model names the chain prefers first — safe to show in
 *  diagnostics; contains no key material. */
export function preferredModelNames(): Record<'gemini' | 'groq' | 'openrouter', string> {
  return {
    gemini: GEMINI_MODEL,
    groq: GROQ_MODEL_PREFERENCE[0],
    openrouter: OPENROUTER_MODEL_PREFERENCE[0],
  };
}

export type Attempt = { ok: true; reply: string; truncated?: boolean } | { ok: false; reason: string };

let cachedGroqModel: string | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function isTransientError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  if (status === 429) return true;
  if (typeof status === 'number' && status >= 500 && status <= 504) return true;
  return /429|rate.?limit|quota|resource.?exhausted|50[0234]|overloaded|unavailable|deadline|timed? ?out/i.test(
    String(err).slice(0, 300),
  );
}

/** fetch() that rides through 429s and transient 5xx with backoff (honors Retry-After).
 *  Each attempt is capped at 20s so a hanging provider fails fast instead of
 *  stalling the whole chain. */
async function fetchWithBackoff(url: string, init: RequestInit, maxRetries = 3): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(20000),
    });
    const retryable = res.status === 429 || (res.status >= 500 && res.status <= 504);
    if (!retryable || attempt >= maxRetries) return res;
    const retryAfter = Number(res.headers.get('retry-after'));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? Math.min(5000, retryAfter * 1000)
      : Math.min(8000, 1000 * 2 ** attempt);
    await res.arrayBuffer().catch(() => {});
    await sleep(waitMs);
  }
}

async function pickGroqModel(apiKey: string): Promise<string> {
  if (cachedGroqModel) return cachedGroqModel;
  let available: Set<string> | null = null;
  try {
    // Fast metadata call — one shot, 8s, no retries. A slow model list must
    // never stall the hot path: serverless instances re-discover often, and
    // the old 3-retry × 20s discovery could eat the whole request budget
    // before the first real attempt. On failure, fall back blind to the
    // preference order — the completion call 404s fast if the model is dead.
    const res = await fetchWithBackoff('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    }, 0);
    if (res.ok) {
      const data = await res.json();
      available = new Set(
        ((data?.data ?? []) as { id?: string }[]).map((m) => m.id).filter(Boolean) as string[],
      );
    }
  } catch {
    // fall through to preference order
  }
  const pick =
    (available && GROQ_MODEL_PREFERENCE.find((m) => available!.has(m))) ||
    GROQ_MODEL_PREFERENCE[0];
  cachedGroqModel = pick;
  return pick;
}

export async function tryGroq(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<Attempt> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return { ok: false, reason: 'GROQ_API_KEY not set' };
  try {
    const attempted = new Set<string>();
    for (let attempt = 0; attempt < 3; attempt++) {
      const model = await pickGroqModel(apiKey);
      if (attempted.has(model)) break;
      attempted.add(model);
      const res = await fetchWithBackoff('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? 1000,
          // gpt-oss/qwen are reasoning models: without this, hidden
          // reasoning eats the token budget and replies come back empty.
          reasoning_effort: 'low',
          stream: false,
        }),
      }, 1); // one retry for transient blips, then fail over fast
      if (res.ok) {
        const data = await res.json();
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (!reply) return { ok: false, reason: 'empty response body' };
        // finish_reason 'length' = cut off at max_tokens. Flag it so the
        // caller retries with a bigger budget instead of failing over.
        const truncated = data?.choices?.[0]?.finish_reason === 'length';
        return { ok: true, reply, truncated };
      }
      const errText = (await res.text()).slice(0, 200);
      // 429/5xx are per-model quotas on Groq — the next model has its own
      // pool, so fail over within Groq instead of giving up on it.
      if (res.status === 429 || res.status >= 500 ||
          (res.status === 404 && /model_not_found|does not exist|decommissioned/i.test(errText))) {
        cachedGroqModel = null;
        // Discovery may be down too — try the next preferred model directly
        // instead of re-running discovery and landing on the same dead one.
        const next = GROQ_MODEL_PREFERENCE.find((m) => !attempted.has(m));
        if (next) cachedGroqModel = next;
        continue;
      }
      return { ok: false, reason: `HTTP ${res.status}` };
    }
    return { ok: false, reason: 'no working Groq model found' };
  } catch (err) {
    return { ok: false, reason: `request failed — ${String(err).slice(0, 120)}` };
  }
}

export async function tryGemini(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<Attempt> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, reason: 'GEMINI_API_KEY not set' };
  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await withSdkBackoff(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        config: {
          systemInstruction: systemPrompt,
          // temperature is deprecated/ignored on Gemini 3.x; thinking
          // level is the control now. LOW keeps first-token latency down
          // and stops hidden thinking eating the output budget.
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: opts.maxTokens ?? 1000,
        },
      }),
    );
    const reply = response.text?.trim();
    if (!reply) return { ok: false, reason: 'empty response body' };
    // Gemini signals truncation via finishReason 'MAX_TOKENS'.
    const finishReason = (response as unknown as { candidates?: { finishReason?: string }[] })?.candidates?.[0]?.finishReason;
    return { ok: true, reply, truncated: finishReason === 'MAX_TOKENS' };
  } catch (err) {
    return { ok: false, reason: `request failed — ${String(err).slice(0, 120)}` };
  }
}

/** Run the provider chain, Gemini first — Salik has a Pro subscription, so
 *  its quota is the one to spend; Groq then OpenRouter are fallbacks, and
 *  keyless Pollinations is the last resort. A provider that just
 *  rate-limited sits out for a minute rather than being retried into the
 *  ground. Returns the first successful reply. */
export async function runAiChain(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number; validate?: (reply: string) => boolean; _bumped?: boolean } = {},
): Promise<{ ok: true; reply: string; provider: ProviderName } | { ok: false; failures: string[] }> {
  const failures: string[] = [];
  for (const provider of rotatedOrder()) {
    const runProvider = (o: typeof opts) =>
      provider === 'groq'
        ? tryGroq(systemPrompt, userPrompt, o)
        : provider === 'gemini'
          ? tryGemini(systemPrompt, userPrompt, o)
          : provider === 'pollinations'
            ? tryPollinations(systemPrompt, userPrompt, o)
            : tryOpenRouter(systemPrompt, userPrompt, o);
    const attempt = await runProvider(opts);
    if (attempt.ok) {
      // Truncated at the token budget — retry THIS provider with double the
      // budget instead of burning a failover hop. A different provider would
      // likely truncate too.
      if (attempt.truncated && !opts._bumped) {
        failures.push(`${provider} (truncated at ${(opts.maxTokens ?? 1000)} tokens, retrying with more)`);
        const bumped = await runProvider({ ...opts, maxTokens: (opts.maxTokens ?? 1000) * 2, _bumped: true });
        if (bumped.ok && !bumped.truncated) {
          if (opts.validate && !opts.validate(bumped.reply)) {
            failures.push(`${provider} (unusable response)`);
            continue;
          }
          return { ok: true, reply: bumped.reply, provider };
        }
        // Retry also truncated/failed — fall through and treat the original
        // reply with the normal validation path below.
        if (bumped.ok) attempt.reply = bumped.reply;
        else failures.push(`${provider} (retry: ${bumped.reason})`);
      }
      // A reply that isn't usable (e.g. bad JSON) fails over to the next
      // provider instead of killing the whole chain.
      if (opts.validate && !opts.validate(attempt.reply)) {
        failures.push(`${provider} (unusable response)`);
        continue;
      }
      // Never promote the last-resort provider to the front of the rotation.
      return { ok: true, reply: attempt.reply, provider };
    }
    failures.push(`${provider} (${attempt.reason})`);
    if (/429|rate.?limit|quota|resource.?exhausted/i.test(attempt.reason)) {
      markCooldown(provider);
    }
  }
  return { ok: false, failures };
}

// ── Rotation + cooldown ─────────────────────────────────────────

const COOLDOWN_MS = 60000;
const cooldownUntil = new Map<ProviderName, number>();

function markCooldown(provider: ProviderName, ms: number = COOLDOWN_MS) {
  cooldownUntil.set(provider, Date.now() + ms);
}

/** Provider order: Gemini first, always — Salik has a Pro subscription,
 *  so its quota is the one to spend; Groq then OpenRouter are fallbacks,
 *  cooling-down providers last. */
function rotatedOrder(): ProviderName[] {
  const now = Date.now();
  const ready: ProviderName[] = [];
  const cooling: ProviderName[] = [];
  for (const p of ['gemini', 'groq', 'openrouter'] as ProviderName[]) {
    ((cooldownUntil.get(p) ?? 0) > now ? cooling : ready).push(p);
  }
  // Pollinations is keyless and weakest — always absolute last, never rotated
  // into the lead, so it only fires when every real provider has failed.
  return [...ready, ...cooling, 'pollinations'];
}

// ── OpenRouter (third link — separate free-model quota pool) ────

function openRouterHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'HTTP-Referer': OPENROUTER_REFERER,
    'X-Title': 'Diet Assistant',
  };
}

async function pickOpenRouterModel(
  apiKey: string,
  preference: string[],
  cache: { model: string | null },
): Promise<string> {
  if (cache.model) return cache.model;
  let available: Set<string> | null = null;
  try {
    // Fast metadata call — one shot, 8s, no retries (see pickGroqModel).
    const res = await fetchWithBackoff('https://openrouter.ai/api/v1/models', {
      headers: openRouterHeaders(apiKey),
      signal: AbortSignal.timeout(8000),
    }, 0);
    if (res.ok) {
      const data = await res.json();
      available = new Set(
        ((data?.data ?? []) as { id?: string }[]).map((m) => m.id).filter(Boolean) as string[],
      );
    }
  } catch {
    // fall through to preference order
  }
  const pick =
    (available && preference.find((m) => available!.has(m))) || preference[0];
  cache.model = pick;
  return pick;
}

const openRouterTextCache = { model: null as string | null };
const openRouterVisionCache = { model: null as string | null };

export async function tryOpenRouter(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<Attempt> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return { ok: false, reason: 'OPENROUTER_API_KEY not set' };
  try {
    const attempted = new Set<string>();
    for (let attempt = 0; attempt < 3; attempt++) {
      const model = await pickOpenRouterModel(apiKey, OPENROUTER_MODEL_PREFERENCE, openRouterTextCache);
      if (!model || attempted.has(model)) break;
      attempted.add(model);
      const res = await fetchWithBackoff('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: openRouterHeaders(apiKey),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? 1000,
          stream: false,
        }),
      }, 1); // one retry for transient blips, then fail over fast
      if (res.ok) {
        const data = await res.json();
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (!reply) return { ok: false, reason: 'empty response body' };
        const truncated = data?.choices?.[0]?.finish_reason === 'length';
        return { ok: true, reply, truncated };
      }
      const errText = (await res.text()).slice(0, 200);
      // Free-model quotas are per model — rotate on 429/5xx as well as 404.
      if (res.status === 429 || res.status >= 500 ||
          (res.status === 404 && /model_not_found|no such model|does not exist|decommissioned/i.test(errText))) {
        openRouterTextCache.model = null;
        const next = OPENROUTER_MODEL_PREFERENCE.find((m) => !attempted.has(m));
        if (next) openRouterTextCache.model = next;
        continue;
      }
      return { ok: false, reason: `HTTP ${res.status}` };
    }
    return { ok: false, reason: 'no working OpenRouter model found' };
  } catch (err) {
    return { ok: false, reason: `request failed — ${String(err).slice(0, 120)}` };
  }
}

/** Pollinations — last resort. The anonymous Classic tier is now capped
 *  per network (verified live 31 Dec 2026: HTTP 402 "30 replies a day per
 *  network"), and serverless egress IPs are shared, so keyless calls from
 *  production are effectively always exhausted. With POLLINATIONS_API_KEY
 *  set (secret sk_ key from enter.pollinations.ai/keys) we use the keyed
 *  gen.pollinations.ai endpoint, which has no per-IP cap; without a key we
 *  still try Classic — it occasionally answers early in the UTC day. */
export async function tryPollinations(
  systemPrompt: string,
  userPrompt: string,
  opts: { maxTokens?: number; temperature?: number; timeoutMs?: number } = {},
): Promise<Attempt> {
  const apiKey = process.env.POLLINATIONS_API_KEY;
  const attempts: { url: string; model: string; headers: Record<string, string> }[] = apiKey
    ? [
        {
          url: 'https://gen.pollinations.ai/v1/chat/completions',
          model: process.env.POLLINATIONS_MODEL || 'openai-fast',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        },
        {
          url: 'https://text.pollinations.ai/openai',
          model: 'openai-fast',
          headers: { 'Content-Type': 'application/json' },
        },
      ]
    : [
        { url: 'https://text.pollinations.ai/openai', model: 'openai-fast', headers: { 'Content-Type': 'application/json' } },
        // Alias fallback: the classic alias mapping has broken before
        // (400s for days in Dec 2026) while the alias kept working.
        { url: 'https://text.pollinations.ai/openai', model: 'openai', headers: { 'Content-Type': 'application/json' } },
      ];
  let lastReason = 'no attempt made';
  for (const a of attempts) {
    try {
      const res = await fetch(a.url, {
        method: 'POST',
        headers: a.headers,
        body: JSON.stringify({
          model: a.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? 1000,
          private: true,
          stream: false,
        }),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 25000),
      });
      if (!res.ok) {
        lastReason = `HTTP ${res.status}`;
        continue;
      }
      const data = await res.json();
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        lastReason = 'empty response body';
        continue;
      }
      const truncated = data?.choices?.[0]?.finish_reason === 'length';
      return { ok: true, reply, truncated };
    } catch (err) {
      lastReason = `request failed — ${String(err).slice(0, 120)}`;
    }
  }
  return { ok: false, reason: lastReason };
}

/** Vision via OpenRouter (fallback when Gemini vision is down). */
export async function tryOpenRouterVision(
  imageBase64: string,
  mimeType: string,
  prompt: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<Attempt> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return { ok: false, reason: 'OPENROUTER_API_KEY not set' };
  try {
    const attempted = new Set<string>();
    for (let attempt = 0; attempt < 2; attempt++) {
      const model = await pickOpenRouterModel(apiKey, OPENROUTER_VISION_PREFERENCE, openRouterVisionCache);
      if (!model || attempted.has(model)) break;
      attempted.add(model);
      const res = await fetchWithBackoff('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: openRouterHeaders(apiKey),
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
              ],
            },
          ],
          temperature: opts.temperature ?? 0.2,
          max_tokens: opts.maxTokens ?? 400,
          stream: false,
        }),
        // Tight cap: fail fast so the overall request stays under the
        // serverless time budget.
        signal: AbortSignal.timeout(30000),
      }, 1);
      if (res.ok) {
        const data = await res.json();
        const reply = data?.choices?.[0]?.message?.content?.trim();
        if (!reply) return { ok: false, reason: 'empty response body' };
        return { ok: true, reply };
      }
      const errText = (await res.text()).slice(0, 200);
      if (res.status === 404 && /model_not_found|no such model|does not exist|decommissioned/i.test(errText)) {
        openRouterVisionCache.model = null;
        continue;
      }
      return { ok: false, reason: `HTTP ${res.status}` };
    }
    return { ok: false, reason: 'no working OpenRouter vision model found' };
  } catch (err) {
    return { ok: false, reason: `request failed — ${String(err).slice(0, 120)}` };
  }
}

/** Wrap a Gemini SDK call with backoff for 429s and transient 5xx. */
async function withSdkBackoff<T>(fn: () => Promise<T>, maxRetries = 1, timeoutMs = 15000): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      // Cap each SDK call so a hanging provider fails fast.
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          fn(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`SDK call timed out after ${timeoutMs}ms`)), timeoutMs);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch (err) {
      if (!isTransientError(err) || attempt >= maxRetries) throw err;
      await sleep(Math.min(8000, 1000 * 2 ** attempt));
    }
  }
}

/** Vision via Gemini: describe/estimate what's in a photo. Groq's vision
 *  models keep retiring, so photos go straight to Gemini. */
export async function tryGeminiVision(
  imageBase64: string,
  mimeType: string,
  prompt: string,
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<Attempt> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { ok: false, reason: 'GEMINI_API_KEY not set' };
  try {
    const ai = new GoogleGenAI({ apiKey });
    // Vision gets a tight timeout (25s) and NO retry — fail over to the next
    // provider immediately instead of burning the serverless time budget.
    const response = await withSdkBackoff(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }, { inlineData: { mimeType, data: imageBase64 } }],
          },
        ],
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          maxOutputTokens: opts.maxTokens ?? 400,
        },
      }), 0, 25000,
    );
    const reply = response.text?.trim();
    if (!reply) return { ok: false, reason: 'empty response body' };
    return { ok: true, reply };
  } catch (err) {
    return { ok: false, reason: `request failed — ${String(err).slice(0, 120)}` };
  }
}

/** Pull a JSON object out of a model reply that may include code fences. */
export function extractJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    const obj = JSON.parse(cleaned.slice(start, end + 1));
    return obj && typeof obj === 'object' ? (obj as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
