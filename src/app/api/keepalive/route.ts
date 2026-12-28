import { NextResponse } from 'next/server';

// ── Keepalive ───────────────────────────────────────────────────
// The free database tier auto-pauses after ~7 days of inactivity,
// which takes login down for everyone ("Load failed" at the auth
// callback — happened 28 Dec 2026). A daily Vercel cron hits this
// route, which makes one tiny read against the database so the
// project always counts as active. No user data is returned.

export const dynamic = 'force-dynamic';

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: 'not configured' }, { status: 500 });
  }
  try {
    const res = await fetch(`${url}/rest/v1/plans?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: 'no-store',
    });
    // Any HTTP response means the project is awake; RLS may return
    // an empty list for the anon key, which is fine.
    return NextResponse.json({ ok: res.status < 500, status: res.status });
  } catch {
    return NextResponse.json({ ok: false, error: 'unreachable' }, { status: 502 });
  }
}
