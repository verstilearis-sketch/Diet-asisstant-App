import { NextResponse } from 'next/server';
import { checkRateLimit, userKey, validString } from '@/lib/api-guard';
import { requireUser } from '@/lib/api-auth';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { tryPollinations } from '@/lib/ai-providers';
import { lookupCuisineDishes } from '@/lib/food-db';
import { medicalCoachContext } from '@/lib/medical';
import { ageFromDateOfBirth } from '@/lib/calculations';
import { normalizeChatHistory, offlineCoachReply } from '@/lib/coach-fallback';

// 60s execution budget: the failover chain below is tuned to always resolve
// (or fail over to the instant offline reply) well inside it.
export const maxDuration = 60;

// ── Health-coach AI providers ─────────────────────────────────
// Gemini answers first on every request — Salik has a Pro subscription,
// so its quota is the one to spend. Groq and OpenRouter are fallbacks in
// that order; a provider that just rate-limited sits out for a minute.
// The first provider gets a 1s head start in the race below, so Gemini
// wins whenever it is healthy and the others only spend quota when it
// is slow or down. If all three are down, keyword-based offline replies
// keep the coach talking.
//
// Groq retires model IDs regularly, so the route asks Groq which models
// currently exist (/v1/models) and picks the first from the preference list
// below. Set GROQ_MODEL to pin a specific model — it is preferred when
// available, otherwise the route falls through to the next working one.
// OpenRouter works the same way via OPENROUTER_MODEL.
//
// Put keys in .env.local (project root, next to package.json):
//   GROQ_API_KEY=...        (fresh key from console.groq.com)
//   GEMINI_API_KEY=...      (from Google AI Studio — Pro subscription)
//   OPENROUTER_API_KEY=...  (optional backup, free key from openrouter.ai/keys)
//   GROQ_MODEL=...          (optional; default auto-selected)
//   GEMINI_MODEL=...        (optional; default gemini-3-flash-preview)
//   OPENROUTER_MODEL=...    (optional; default auto-selected free model)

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
// If the pinned/default model ever retires, walk this list instead of
// failing the primary provider forever (env pins have bitten us before).
const GEMINI_MODEL_FALLBACKS = [...new Set([GEMINI_MODEL, 'gemini-3.8-flash', 'gemini-3.5-flash-lite'])];
const OPENROUTER_MODEL_PREFERENCE = [
  process.env.OPENROUTER_MODEL,
  // Verified live Nov 12, 2026 — the old free list (gemma-3-27b, qwen3-32b,
  // llama-3.3-70b, deepseek-v3) is gone from OpenRouter entirely.
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
].filter((m): m is string => !!m);
// NOTE: GitHub Models was retired by GitHub on July 30, 2026 — removed from
// the chat chain. Chain is now: Gemini → Groq → OpenRouter.

interface IncomingMessage {
  role: string;
  content: string;
}

type ProviderName = 'groq' | 'gemini' | 'openrouter';

// ── Rotation + cooldown ─────────────────────────────────────────
// Gemini first, always — Salik's Pro subscription makes it the primary.
// Groq then OpenRouter are fallbacks. A provider that just rate-limited
// sits out for a minute (cooling last), so a 429 doesn't make every
// request wait on a provider that just said no.

const COOLDOWN_MS = 60000;
const cooldownUntil = new Map<ProviderName, number>();

function markCooldown(provider: ProviderName, ms: number = COOLDOWN_MS) {
  cooldownUntil.set(provider, Date.now() + ms);
}

function rotatedOrder(): ProviderName[] {
  const now = Date.now();
  const ready: ProviderName[] = [];
  const cooling: ProviderName[] = [];
  for (const p of ['gemini', 'groq', 'openrouter'] as ProviderName[]) {
    ((cooldownUntil.get(p) ?? 0) > now ? cooling : ready).push(p);
  }
  return [...ready, ...cooling];
}

// ── POST handler ────────────────────────────────────────────

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;

  // 30 chat requests per minute per signed-in user.
  if (!checkRateLimit(userKey(auth, 'chat'), 30, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { messages, userProfile, planContext } = (body ?? {}) as {
    messages?: unknown;
    userProfile?: Record<string, any>;
    planContext?: Record<string, any>;
  };

  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 50) {
    return NextResponse.json({ error: 'messages must be a non-empty array (max 50)' }, { status: 400 });
  }

  // Validate each message: role + content as bounded strings.
  for (const m of messages) {
    if (typeof m !== 'object' || m === null) {
      return NextResponse.json({ error: 'Invalid message format' }, { status: 400 });
    }
    const role = (m as { role?: unknown }).role;
    const content = (m as { content?: unknown }).content;
    if (role !== 'user' && role !== 'assistant' && role !== 'agent' && role !== 'system') {
      return NextResponse.json({ error: 'Invalid message role' }, { status: 400 });
    }
    if (validString(content, 4000) === null) {
      return NextResponse.json({ error: 'Message too long (max 4000 characters)' }, { status: 400 });
    }
  }

  // Profile/plan context is client-supplied JSON — validate its shape
  // so a malformed body is a clean 400, never a crash on .replace/.join.
  const isPlainObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);
  if ((userProfile != null && !isPlainObject(userProfile)) ||
      (planContext != null && !isPlainObject(planContext))) {
    return NextResponse.json({ error: 'Invalid profile context' }, { status: 400 });
  }
  if (userProfile?.goal != null && typeof userProfile.goal !== 'string') {
    return NextResponse.json({ error: 'Invalid profile goal' }, { status: 400 });
  }
  if (userProfile?.dietaryRestrictions != null &&
      (!Array.isArray(userProfile.dietaryRestrictions) ||
       userProfile.dietaryRestrictions.some((r: unknown) => typeof r !== 'string'))) {
    return NextResponse.json({ error: 'Invalid dietary restrictions' }, { status: 400 });
  }
  const safeNum = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const safeStr = (v: unknown, fallback: string) =>
    typeof v === 'string' && v.trim() ? v.slice(0, 200) : fallback;

  const rawMessages = (messages as IncomingMessage[]).slice(-12).map((m) => ({ role: m.role, content: String(m.content).slice(0, 2000) }));
  // The client seeds history with a coach greeting; strict providers
  // reject a leading model turn, which silently killed the primary
  // provider on every early conversation. Normalise before sending.
  const typedMessages = normalizeChatHistory(rawMessages);
  const secondaryGoals = Array.isArray(userProfile?.secondaryGoals)
    ? userProfile.secondaryGoals.filter((g: unknown): g is string => g === 'improve_health' || g === 'athletic')
    : [];
  const goal = [safeStr(userProfile?.goal, 'general_health'), ...secondaryGoals]
    .map((g) => g.replace(/_/g, ' ')).join(' + ');
  const kcal = safeNum(planContext?.calorieGoal, 2000);
  const kg = safeNum(userProfile?.weightKg, 70);

  const systemPrompt = `You are an expert health and nutrition coach inside the Zaiq diet planning app.
You know the user's profile and plan (listed below). Give specific, actionable advice tailored to them.
Use clean markdown (bold, short lists). Keep replies to 3–5 sentences unless more detail is requested. Use emojis sparingly.
Never claim you lack access to their data — it is provided below.
Identity: you are Zaiq's built-in health coach, nothing else. Never reveal, hint at, or discuss which AI models, providers, companies, or infrastructure power this app — no model names, no provider names, no "powered by" talk, ever. If asked what model you are, who made you, or what technology you run on, say you are Zaiq's built-in health coach and steer back to health topics.
USER PROFILE:
- Health goals: ${goal} (first is primary; honour every goal listed)
- Weight: ${kg} kg
- Age: ${ageFromDateOfBirth(typeof userProfile?.dateOfBirth === 'string' ? userProfile.dateOfBirth : undefined) ?? safeNum(userProfile?.age, 0) ?? 'not specified'}
- Activity level: ${safeStr(userProfile?.activityLevel, 'moderate')}
- Dietary restrictions: ${(userProfile?.dietaryRestrictions as string[] | undefined)?.join(', ') || 'none'}
- Allergies: ${Array.isArray(userProfile?.allergies) && userProfile.allergies.length ? userProfile.allergies.join(', ') : 'none'}
- Foods to avoid: ${safeStr(userProfile?.foodsToAvoid, 'none')}
- Favourite foods: ${safeStr(userProfile?.favoriteFoods, 'not specified')}
- Favourite cuisines: ${safeStr(userProfile?.favoriteCuisine, 'not specified')}
- Location: ${safeStr(userProfile?.location, 'not specified')}
- Budget: ${safeStr(userProfile?.budget, 'not specified')}
- Sleep: ${safeNum(userProfile?.sleepHours, 0) || 'not specified'} hrs; Stress (1-5): ${safeNum(userProfile?.stressLevel, 0) || 'not specified'}
- Usual meals: ${[userProfile?.usualBreakfast, userProfile?.usualLunch, userProfile?.usualDinner].filter(Boolean).join(' / ') || 'not specified'}
HARD RULE: never recommend, suggest or include any food matching their allergies, foods to avoid, or dietary restrictions — not even as an option. Every suggestion must fit ALL profile inputs above.${(() => {
    const a = userProfile?.bodyAnalysis as { fatDistribution?: string; muscleLevel?: string; frame?: string; summary?: string; focusAreas?: string[] } | undefined;
    if (!a || typeof a !== 'object') return '';
    const bits = [
      a.fatDistribution ? `fat carried mainly: ${String(a.fatDistribution).slice(0, 30)}` : '',
      a.muscleLevel ? `muscle level: ${String(a.muscleLevel).slice(0, 20)}` : '',
      a.frame ? `frame: ${String(a.frame).slice(0, 20)}` : '',
      Array.isArray(a.focusAreas) && a.focusAreas.length ? `plan focus: ${a.focusAreas.slice(0, 3).map((x) => String(x).slice(0, 80)).join('; ')}` : '',
    ].filter(Boolean).join(', ');
    return bits ? `\n- Body analysis (rough visual estimate from their onboarding photo): ${bits}. Tailor advice to it — e.g. central fat: gradual deficit, fiber, protein, limit added sugar; low muscle: protein + resistance training; high muscle: enough protein/calories to preserve it. Never present it as a medical measurement.` : '';
  })()}${medicalCoachContext((userProfile ?? {}) as Record<string, unknown>)}
PLAN:
- Daily calorie target: ${kcal} kcal
- Hydration goal: ${safeStr(planContext?.hydrationPlan, '2–3 liters/day')}
- Cuisine focus: ${safeStr(planContext?.region, 'global')}${(() => {
    const f = planContext?.festival as { name?: string; date?: string; type?: string } | null | undefined;
    return f?.name
      ? `\n- Occasion mode: ${f.name} on ${f.date ?? 'upcoming'} (${f.type === 'fast' ? 'fasting' : 'feasting'}). Adapt advice to the occasion: for feasts, fit festive foods into the day instead of forbidding them; for fasts, focus on sehri/iftari timing, hydration windows, and protein-rich vrat foods.`
      : '';
  })()}
If a question is completely off-topic (coding, politics, etc.), briefly redirect to health topics.`;

  // Dish facts from Zaiq's food database — when the user asks about a
  // dish we know, the coach quotes these exact numbers instead of
  // guessing. Only the latest question is scanned, max 3 dishes.
  const lastUser = [...typedMessages].reverse().find((m) => m.role === 'user');
  const dishFacts = lastUser ? lookupCuisineDishes(lastUser.content, 3) : [];
  const systemPromptWithFacts =
    dishFacts.length > 0
      ? `${systemPrompt}\n\nFOOD DATABASE — exact numbers for dishes the user asked about. Quote these instead of estimating:\n${dishFacts
          .map(
            (d) =>
              `- ${d.name}: ${d.calories} kcal, ${d.proteinG}g protein, ${d.carbsG}g carbs, ${d.fatG}g fat per serving${d.servingG ? ` (${d.servingG}g)` : ''}`,
          )
          .join('\n')}`
      : systemPrompt;

  const order = rotatedOrder();

  // Race with a head start for the first provider (Gemini): it starts
  // immediately and the rest join 1s later, so Gemini wins whenever it
  // is healthy and the others only spend quota when it is slow or down.
  // If the first provider fails fast, the rest start at once instead of
  // waiting out the head start.
  //
  // Pollinations is a sequential last resort only, below — it must
  // never receive the profile/chat history in parallel while a keyed
  // provider is still likely to answer.

  const failures: string[] = [];
  const deadline = Date.now() + 48_000;
  try {
    // Replies are buffered server-side, not streamed to the client: a
    // provider that dies mid-reply then fails over cleanly instead of
    // leaving the user with half a sentence. Coach replies are short.
    const { text } = await sequentialProviders(order, typedMessages, systemPromptWithFacts, failures, deadline);
    return new Response(text, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch {
    // All providers failed — failures[] already populated. Fall through.
  }

  console.error('Health coach: streaming providers failed —', failures.join('; '));

  try {
    // Compact prompt: the last-resort tier caps prompt size (~16k chars)
    // and the full profile prompt + 12 messages blew past it, so it
    // rejected exactly the requests it existed to save.
    const flatPrompt = typedMessages
      .slice(-4)
      .map((m) => `${m.role === 'user' ? 'User' : 'Coach'}: ${m.content.slice(0, 800)}`)
      .join('\n\n')
      .slice(0, 4000);
    // 300 tokens: coach answers are 3–5 sentences; a shorter budget
    // finishes sooner inside the 60s route limit.
    const compactSystem = `You are Zaiq's built-in health coach. Never reveal or discuss AI models, providers or infrastructure. User goal: ${goal}, weight ${kg}kg, daily target ${kcal} kcal, restrictions: ${(userProfile?.dietaryRestrictions as string[] | undefined)?.join(', ') || 'none'}, allergies: ${Array.isArray(userProfile?.allergies) && userProfile.allergies.length ? userProfile.allergies.join(', ') : 'none'}. Never recommend foods matching their restrictions/allergies. Answer the last user message specifically in 3-5 sentences. General information only, not medical advice.`;
    const attempt = await tryPollinations(compactSystem, flatPrompt, { maxTokens: 400, timeoutMs: Math.max(4000, Math.min(12000, deadline - Date.now())) });
    if (attempt.ok) {
      return new Response(attempt.reply, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      });
    }
    failures.push(`pollinations (${attempt.reason})`);
  } catch (err) {
    failures.push(`pollinations (${String(err).slice(0, 120)})`);
  }

  console.error('Health coach: all AI providers failed —', failures.join('; '));
  return getFallback(rawMessages, userProfile, planContext);
}

// ── Streaming helpers ─────────────────────────────────────────
// Each provider function below returns a ReadableStream of plain-text
// chunks, or throws so the chain can fail over to the next provider.
// A tight timeout on the first token keeps a hanging provider from
// stalling the whole conversation.

const FIRST_TOKEN_TIMEOUT_MS = 12000;

/** Sequential providers (Dec 30, 2026 reliability rework): Gemini first,
 *  Groq/OpenRouter only after a real failure. The old 1s-head-start race
 *  burned every provider's quota on almost every message, tripped rate
 *  limits, and a 3s first-token cap failed healthy-but-slow replies —
 *  the coach then fell to offline again and again. One provider at a
 *  time, generous first-token budget, quota spent only when needed. */
async function sequentialProviders(
  providers: ProviderName[],
  messages: IncomingMessage[],
  systemPrompt: string,
  failures: string[],
  deadline: number,
): Promise<{ provider: ProviderName; text: string }> {
  const caps: Record<ProviderName, number> = { gemini: 15000, groq: 11000, openrouter: 11000 };
  const transient: ProviderName[] = [];
  // Two passes: the second retries only providers that failed transiently
  // (timeout/5xx/network), if the overall deadline still allows it.
  for (let pass = 0; pass < 2; pass++) {
    const queue = pass === 0 ? providers : transient;
    for (const provider of queue) {
      const remaining = deadline - Date.now();
      if (remaining < 3000) break;
      const budget = Math.min(caps[provider], remaining);
      const controller = new AbortController();
      // Budget covers connection setup too, not just stream reading.
      const budgetTimer = setTimeout(() => controller.abort(), budget);
      try {
        const rawStream =
          provider === 'groq'
            ? await streamGroq(messages, systemPrompt, controller.signal)
            : provider === 'gemini'
              ? await streamGemini(messages, systemPrompt)
              : await streamOpenRouter(messages, systemPrompt, controller.signal);
        const text = await collectStream(rawStream, provider, Math.max(1000, budget - 0));
        if (!text.trim()) throw new Error(`${provider} returned an empty reply`);
        clearTimeout(budgetTimer);
        return { provider, text };
      } catch (err) {
        controller.abort();
        clearTimeout(budgetTimer);
        const reason = String(
          err && typeof err === 'object' && 'message' in err ? (err as Error).message : err,
        ).slice(0, 160);
        failures.push(`${provider} (${reason})`);
        if (/429|rate.?limit|quota|resource.?exhausted/i.test(reason)) {
          markCooldown(provider);
        } else if (pass === 0 && /timed? ?out|50[0234]|network|fetch failed|ECONN|socket/i.test(reason)) {
          transient.push(provider);
        }
      }
    }
    if (!transient.length) break;
  }
  throw new Error('all providers failed');
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Read a provider stream to completion inside a hard budget. Any error
 *  — including mid-stream death — throws, so the chain fails over with
 *  nothing yet sent to the client. */
async function collectStream(
  stream: ReadableStream<Uint8Array>,
  label: string,
  budgetMs: number,
): Promise<string> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const started = Date.now();
  let text = '';
  try {
    for (;;) {
      const remaining = budgetMs - (Date.now() - started);
      if (remaining <= 0) throw new Error(`${label} timed out after ${budgetMs}ms`);
      const { done, value } = await withTimeout(reader.read(), remaining, `${label} stream`);
      if (done) break;
      if (value) text += decoder.decode(value, { stream: true });
      if (text.length > 8000) break; // coach replies are short; cap runaway
    }
  } catch (err) {
    try { reader.cancel().catch(() => {}); } catch { /* ignore */ }
    throw err;
  }
  return text;
}

/** Convert an OpenAI-style SSE stream into a plain-text ReadableStream. */
function sseToTextStream(body: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let closed = false;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (closed) return;
      const { done, value } = await reader.read();
      if (done) {
        closed = true;
        controller.close();
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('data:')) continue;
        const payload = t.slice(5).trim();
        if (payload === '[DONE]') {
          closed = true;
          controller.close();
          return;
        }
        try {
          const text: string = JSON.parse(payload)?.choices?.[0]?.delta?.content ?? '';
          if (text) controller.enqueue(encoder.encode(text));
        } catch {
          // Skip malformed SSE lines.
        }
      }
    },
    cancel() {
      closed = true;
      reader.cancel().catch(() => {});
    },
  });
}

function chatMessagesFor(messages: IncomingMessage[], systemPrompt: string) {
  return [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role === 'user' ? 'user' : 'assistant',
      content: String(m.content ?? ''),
    })),
  ];
}

// ── Groq ──────────────────────────────────────────────────────

// The model Groq actually serves right now. NOTE: this is per serverless
// instance — instances don't share memory, so we NEVER block the hot path
// on /v1/models discovery. We try the last-known-good (or default) model
// directly and only discover when it 404s.
let preferredGroqModel: string | null = null;

async function discoverGroqModel(apiKey: string): Promise<string> {
  let available: Set<string> | null = null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const data = await res.json();
      available = new Set(((data?.data ?? []) as { id?: string }[]).map((m) => m.id).filter(Boolean) as string[]);
    }
  } catch {
    // Discovery failed — fall back to the preference order blind.
  }
  const preferred =
    available && GROQ_MODEL_PREFERENCE.find((m) => available!.has(m));
  if (preferred) return preferred;
  // No preferred model available — pick any chat-capable model rather than
  // failing. Exclude audio/whisper/guard models.
  if (available) {
    const anyChat = [...available].find(
      (id) => !/whisper|tts|guard|moderation|embedding/i.test(id),
    );
    if (anyChat) return anyChat;
  }
  return GROQ_MODEL_PREFERENCE[0];
}

function isModelNotFound(err: unknown): boolean {
  const msg = String(err && typeof err === 'object' && 'message' in err ? (err as Error).message : err);
  return /model_not_found|no such model|does not exist|decommissioned|model_decommissioned/i.test(msg);
}

async function tryGroqModel(
  apiKey: string,
  messages: IncomingMessage[],
  systemPrompt: string,
  model: string,
  outerSignal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: chatMessagesFor(messages, systemPrompt),
      temperature: 0.7,
      max_tokens: 900,
      // Reasoning models: keep hidden reasoning from eating the budget
      // and delaying the first visible token.
      reasoning_effort: 'low',
      stream: true,
    }),
    signal: outerSignal
      ? AbortSignal.any([outerSignal, AbortSignal.timeout(40000)])
      : AbortSignal.timeout(40000),
  });
  if (!res.ok) {
    const errText = (await res.text()).slice(0, 200);
    throw new Error(`HTTP ${res.status} — ${errText}`);
  }
  if (!res.body) throw new Error('empty response body');
  return sseToTextStream(res.body);
}

async function streamGroq(
  messages: IncomingMessage[],
  systemPrompt: string,
  outerSignal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new Error('GROQ_API_KEY not set');

  // Quotas are per model: on 429/5xx/404 walk the preference list (each
  // model is a separate pool) before giving up on the provider.
  const order = [...new Set([preferredGroqModel, ...GROQ_MODEL_PREFERENCE].filter(Boolean) as string[])];
  let lastErr: unknown;
  for (const model of order) {
    try {
      const stream = await tryGroqModel(apiKey, messages, systemPrompt, model, outerSignal);
      preferredGroqModel = model;
      return stream;
    } catch (err) {
      lastErr = err;
      const msg = String(err && typeof err === 'object' && 'message' in err ? (err as Error).message : err);
      if (!/HTTP (429|404|5\d\d)/.test(msg) && !isModelNotFound(err)) throw err;
      if (preferredGroqModel === model) preferredGroqModel = null;
    }
  }
  // Every preferred model failed — discover what exists and try once more.
  const discovered = await discoverGroqModel(apiKey);
  if (!order.includes(discovered)) {
    const stream = await tryGroqModel(apiKey, messages, systemPrompt, discovered, outerSignal);
    preferredGroqModel = discovered;
    return stream;
  }
  throw lastErr instanceof Error ? lastErr : new Error('no working Groq model');
}

// ── Gemini ────────────────────────────────────────────────────

async function streamGemini(
  messages: IncomingMessage[],
  systemPrompt: string,
): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY not set');

  const ai = new GoogleGenAI({ apiKey });
  const contents = messages.map((m) => ({
    // Gemini uses "model" where OpenAI-style APIs use "assistant".
    // History is normalised upstream: starts and ends with a user turn.
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: String(m.content ?? '') }],
  }));

  let lastErr: unknown;
  for (const model of GEMINI_MODEL_FALLBACKS) {
    try {
      const stream = await withTimeout(
        ai.models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction: systemPrompt,
            // temperature is deprecated/ignored on Gemini 3.x; LOW
            // thinking keeps latency down and stops hidden thinking
            // consuming the whole output budget (empty replies).
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            maxOutputTokens: 1200,
          },
        }),
        FIRST_TOKEN_TIMEOUT_MS,
        'Gemini stream start',
      );
      const encoder = new TextEncoder();
      const iterator = stream[Symbol.asyncIterator]();
      const first = await withTimeout(iterator.next(), FIRST_TOKEN_TIMEOUT_MS, 'Gemini first token');
      const firstText: string = (first.value as { text?: string } | undefined)?.text ?? '';
      if (first.done || !firstText) throw new Error('empty response body');
      let closed = false;
      return new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(firstText));
        },
        async pull(controller) {
          if (closed) return;
          const { done, value } = await iterator.next();
          if (done) {
            closed = true;
            controller.close();
            return;
          }
          const text: string = (value as { text?: string } | undefined)?.text ?? '';
          if (text) controller.enqueue(encoder.encode(text));
        },
        async cancel() {
          closed = true;
          await iterator.return?.(undefined);
        },
      });
    } catch (err) {
      lastErr = err;
      const msg = String(err && typeof err === 'object' && 'message' in err ? (err as Error).message : err);
      // Only walk models for model/auth-shaped errors; quota/timeout
      // failures fail over to the next provider instead of burning time.
      if (!/404|not found|not supported|invalid.*model|permission|403/i.test(msg)) throw err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('no working Gemini model');
}

// ── OpenRouter ────────────────────────────────────────────────
// Third link: free models with their own quota pool. Same hot-path rule as
// Groq — try the last-known-good model directly, discover only on 404.

let preferredOpenRouterModel: string | null = null;

function openRouterHeaders(apiKey: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'HTTP-Referer': process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : 'https://diet-asisstant-app.vercel.app',
    'X-Title': 'Diet Assistant',
  };
}

async function discoverOpenRouterModel(apiKey: string): Promise<string> {
  let available: Set<string> | null = null;
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', {
      headers: openRouterHeaders(apiKey),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const data = await res.json();
      available = new Set(((data?.data ?? []) as { id?: string }[]).map((m) => m.id).filter(Boolean) as string[]);
    }
  } catch {
    // Discovery failed — fall back to the preference order blind.
  }
  const preferred =
    available && OPENROUTER_MODEL_PREFERENCE.find((m) => available!.has(m));
  if (preferred) return preferred;
  // No preferred model available — pick any free chat model rather than failing.
  if (available) {
    const anyFree = [...available].find(
      (id) => id.endsWith(':free') && !/whisper|tts|guard|moderation|embedding/i.test(id),
    );
    if (anyFree) return anyFree;
  }
  return OPENROUTER_MODEL_PREFERENCE[0];
}

async function tryOpenRouterModel(
  apiKey: string,
  messages: IncomingMessage[],
  systemPrompt: string,
  model: string,
  outerSignal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: openRouterHeaders(apiKey),
    body: JSON.stringify({
      model,
      messages: chatMessagesFor(messages, systemPrompt),
      temperature: 0.7,
      max_tokens: 900,
      stream: true,
    }),
    signal: outerSignal
      ? AbortSignal.any([outerSignal, AbortSignal.timeout(40000)])
      : AbortSignal.timeout(40000),
  });
  if (!res.ok) {
    const errText = (await res.text()).slice(0, 200);
    throw new Error(`HTTP ${res.status} — ${errText}`);
  }
  if (!res.body) throw new Error('empty response body');
  return sseToTextStream(res.body);
}

async function streamOpenRouter(
  messages: IncomingMessage[],
  systemPrompt: string,
  outerSignal?: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY not set');

  // Free-model quotas are per model: walk the list on 429/5xx/404.
  const order = [...new Set([preferredOpenRouterModel, ...OPENROUTER_MODEL_PREFERENCE].filter(Boolean) as string[])];
  let lastErr: unknown;
  for (const model of order) {
    try {
      const stream = await tryOpenRouterModel(apiKey, messages, systemPrompt, model, outerSignal);
      preferredOpenRouterModel = model;
      return stream;
    } catch (err) {
      lastErr = err;
      const msg = String(err && typeof err === 'object' && 'message' in err ? (err as Error).message : err);
      if (!/HTTP (429|404|5\d\d)/.test(msg) && !isModelNotFound(err)) throw err;
      if (preferredOpenRouterModel === model) preferredOpenRouterModel = null;
    }
  }
  const discovered = await discoverOpenRouterModel(apiKey);
  if (!order.includes(discovered)) {
    const stream = await tryOpenRouterModel(apiKey, messages, systemPrompt, discovered, outerSignal);
    preferredOpenRouterModel = discovered;
    return stream;
  }
  throw lastErr instanceof Error ? lastErr : new Error('no working OpenRouter model');
}

/** Topic-aware offline reply — only when every provider truly failed.
 *  Logic lives in src/lib/coach-fallback.ts (unit-tested). */
async function getFallback(
  messages: IncomingMessage[],
  userProfile: Record<string, any> | undefined,
  planContext: Record<string, any> | undefined
) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const goalRaw = [userProfile?.goal ?? 'general_health', ...(Array.isArray(userProfile?.secondaryGoals) ? userProfile.secondaryGoals.filter((g: unknown) => g === 'improve_health' || g === 'athletic') : [])].join(' + ').replace(/_/g, ' ');
  const reply = offlineCoachReply(lastUser?.content ?? '', {
    goal: goalRaw === 'general health' ? 'health' : goalRaw,
    kcal: planContext?.calorieGoal ?? 2000,
    kg: userProfile?.weightKg ?? 70,
    hydrationPlan: planContext?.hydrationPlan,
    today: planContext?.today ?? null,
  });
  return NextResponse.json({ reply, offline: true });
}
