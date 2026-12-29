import { NextResponse } from 'next/server';
import { checkRateLimit, userKey } from '@/lib/api-guard';
import { requireUser } from '@/lib/api-auth';
import { preferredModelNames } from '@/lib/ai-providers';
import { buildProviderDiagnostics, type ProviderDiagnostics } from '@/lib/provider-diagnostics';

// Probes run in parallel with 4s timeouts; this budget is ample.
export const maxDuration = 15;

/**
 * GET /api/provider-diagnostics — "do the backend keys work?"
 *
 * Signed-in users only, rate-limited, cached for a minute per
 * serverless instance. Returns generic capability slots with
 * { configured, reachable } booleans only — no provider or model
 * names, never key values, prefixes or lengths.
 * See src/lib/provider-diagnostics.ts.
 */

const CACHE_MS = 60_000;
let cache: { at: number; providers: ProviderDiagnostics } | null = null;

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;

  if (!checkRateLimit(userKey(auth, 'provider-diagnostics'), 10, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
  }

  const now = Date.now();
  if (!cache || now - cache.at > CACHE_MS) {
    cache = {
      at: now,
      providers: await buildProviderDiagnostics(process.env, preferredModelNames()),
    };
  }

  return NextResponse.json(
    { providers: cache.providers, checkedAt: new Date(cache.at).toISOString() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
