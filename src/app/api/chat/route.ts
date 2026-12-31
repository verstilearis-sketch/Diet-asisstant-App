import { NextResponse } from 'next/server';
import { checkRateLimit, userKey, validString } from '@/lib/api-guard';
import { requireUser } from '@/lib/api-auth';
import { GoogleGenAI } from '@google/genai';
import { tryPollinations } from '@/lib/ai-providers';
import { lookupCuisineDishes } from '@/lib/food-db';
import { medicalCoachContext } from '@/lib/medical';
import { ageFromDateOfBirth } from '@/lib/calculations';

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
  'moonshotai/kimi-k2-instruct',
].filter((m): m is string => !!m);
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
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

  const typedMessages = (messages as IncomingMessage[]).slice(-12).map((m) => ({ role: m.role, content: String(m.content).slice(0, 2000) }));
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
  try {
    const { provider, stream } = await sequentialProviders(order, typedMessages, systemPromptWithFacts, failures);
    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch {
    // All racers failed — failures[] already populated. Fall through.
  }

  console.error('Health coach: streaming providers failed —', failures.join('; '));

  try {
    const flatPrompt = typedMessages
      .map((m) => `${m.role === 'user' ? 'User' : 'Coach'}: ${m.content}`)
      .join('\n\n');
    // 300 tokens: coach answers are 3–5 sentences; a shorter budget
    // finishes sooner inside the 60s route limit.
    const attempt = await tryPollinations(systemPromptWithFacts, flatPrompt, { maxTokens: 300, timeoutMs: 25000 });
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
  return getFallback(typedMessages, userProfile, planContext);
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
): Promise<{ provider: ProviderName; stream: ReadableStream<Uint8Array> }> {
  for (const provider of providers) {
    const controller = new AbortController();
    try {
      const rawStream =
        provider === 'groq'
          ? await streamGroq(messages, systemPrompt, controller.signal)
          : provider === 'gemini'
            ? await streamGemini(messages, systemPrompt)
            : await streamOpenRouter(messages, systemPrompt, controller.signal);
      const stream = await ensureFirstToken(rawStream, provider);
      return { provider, stream };
    } catch (err) {
      controller.abort();
      const reason = String(
        err && typeof err === 'object' && 'message' in err ? (err as Error).message : err,
      ).slice(0, 160);
      failures.push(`${provider} (${reason})`);
      if (/429|rate.?limit|quota|resource.?exhausted/i.test(reason)) {
        markCooldown(provider);
      }
    }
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

/** Ensure a provider's stream actually carries text — if the first chunk is
 *  empty, throw so the chain fails over instead of returning an empty 200. */
async function ensureFirstToken(
  stream: ReadableStream<Uint8Array>,
  label: string,
): Promise<ReadableStream<Uint8Array>> {
  const reader = stream.getReader();
  try {
    const { done, value } = await withTimeout(reader.read(), FIRST_TOKEN_TIMEOUT_MS, `${label} first token`);
    if (done || !value || value.length === 0) {
      throw new Error(`${label} returned an empty stream`);
    }
    let first = true;
    return new ReadableStream<Uint8Array>({
      async pull(controller) {
        if (first) {
          first = false;
          controller.enqueue(value);
          return;
        }
        const res = await reader.read();
        if (res.done) {
          controller.close();
          return;
        }
        controller.enqueue(res.value);
      },
      cancel() {
        reader.cancel().catch(() => {});
      },
    });
  } catch (err) {
    try {
      reader.cancel().catch(() => {});
    } catch {
      /* ignore */
    }
    throw err;
  }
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
      role: m.role === 'agent' ? 'assistant' : 'user',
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
      max_tokens: 600,
      stream: true,
    }),
    signal: outerSignal
      ? AbortSignal.any([outerSignal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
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

  const firstTry = preferredGroqModel ?? GROQ_MODEL_PREFERENCE[0];
  try {
    const stream = await tryGroqModel(apiKey, messages, systemPrompt, firstTry, outerSignal);
    preferredGroqModel = firstTry;
    return stream;
  } catch (err) {
    // The hardcoded model may have retired — discover what Groq serves right
    // now and retry once, instead of failing over with a stale model id.
    if (isModelNotFound(err)) {
      const discovered = await discoverGroqModel(apiKey);
      if (discovered !== firstTry) {
        const stream = await tryGroqModel(apiKey, messages, systemPrompt, discovered, outerSignal);
        preferredGroqModel = discovered;
        return stream;
      }
    }
    throw err;
  }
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
    // Gemini uses "model" where OpenAI-style APIs use "assistant"
    role: m.role === 'agent' ? 'model' : 'user',
    parts: [{ text: String(m.content ?? '') }],
  }));

  const stream = await withTimeout(
    ai.models.generateContentStream({
      model: GEMINI_MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.7,
        maxOutputTokens: 600,
      },
    }),
    FIRST_TOKEN_TIMEOUT_MS,
    'Gemini stream start',
  );

  const encoder = new TextEncoder();
  const iterator = stream[Symbol.asyncIterator]();
  // Fail fast if the first chunk doesn't arrive promptly.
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
      max_tokens: 600,
      stream: true,
    }),
    signal: outerSignal
      ? AbortSignal.any([outerSignal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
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

  const firstTry = preferredOpenRouterModel ?? OPENROUTER_MODEL_PREFERENCE[0];
  try {
    const stream = await tryOpenRouterModel(apiKey, messages, systemPrompt, firstTry, outerSignal);
    preferredOpenRouterModel = firstTry;
    return stream;
  } catch (err) {
    // Same self-healing as Groq: a retired model id must not kill the
    // provider forever — discover a live free model and retry once.
    if (isModelNotFound(err)) {
      const discovered = await discoverOpenRouterModel(apiKey);
      if (discovered !== firstTry) {
        const stream = await tryOpenRouterModel(apiKey, messages, systemPrompt, discovered, outerSignal);
        preferredOpenRouterModel = discovered;
        return stream;
      }
    }
    throw err;
  }
}

/** Keyword-based offline replies for when no provider answers. Built from the
 *  user's real numbers and today's actual meals, with rotating phrasing —
 *  so it reads like their coach, not one line on a loop. */
async function getFallback(
  messages: IncomingMessage[],
  userProfile: Record<string, any> | undefined,
  planContext: Record<string, any> | undefined
) {
  const lastMsg = (messages?.[messages.length - 1]?.content || '').toLowerCase();
  const goalRaw = [userProfile?.goal ?? 'general_health', ...(Array.isArray(userProfile?.secondaryGoals) ? userProfile.secondaryGoals.filter((g: unknown) => g === 'improve_health' || g === 'athletic') : [])].join(' + ').replace(/_/g, ' ');
  const goal = goalRaw === 'general health' ? 'health' : goalRaw;
  const kcal = planContext?.calorieGoal ?? 2000;
  const kg = userProfile?.weightKg ?? 70;
  const today = planContext?.today as { breakfast?: string; lunch?: string; dinner?: string; totalCalories?: number; totalProtein?: number } | undefined;
  // Same question, same answer; different questions, different answers —
  // rotate phrasing by the question so the fallback never reads like a loop.
  const variant = (n: number) => {
    let h = 0;
    for (let i = 0; i < lastMsg.length; i++) h = (h * 31 + lastMsg.charCodeAt(i)) >>> 0;
    return h % n;
  };
  const proteinTarget = Math.round(kg * 2);

  let reply: string;
  if (/water|hydrat|drink/.test(lastMsg)) {
    reply = `Aim for ${planContext?.hydrationPlan ?? '2–3 liters'} of water daily — a glass first thing in the morning and one before each meal is a solid baseline.`;
  } else if (/protein/.test(lastMsg)) {
    reply = today?.totalProtein
      ? `Your meals today add up to about ${Math.round(today.totalProtein)}g protein, against a ${proteinTarget}g target at ${kg}kg — top it up with Greek yogurt or eggs if you're short.`
      : `Target around ${proteinTarget}g of protein per day at ${kg}kg bodyweight. Reliable sources: chicken, eggs, Greek yogurt, lentils, tofu.`;
  } else if (/calori|lose|weight/.test(lastMsg)) {
    reply = `Your target is ${kcal} kcal/day for ${goal}. A practical split: ~25% breakfast, 35% lunch, 30% dinner, 10% snacks — and consistency 5–6 days a week matters more than one perfect day.`;
  } else if (/tired|sleep|energy|fatigue/.test(lastMsg)) {
    reply = `Aim for 7–9 hours of sleep. Short sleep raises hunger hormones and tanks training recovery.`;
  } else if (/exercise|workout|gym|training/.test(lastMsg)) {
    reply = `Pair your nutrition with 3 strength sessions per week plus ~150 minutes of moderate cardio.`;
  } else if (/eat|meal|hungry|breakfast|lunch|dinner|snack/.test(lastMsg)) {
    reply = today?.lunch
      ? `Today's plan has ${today.breakfast ?? 'a light breakfast'} for breakfast, ${today.lunch} for lunch and ${today.dinner ?? 'a balanced dinner'} for dinner — about ${today.totalCalories ?? kcal} kcal in all.`
      : `Your plan is built around ${kcal} kcal/day — check today's meals on your dashboard for exactly what's next.`;
  } else if (/^(hi|hey|hello|help)\b/.test(lastMsg)) {
    reply = `Hi — I'm your health coach. Ask me about nutrition, meals, hydration, or training.`;
  } else {
    const tips = [
      `For your ${goal} goal at ${kcal} kcal/day, prioritize whole foods — lean protein, complex carbs, and vegetables at every meal.`,
      `At ${kcal} kcal/day, the biggest lever is consistency: hitting your target 5–6 days a week beats a perfect 3 days followed by a blowout weekend.`,
      `Drink 500ml of water 20–30 minutes before lunch and dinner — it makes staying inside ${kcal} kcal much easier.`,
    ];
    reply = tips[variant(tips.length)];
  }

  return NextResponse.json({ reply, offline: true });
}
