import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api-auth';
import { checkRateLimit, userKey, validString } from '@/lib/api-guard';
import { tryGeminiVision, tryOpenRouterVision, extractJsonObject } from '@/lib/ai-providers';

// ── AI body-type estimate from the onboarding photo ───────────────
// POST /api/estimate-body-type  { imageBase64, mimeType? }
// Returns { bodyType: 'lean'|'athletic'|'average'|'soft'|'plus' }.
// This is a rough visual estimate used only to pre-select the body-type
// figure — the user always confirms or changes it. Never a measurement.

export const maxDuration = 45;

const MAX_BASE64_LEN = 4_000_000; // ~3MB; client compresses to ≤512px first

const VALID_TYPES = ['lean', 'athletic', 'average', 'soft', 'plus'] as const;
type BodyType = (typeof VALID_TYPES)[number];

const PROMPT = `Examine this person's full-figure photo carefully for a diet app, like a nutrition coach assessing body composition visually. This is a rough visual estimate, not a medical measurement or diagnosis. Be respectful and neutral; describe build, never attractiveness. If you cannot see a person clearly, use "average"/"even"/"moderate" defaults.

Assess:
1. bodyType: "lean" (slim, little visible fat), "athletic" (toned, defined muscle), "average" (balanced), "soft" (rounder midsection, less definition), "plus" (fuller throughout)
2. fatDistribution — where body fat is mainly carried: "central" (mostly midsection/abdomen), "even" (spread evenly), "lower-body" (hips/thighs), "upper-body" (chest/arms/back), "minimal" (very little visible fat)
3. muscleLevel: "low", "moderate", or "high" visible muscle mass/definition
4. frame: "narrow", "medium", or "broad" skeletal frame (shoulders/hips width)
5. waistDefinition: "defined", "moderate", or "soft"
6. summary: 1-2 respectful sentences describing the build and where fat is carried, e.g. "Balanced build with fat carried mainly around the midsection and moderate muscle definition in the arms."
7. focusAreas: up to 3 short diet-relevant focus areas, e.g. ["reduce central fat gradually", "preserve muscle with higher protein", "add fiber at breakfast"]

Respond with ONLY this JSON, nothing else:
{"bodyType":"...","analysis":{"fatDistribution":"...","muscleLevel":"...","frame":"...","waistDefinition":"...","summary":"...","focusAreas":["..."]}}`;

function parseEstimate(raw: string): { bodyType: BodyType; analysis: unknown } | null {
  const obj = extractJsonObject(raw);
  if (!obj) return null;
  const t = String(obj.bodyType || '').toLowerCase().trim();
  if (!(VALID_TYPES as readonly string[]).includes(t)) return null;
  return { bodyType: t as BodyType, analysis: obj.analysis ?? null };
}

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;

  if (!checkRateLimit(userKey(auth, 'estimate-body-type'), 10, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { imageBase64, mimeType } = (body ?? {}) as { imageBase64?: string; mimeType?: string };
  if (!imageBase64 || validString(imageBase64, MAX_BASE64_LEN) === null) {
    return NextResponse.json({ error: 'No photo provided' }, { status: 400 });
  }
  const mime = mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
  // Tolerate data URLs — keep only the base64 payload.
  const base64 = imageBase64.includes(',') ? imageBase64.split(',').pop()! : imageBase64;

  const failures: string[] = [];

  // Gemini first, then OpenRouter — tight budgets, fail over fast.
  try {
    const r = await tryGeminiVision(base64, mime, PROMPT, { maxTokens: 400, temperature: 0.1 });
    if (!r.ok) {
      failures.push(`gemini (${r.reason})`);
    } else {
      const est = parseEstimate(r.reply);
      if (est) return NextResponse.json(est);
      failures.push('gemini (unparseable reply)');
    }
  } catch (err) {
    failures.push(`gemini (${String(err).slice(0, 100)})`);
  }

  try {
    const r = await tryOpenRouterVision(base64, mime, PROMPT, { maxTokens: 400, temperature: 0.1 });
    if (!r.ok) {
      failures.push(`openrouter (${r.reason})`);
    } else {
      const est = parseEstimate(r.reply);
      if (est) return NextResponse.json(est);
      failures.push('openrouter (unparseable reply)');
    }
  } catch (err) {
    failures.push(`openrouter (${String(err).slice(0, 100)})`);
  }

  console.error('Estimate-body-type: all vision providers failed —', failures.join('; '));
  return NextResponse.json({ error: 'Could not analyze the photo' }, { status: 502 });
}
