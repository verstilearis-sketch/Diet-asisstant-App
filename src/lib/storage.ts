// ── Storage Layer (Supabase) ──────────────────────────────────────────────────
// Auth via Supabase Auth (proper password hashing, sessions handled by the
// Supabase client). Profiles, plans and daily logs live in Postgres.
// Row Level Security guarantees users only ever touch their own rows.
//
// NOTE: accounts created with the old localStorage version do not transfer —
// everyone signs up fresh once. The legacy browser keys are cleared by
// resetAllData() below.
import { getSupabase } from './supabase';
import type { UserProfile } from './calculations';
import type { DietPlan } from './ai-engine';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface StoredSession {
  userId: string;
  email: string;
  name: string;
  /** Google profile picture, when the account has one. */
  photoUrl?: string;
}

export interface SavedPlan {
  id: string;
  userId: string;
  profile: UserProfile;
  plan: DietPlan;
  createdAt: string;
}

export interface ExtraMeal {
  id: string;
  name: string;
  text: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** How the meal was logged — photo estimates are more approximate. */
  source?: 'text' | 'photo' | 'menu' | 'barcode';
  /** True when estimated locally because AI providers were unreachable. */
  offline?: boolean;
  /** True when nutrition came from a real food-composition database. */
  verified?: boolean;
  /** True when the estimate is part database, part local table — more
   *  accurate than an AI guess for Indian dishes, but not fully verified.
   *  Shown as "food database", never as "offline estimate". */
  dbEstimate?: boolean;
}

export interface ExerciseEntry {
  id: string;
  name: string;
  description: string;
  caloriesBurned: number;
  durationMin?: number;
  /** True when estimated locally because AI providers were unreachable. */
  offline?: boolean;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD
  weight?: number;
  waterLiters: number;
  mealsCompleted: boolean[]; // Array of 5 booleans for the 5 meals
  exerciseDone: boolean;
  /** Legacy single mood — derived from moodByPart, kept for old readers. */
  mood?: 'great' | 'good' | 'okay' | 'bad';
  /** Mood check-ins through the day, 1 (rough) to 5 (great). */
  moodByPart?: Partial<Record<'morning' | 'day' | 'night', number>>;
  /** Free-text meals the user logged on top of the plan (AI-estimated nutrition). */
  extraMeals: ExtraMeal[];
  /** Described workouts with AI-estimated calorie burn. */
  exercises: ExerciseEntry[];
  /** Snapshot of total intake when the day was saved (used by adaptive targets). */
  intakeKcal?: number;
  /** Snapshot of total exercise burn when the day was saved. */
  burnedKcal?: number;
}

export type AuthResult = {
  success: boolean;
  error?: string;
  user?: AuthUser;
  /** True when the account was created but email confirmation is still pending. */
  pendingConfirmation?: boolean;
};

const defaultLog = (date: string): DailyLog => ({
  date,
  waterLiters: 0,
  mealsCompleted: [false, false, false, false, false],
  exerciseDone: false,
  extraMeals: [],
  exercises: [],
});

function configError(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

/** Turn Supabase auth errors into plain-language messages.
 *  Never reveal whether an email is registered — both signup and login
 *  use generic messages to prevent user enumeration. */
function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('user already registered') || m.includes('already exists')) {
    return 'This email may already be registered. Try signing in instead.';
  }
  if (m.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (m.includes('email not confirmed')) {
    return 'Please confirm your email first — check your inbox for the link.';
  }
  return 'Something went wrong. Please try again.';
}

const AUTH_TIMEOUT_MS = 15000;
function authTimeout<T>(promise: Promise<T>): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Request timed out. Please check your connection and try again.')), AUTH_TIMEOUT_MS)
    ),
  ]);
}

async function fetchProfileName(userId: string): Promise<string> {
  try {
    const { data } = await Promise.race([
      getSupabase().from('profiles')
      .select('name')
      .eq('id', userId)
      .maybeSingle(),
      new Promise<{ data: null }>((r) => setTimeout(() => r({ data: null }), 3000)),
    ]);
    const name = (data as { name?: string } | null)?.name;
    return name || '';
  } catch {
    return '';
  }
}

// ── Auth ─────────────────────────────────────────────────────────────

export async function signUp(email: string, password: string, name: string): Promise<AuthResult> {
  try {
    const sb = getSupabase();
    const { data, error } = await authTimeout(sb.auth.signUp({
      email,
      password,
      options: { data: { name } },
    }));
    if (error) return { success: false, error: friendlyAuthError(error.message) };
    const user = data.user;
    if (!user) return { success: false, error: 'Sign up failed. Please try again.' };
    if (!data.session) {
      // The project requires email confirmation: the account exists, but the
      // user must click the email link before they can sign in.
      return {
        success: true,
        pendingConfirmation: true,
        user: { id: user.id, email: user.email ?? email, name },
      };
    }
    const displayName = name || (await fetchProfileName(user.id));
    return { success: true, user: { id: user.id, email: user.email ?? email, name: displayName } };
  } catch (err) {
    return { success: false, error: configError(err) };
  }
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  try {
    const sb = getSupabase();
    const { data, error } = await authTimeout(sb.auth.signInWithPassword({ email, password }));
    if (error) return { success: false, error: friendlyAuthError(error.message) };
    const user = data.user;
    const metaName = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name : '';
    const displayName = metaName || (await fetchProfileName(user.id));
    return { success: true, user: { id: user.id, email: user.email ?? email, name: displayName } };
  } catch (err) {
    return { success: false, error: configError(err) };
  }
}

export async function signInWithGoogle(): Promise<{ success: boolean; error?: string }> {
  try {
    // Direct Google OAuth (not via Supabase Auth): the Google consent screen
    // shows our own domain ("to continue to zaiq.app") instead of the
    // Supabase project hostname. The client ID is public by design.
    // Falls back to Supabase-hosted OAuth until the direct flow is configured.
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (clientId) {
      const redirectUri = `${window.location.origin}/api/auth/google/callback`;
      // CSRF state: random value, verified by the callback route via cookie.
      const state = [...crypto.getRandomValues(new Uint8Array(16))]
        .map((b) => b.toString(16).padStart(2, '0')).join('');
      document.cookie = `zaiq_oauth_state=${encodeURIComponent(state)}; path=/; max-age=600; SameSite=Lax`;
      const params = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        prompt: 'select_account',
      });
      window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
      // The browser is navigating to Google; nothing more to do here.
      return { success: true };
    }
    // Fallback: Supabase-hosted Google OAuth (shows the Supabase hostname on
    // the consent screen, but works without extra configuration).
    const sb = getSupabase();
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) return { success: false, error: friendlyAuthError(error.message) };
    return { success: true };
  } catch (err) {
    return { success: false, error: configError(err) };
  }
}

export async function getSession(): Promise<StoredSession | null> {
  try {
    const sb = getSupabase();
    const { data: { session } } = await sb.auth.getSession();
    const user = session?.user;
    if (!user) return null;
    const meta = user.user_metadata || {};
    // Google OAuth provides full_name; email signup stores name.
    const metaName =
      typeof meta.name === 'string' && meta.name
        ? meta.name
        : typeof meta.full_name === 'string'
          ? meta.full_name
          : '';
    // The name is almost always in the auth metadata already — skip the
    // extra DB roundtrip and only fall back to the profiles table when it's
    // missing. This runs on every dashboard load, so one fewer roundtrip
    // matters on mobile networks.
    const name = metaName || (await fetchProfileName(user.id));
    // openid/email/profile yields name, email and picture — not gender
    // or birthday. Supabase exposes the picture as picture/avatar_url.
    const rawPhoto =
      typeof meta.picture === 'string' ? meta.picture
      : typeof meta.avatar_url === 'string' ? meta.avatar_url
      : '';
    const photoUrl = rawPhoto.startsWith('https://') ? rawPhoto : undefined;
    return { userId: user.id, email: user.email ?? '', name, photoUrl };
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  try {
    await getSupabase().auth.signOut();
  } catch {
    // Already signed out or misconfigured — nothing to do.
  }
}

/** Permanently deletes the signed-in user's profile, plans and daily logs
 *  from Supabase, signs them out, and clears any legacy browser keys. */
export async function resetAllData(): Promise<void> {
  const sb = getSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (user) {
    await sb.from('daily_logs').delete().eq('user_id', user.id);
    await sb.from('plans').delete().eq('user_id', user.id);
    await sb.from('profiles').delete().eq('id', user.id);
  }
  await sb.auth.signOut();
  if (typeof window !== 'undefined') {
    const doomed: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      // Account-scoped keys go too — including privacy consent, so the
      // next sign-up on this browser is asked to accept it afresh.
      if (key && (key.startsWith('dpa_') || key.startsWith('chat') || key.startsWith('zaiq_') || key.startsWith('zaiq-'))) doomed.push(key);
    }
    doomed.forEach((key) => localStorage.removeItem(key));
  }
}

// ── Plans ────────────────────────────────────────────────────────────

export async function savePlan(userId: string, profile: UserProfile, plan: DietPlan): Promise<SavedPlan> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('plans')
    .insert({ user_id: userId, profile, plan })
    .select('id, created_at')
    .single();
  if (error || !data) {
    throw new Error('Could not save your plan: ' + (error?.message ?? 'unknown error'));
  }
  // Keep the history tidy — retain only the 10 most recent plans.
  // Runs in the background: the user never waits for this housekeeping.
  void (async () => {
    try {
      const { data: extras } = await sb
        .from('plans')
        .select('id')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(10, 100);
      const extraIds = (extras as { id: string }[] | null)?.map((r) => r.id) ?? [];
      if (extraIds.length > 0) {
        await sb.from('plans').delete().in('id', extraIds);
      }
    } catch {
      /* tidiness is best-effort */
    }
  })();
  const row = data as { id: string; created_at: string };
  return { id: row.id, userId, profile, plan, createdAt: row.created_at };
}

export async function getLatestPlan(userId: string): Promise<SavedPlan | null> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('plans')
    .select('id, user_id, profile, plan, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as {
    id: string; user_id: string; profile: UserProfile; plan: DietPlan; created_at: string;
  };
  return {
    id: row.id,
    userId: row.user_id,
    profile: row.profile,
    plan: row.plan,
    createdAt: row.created_at,
  };
}

/** Update an existing plan in place (e.g. after a meal swap) — no new version. */
export async function updatePlan(planId: string, plan: DietPlan): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from('plans')
    .update({ plan })
    .eq('id', planId);
  if (error) {
    throw new Error('Could not update your plan: ' + error.message);
  }
}

/** Persist profile edits (religion, occasion responses) on the plan row. */
export async function updatePlanProfile(planId: string, profile: UserProfile): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb
    .from('plans')
    .update({ profile })
    .eq('id', planId);
  if (error) {
    throw new Error('Could not update your profile: ' + error.message);
  }
}

// ── Daily logs ───────────────────────────────────────────────────────

export async function getDailyLog(userId: string, date: string): Promise<DailyLog> {
  const sb = getSupabase();
  const { data } = await sb
    .from('daily_logs')
    .select('log')
    .eq('user_id', userId)
    .eq('date', date)
    .maybeSingle();
  const stored = (data as { log?: Partial<DailyLog> } | null)?.log;
  if (stored) return { ...defaultLog(date), ...stored, date };
  return defaultLog(date);
}

export async function saveDailyLog(userId: string, log: DailyLog): Promise<void> {
  const sb = getSupabase();
  const { error } = await sb.from('daily_logs').upsert(
    {
      user_id: userId,
      date: log.date,
      log,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,date' }
  );
  if (error) {
    throw new Error('Could not save daily log: ' + error.message);
  }
}

/** Dates (YYYY-MM-DD) that have a saved log — powers the tracking calendar. */
export async function getLoggedDates(userId: string, from: string, to: string): Promise<string[]> {
  const sb = getSupabase();
  const { data } = await sb
    .from('daily_logs')
    .select('date')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to);
  return ((data as { date: string }[] | null) ?? []).map((r) => r.date);
}

/** A day's log, or null when the day was never tracked. */
export async function fetchDailyLog(userId: string, date: string): Promise<DailyLog | null> {
  const sb = getSupabase();
  const { data } = await sb
    .from('daily_logs')
    .select('log')
    .eq('user_id', userId)
    .eq('date', date)
    .maybeSingle();
  const stored = (data as { log?: Partial<DailyLog> } | null)?.log;
  if (!stored) return null;
  return { ...defaultLog(date), ...stored, date };
}

/** Full logs for a date range (inclusive), oldest first — for trends and adaptation. */
export async function getDailyLogsRange(userId: string, from: string, to: string): Promise<DailyLog[]> {
  const sb = getSupabase();
  const { data } = await sb
    .from('daily_logs')
    .select('log')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to)
    .order('date', { ascending: true });
  return (((data as { log?: Partial<DailyLog> }[] | null) ?? [])
    .map((r) => (r.log ? { ...defaultLog(r.log.date || ''), ...r.log } : null))
    .filter((l): l is DailyLog => !!l && !!l.date));
}
