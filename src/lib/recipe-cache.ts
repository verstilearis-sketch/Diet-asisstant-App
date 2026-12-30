// ── Shared recipe cache (server only) ─────────────────────────
// A dish generated once is instant for every user after that.
// Backed by the public.recipe_cache table (see supabase/schema.sql);
// if the table has not been created yet, every call quietly no-ops
// and the recipe route behaves exactly as before.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Recipe } from '@/lib/recipe-lookup';

function clientFor(token: string): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
}

function isRecipe(v: unknown): v is Recipe {
  const r = v as Recipe;
  return (
    !!r &&
    Array.isArray(r.ingredients) &&
    Array.isArray(r.steps) &&
    r.ingredients.length > 0 &&
    r.steps.length > 0
  );
}

// Warm-instance cache: repeat taps on the same serverless instance
// skip even the database round-trip.
const memory = new Map<string, Recipe>();
const MEMORY_MAX = 200;

export async function readSharedRecipeCache(
  token: string,
  cacheKey: string,
): Promise<Recipe | null> {
  const hit = memory.get(cacheKey);
  if (hit) return hit;
  const sb = clientFor(token);
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from('recipe_cache')
      .select('recipe')
      .eq('cache_key', cacheKey)
      .maybeSingle();
    if (error || !data || !isRecipe(data.recipe)) return null;
    memory.set(cacheKey, data.recipe);
    return data.recipe;
  } catch {
    return null;
  }
}

export async function writeSharedRecipeCache(
  token: string,
  cacheKey: string,
  dishName: string,
  recipe: Recipe,
): Promise<void> {
  if (memory.size >= MEMORY_MAX) memory.clear();
  memory.set(cacheKey, recipe);
  const sb = clientFor(token);
  if (!sb) return;
  try {
    await sb
      .from('recipe_cache')
      .upsert(
        { cache_key: cacheKey, dish_name: dishName.slice(0, 200), recipe },
        { onConflict: 'cache_key', ignoreDuplicates: true },
      );
  } catch {
    // Best-effort: a missing table or RLS denial must never break recipes.
  }
}
