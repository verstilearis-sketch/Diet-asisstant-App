// ── Provider diagnostics ──────────────────────────────────────────
// Answers "do the backend keys work?" after a deploy without ever
// exposing a secret: per provider only { configured, reachable,
// model } — booleans and public model names. Key values, prefixes
// and lengths never leave the server, and error details (which can
// embed request URLs) are swallowed rather than returned or logged.
//
// Reachability uses each provider's cheapest metadata/auth endpoint
// with the server-side key and a short timeout. A missing key is
// configured:false, not an error. Google OAuth has no cheap way to
// validate the client secret without a real sign-in, so its
// reachable is null ("configured, not probed").

export interface ProviderStatus {
  configured: boolean;
  reachable: boolean | null;
  model: string | null;
}

export type ProviderDiagnostics = Record<
  'gemini' | 'groq' | 'openrouter' | 'usda' | 'supabase' | 'googleOAuth',
  ProviderStatus
>;

type Env = Record<string, string | undefined>;
type FetchFn = typeof fetch;

const TIMEOUT_MS = 4000;

async function probe(
  fetchFn: FetchFn,
  url: string,
  init: RequestInit = {},
): Promise<boolean> {
  try {
    const res = await fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    // Drain so the connection can close cleanly; body is never read
    // into the result.
    await res.arrayBuffer().catch(() => {});
    return res.ok;
  } catch {
    return false;
  }
}

const missing = (model: string | null = null): ProviderStatus => ({
  configured: false,
  reachable: null,
  model,
});

export async function buildProviderDiagnostics(
  env: Env,
  models: Record<'gemini' | 'groq' | 'openrouter', string>,
  fetchFn: FetchFn = fetch,
): Promise<ProviderDiagnostics> {
  const geminiKey = env.GEMINI_API_KEY;
  const groqKey = env.GROQ_API_KEY;
  const openRouterKey = env.OPENROUTER_API_KEY;
  const usdaKey = env.USDA_FDC_API_KEY;
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const googleConfigured = Boolean(env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  const [gemini, groq, openrouter, usda, supabase] = await Promise.all([
    geminiKey
      ? probe(fetchFn, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(models.gemini)}`, {
          headers: { 'x-goog-api-key': geminiKey },
        }).then((reachable) => ({ configured: true, reachable, model: models.gemini }))
      : Promise.resolve(missing(models.gemini)),
    groqKey
      ? probe(fetchFn, 'https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${groqKey}` },
        }).then((reachable) => ({ configured: true, reachable, model: models.groq }))
      : Promise.resolve(missing(models.groq)),
    openRouterKey
      ? // /auth/key validates the key itself; /models is public and
        // would report reachable even with a dead key.
        probe(fetchFn, 'https://openrouter.ai/api/v1/auth/key', {
          headers: { Authorization: `Bearer ${openRouterKey}` },
        }).then((reachable) => ({ configured: true, reachable, model: models.openrouter }))
      : Promise.resolve(missing(models.openrouter)),
    usdaKey
      ? probe(
          fetchFn,
          `https://api.nal.usda.gov/fdc/v1/foods/search?query=apple&pageSize=1&api_key=${encodeURIComponent(usdaKey)}`,
        ).then((reachable) => ({ configured: true, reachable, model: null }))
      : Promise.resolve(missing()),
    supabaseUrl && supabaseKey
      ? probe(fetchFn, `${supabaseUrl.replace(/\/$/, '')}/auth/v1/health`, {
          headers: { apikey: supabaseKey },
        }).then((reachable) => ({ configured: true, reachable, model: null }))
      : Promise.resolve(missing()),
  ]);

  return {
    gemini,
    groq,
    openrouter,
    usda,
    supabase,
    googleOAuth: { configured: googleConfigured, reachable: null, model: null },
  };
}
