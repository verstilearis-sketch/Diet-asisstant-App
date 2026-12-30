import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/api-auth';
import { checkRateLimit, userKey, validString } from '@/lib/api-guard';
import { tryGeminiVision, tryOpenRouterVision, extractJsonObject } from '@/lib/ai-providers';
import { parseExtractedMarkers, hasMarkers } from '@/lib/medical';

// ── Lab report value extraction ──────────────────────────────────
// POST /api/parse-lab-report { fileBase64, mimeType }
// Returns { markers } — candidate values the user confirms/edits
// before anything is saved. The report itself is never stored.
// Sequential providers, one at a time; the keyless fallback is
// deliberately NOT used for a medical document.

export const maxDuration = 60;

const MAX_BASE64_LEN = 8_000_000; // ~6MB; client downscales photos first

const PROMPT = `Read this lab report and extract ONLY these values if clearly present. Do not guess, do not convert units unless the report states a different unit (then convert to the unit named here), do not diagnose or comment.

Keys (use exactly these names):
totalCholesterol (mg/dL), ldl (mg/dL), hdl (mg/dL), triglycerides (mg/dL),
fastingGlucose (mg/dL), hba1c (%), systolicBp (mmHg), diastolicBp (mmHg),
uricAcid (mg/dL), vitaminD (ng/mL), vitaminB12 (pg/mL), tsh (mIU/L),
testDate (YYYY-MM-DD, only if a report/collection date is printed)

Blood pressure may appear as "120/80" — split into systolicBp and diastolicBp.
Omit any key not clearly readable. Numbers only, no units in values.

Respond with ONLY this JSON, nothing else:
{"markers":{"ldl":130,"hba1c":5.9}}`;

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;

  if (!checkRateLimit(userKey(auth, 'parse-lab-report'), 10, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { fileBase64, mimeType } = (body ?? {}) as { fileBase64?: string; mimeType?: string };
  if (!fileBase64 || validString(fileBase64, MAX_BASE64_LEN) === null) {
    return NextResponse.json({ error: 'No report provided' }, { status: 400 });
  }
  const mime =
    mimeType === 'application/pdf' ? 'application/pdf'
    : mimeType === 'image/png' ? 'image/png'
    : 'image/jpeg';
  const base64 = fileBase64.includes(',') ? fileBase64.split(',').pop()! : fileBase64;

  const failures: string[] = [];

  // Sequential: first provider, then the next only if it failed.
  try {
    const r = await tryGeminiVision(base64, mime, PROMPT, { maxTokens: 500, temperature: 0 });
    if (!r.ok) {
      failures.push(`first (${r.reason})`);
    } else {
      const markers = parseExtractedMarkers(extractJsonObject(r.reply));
      if (hasMarkers(markers)) return NextResponse.json({ markers });
      failures.push('first (no readable values)');
    }
  } catch (err) {
    failures.push(`first (${String(err).slice(0, 100)})`);
  }

  // Second provider handles images only — PDFs stop after the first.
  if (mime !== 'application/pdf') {
    try {
      const r = await tryOpenRouterVision(base64, mime, PROMPT, { maxTokens: 500, temperature: 0 });
      if (!r.ok) {
        failures.push(`second (${r.reason})`);
      } else {
        const markers = parseExtractedMarkers(extractJsonObject(r.reply));
        if (hasMarkers(markers)) return NextResponse.json({ markers });
        failures.push('second (no readable values)');
      }
    } catch (err) {
      failures.push(`second (${String(err).slice(0, 100)})`);
    }
  }

  console.error('Parse-lab-report: extraction failed —', failures.join('; '));
  return NextResponse.json(
    { error: 'Could not read values from that report. Try a clearer photo, or type the values yourself.' },
    { status: 502 },
  );
}
