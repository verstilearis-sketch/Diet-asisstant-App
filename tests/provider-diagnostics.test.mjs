import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProviderDiagnostics } from '../src/lib/provider-diagnostics.ts';

const MODELS = { gemini: 'gemini-test', groq: 'groq-test', openrouter: 'or-test' };
const SECRET = 'sk-super-secret-value-1234567890';

function fakeFetch(calls) {
  return async (url, init) => {
    calls.push({ url: String(url), init });
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(0) };
  };
}

test('configured providers probe reachable, output carries no secrets', async () => {
  const calls = [];
  const env = {
    GEMINI_API_KEY: SECRET,
    GROQ_API_KEY: SECRET,
    OPENROUTER_API_KEY: SECRET,
    USDA_FDC_API_KEY: SECRET,
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: SECRET,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: 'client-id',
    GOOGLE_CLIENT_SECRET: SECRET,
  };
  const out = await buildProviderDiagnostics(env, MODELS, fakeFetch(calls));
  assert.deepEqual(out.aiProvider1, { configured: true, reachable: true });
  assert.deepEqual(out.aiProvider2, { configured: true, reachable: true });
  assert.deepEqual(out.aiProvider3, { configured: true, reachable: true });
  assert.deepEqual(out.nutritionData, { configured: true, reachable: true });
  assert.deepEqual(out.database, { configured: true, reachable: true });
  // OAuth secret cannot be probed without a real sign-in.
  assert.deepEqual(out.auth, { configured: true, reachable: null });
  // No provider or model names anywhere in the response shape.
  const serialized = JSON.stringify(out).toLowerCase();
  for (const name of ['gemini', 'groq', 'openrouter', 'usda', 'supabase', 'google', 'model']) {
    assert.ok(!serialized.includes(name), `response leaks ${name}`);
  }
  assert.equal(calls.length, 5);
  assert.ok(!JSON.stringify(out).includes(SECRET));
  assert.ok(!JSON.stringify(out).includes('client-id'));
});

test('missing keys report configured false without probing', async () => {
  const calls = [];
  const out = await buildProviderDiagnostics({}, MODELS, fakeFetch(calls));
  assert.equal(calls.length, 0);
  for (const p of Object.values(out)) {
    assert.equal(p.configured, false);
    assert.equal(p.reachable, null);
  }
});

test('a failing probe reports reachable false, never throws', async () => {
  const env = { GROQ_API_KEY: SECRET };
  const out = await buildProviderDiagnostics(env, MODELS, async () => {
    throw new Error(`boom ${SECRET}`);
  });
  assert.deepEqual(out.aiProvider2, { configured: true, reachable: false });
  assert.ok(!JSON.stringify(out).includes(SECRET));
});
