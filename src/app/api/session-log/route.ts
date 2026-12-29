import { NextResponse } from 'next/server';
import { checkRateLimit, userKey } from '@/lib/api-guard';
import { requireUser } from '@/lib/api-auth';
import { shapeSessionRecord } from '@/lib/account-data';

/**
 * POST /api/session-log — shape a login/logout security record from
 * request headers (coarse IP place, masked IP, honest UA parsing).
 * The client stores it with the user's profile (capped, deleted
 * with Delete Data, included in export). Security/usage only —
 * never earnings or wealth estimation, no inferred attributes.
 */
export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;
  if (!checkRateLimit(userKey(auth, 'session-log'), 20, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
  }
  let event: 'login' | 'logout' = 'login';
  let coarsePlace: string | undefined;
  try {
    const body = (await req.json()) as { event?: unknown; coarsePlace?: unknown };
    if (body.event === 'logout') event = 'logout';
    if (typeof body.coarsePlace === 'string' && body.coarsePlace.length <= 80) {
      coarsePlace = body.coarsePlace;
    }
  } catch {
    /* defaults stand */
  }
  const h = req.headers;
  const record = shapeSessionRecord({
    event,
    ip: h.get('x-forwarded-for') ?? h.get('x-real-ip'),
    city: h.get('x-vercel-ip-city'),
    region: h.get('x-vercel-ip-country-region'),
    country: h.get('x-vercel-ip-country'),
    userAgent: h.get('user-agent'),
    coarsePlace,
  });
  return NextResponse.json({ record }, { headers: { 'Cache-Control': 'no-store' } });
}
