import { NextRequest, NextResponse } from 'next/server';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { createClient } from '@supabase/supabase-js';

// One-time native-app session handoff.
// POST {access_token, refresh_token} -> {code}  (60s, encrypted, single-use)
// PUT  {code} -> {access_token, refresh_token}
// The code travels in the URL fragment to /auth/app, so raw session tokens
// never sit in a URL, history, or logs.
const used = new Set<string>();

function key() {
  const secret = process.env.GOOGLE_CLIENT_SECRET;
  if (!secret) throw new Error('handoff secret not configured');
  return createHash('sha256').update(secret).digest();
}

export async function POST(req: NextRequest) {
  try {
    const { access_token, refresh_token } = await req.json();
    if (!access_token || !refresh_token) {
      return NextResponse.json({ error: 'missing tokens' }, { status: 400 });
    }
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    );
    const { data, error } = await supabase.auth.getUser(access_token);
    if (error || !data.user) {
      return NextResponse.json({ error: 'invalid session' }, { status: 401 });
    }
    const payload = JSON.stringify({
      a: access_token,
      r: refresh_token,
      uid: data.user.id,
      exp: Date.now() + 60_000,
      nonce: randomBytes(8).toString('hex'),
    });
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key(), iv);
    const enc = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
    const code = Buffer.concat([iv, cipher.getAuthTag(), enc]).toString('base64url');
    return NextResponse.json({ code });
  } catch {
    return NextResponse.json({ error: 'handoff failed' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { code } = await req.json();
    if (!code || used.has(code)) {
      return NextResponse.json({ error: 'invalid code' }, { status: 400 });
    }
    const buf = Buffer.from(code, 'base64url');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const decipher = createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAuthTag(tag);
    const payload = JSON.parse(
      Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8')
    );
    if (Date.now() > payload.exp) {
      return NextResponse.json({ error: 'code expired' }, { status: 400 });
    }
    used.add(code);
    return NextResponse.json({
      access_token: payload.a,
      refresh_token: payload.r,
    });
  } catch {
    return NextResponse.json({ error: 'exchange failed' }, { status: 400 });
  }
}
