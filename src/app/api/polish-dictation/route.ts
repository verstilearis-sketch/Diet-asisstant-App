import { NextResponse } from 'next/server';
import { checkRateLimit, userKey, validString } from '@/lib/api-guard';
import { requireUser } from '@/lib/api-auth';
import { runAiChain } from '@/lib/ai-providers';
import {
  POLISH_CONTEXTS,
  POLISH_MAX_CHARS,
  POLISH_SYSTEM_PROMPT,
  buildPolishPrompt,
  cleanPolishReply,
  shouldPolish,
  type PolishContext,
} from '@/lib/dictation-polish';

// One short cleanup call; the chain resolves or fails over well
// inside this budget, and the client keeps the raw transcript on
// any failure, so this route never blocks dictation.
export const maxDuration = 30;

/**
 * Clean up a dictated transcript through the same provider chain as
 * the health coach (Gemini → Groq → OpenRouter, Pollinations only as
 * the sequential last resort inside runAiChain). Only the dictated
 * segment is sent — no profile, no chat history.
 *
 * Always answers 200 with usable text once the request is valid:
 * { text, polished } where polished=false means "keep the raw
 * transcript" (too short to bother, or every provider failed).
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;

  // 20 polish calls per minute per signed-in user — dictation is
  // bursty but each call is short and capped below.
  if (!checkRateLimit(userKey(auth, 'polish-dictation'), 20, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { text, context } = (body ?? {}) as { text?: unknown; context?: unknown };
  const transcript = validString(text, POLISH_MAX_CHARS);
  if (transcript === null) {
    return NextResponse.json(
      { error: `text must be a string of 1–${POLISH_MAX_CHARS} characters` },
      { status: 400 },
    );
  }
  const polishContext: PolishContext =
    typeof context === 'string' && (POLISH_CONTEXTS as string[]).includes(context)
      ? (context as PolishContext)
      : 'general';

  // Very short dictation gains nothing from a model call.
  if (!shouldPolish(transcript)) {
    return NextResponse.json({ text: transcript, polished: false });
  }

  const result = await runAiChain(
    POLISH_SYSTEM_PROMPT,
    buildPolishPrompt(transcript, polishContext),
    {
      // Cheapest adequate budget: a cleanup is never longer than
      // the transcript by much, and low temperature keeps it literal.
      maxTokens: Math.min(700, Math.ceil(transcript.length / 3) + 80),
      temperature: 0.1,
      validate: (reply) => cleanPolishReply(reply, transcript) !== null,
    },
  );

  if (!result.ok) {
    console.error('Dictation polish: all AI providers failed —', result.failures.join('; '));
    return NextResponse.json({ text: transcript, polished: false });
  }

  const polished = cleanPolishReply(result.reply, transcript);
  if (!polished || polished === transcript) {
    return NextResponse.json({ text: transcript, polished: false });
  }
  return NextResponse.json({ text: polished, polished: true });
}
