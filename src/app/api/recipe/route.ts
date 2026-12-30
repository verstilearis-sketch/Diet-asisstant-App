import { NextResponse } from 'next/server';
import { checkRateLimit, userKey } from '@/lib/api-guard';
import { requireUser } from '@/lib/api-auth';
import { runAiChain, extractJsonObject } from '@/lib/ai-providers';
import { findDatasetRecipe, recipeCacheKey } from '@/lib/recipe-lookup';
import { readSharedRecipeCache, writeSharedRecipeCache } from '@/lib/recipe-cache';
import { templateRecipe } from '@/lib/recipe-template';

// ── Recipe generation ─────────────────────────────────────────
// POST /api/recipe  { name, description, calories, protein, prepTime, servings?, restrictions?, region? }
// Returns { ingredients: string[], steps: string[], servings: number, prepTime: string }
// Instant first: dataset recipes (200 Kashmiri dishes) and the shared
// cache answer immediately; AI only generates a dish nobody has asked
// for before, then it joins the cache. If AI fails it returns 503 —
// the UI shows a retry instead of a made-up recipe.

// Give the AI chain room to finish: recipes are long generations.
export const maxDuration = 60;

function parseRecipeJson(raw: string): {
  ingredients: string[]; steps: string[]; servings: number; prepTime: string;
} | null {
  const obj = extractJsonObject(raw);
  if (!obj || !Array.isArray(obj.ingredients) || !Array.isArray(obj.steps)) return null;
  // Some models repeat a sentence twice within a step ("Heat oil. Heat oil.").
  // Collapse consecutive duplicate sentences.
  const dedup = (text: string): string => {
    const sentences = text.match(/[^.!?]+[.!?]+["']?/g) || [text];
    const out: string[] = [];
    for (const s of sentences) {
      const t = s.trim();
      if (t && t.toLowerCase() !== (out[out.length - 1] || '').trim().toLowerCase()) out.push(s.trim());
    }
    return out.join(' ').trim() || text.trim();
  };
  return {
    ingredients: (obj.ingredients as unknown[]).map((x) => dedup(String(x))).filter(Boolean).slice(0, 20),
    steps: (obj.steps as unknown[]).map((x) => dedup(String(x))).filter(Boolean).slice(0, 15),
    servings: Number(obj.servings) > 0 ? Math.round(Number(obj.servings)) : 2,
    prepTime: String(obj.prepTime || '').slice(0, 30),
  };
}

export async function POST(req: Request) {
  const auth = await requireUser(req);
  if (auth instanceof NextResponse) return auth;

  if (!checkRateLimit(userKey(auth, 'recipe'), 60, 60_000)) {
    return NextResponse.json({ error: 'Too many requests. Please slow down.' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const { name, description, calories, protein, prepTime, servings, restrictions, region, slot, availableIngredients } =
    (body ?? {}) as {
      name?: string; description?: string; calories?: number; protein?: number;
      prepTime?: string; servings?: number; restrictions?: string[]; region?: string;
      slot?: string; availableIngredients?: string[];
    };
  const available = Array.isArray(availableIngredients)
    ? availableIngredients.map((x) => String(x).slice(0, 60)).filter(Boolean).slice(0, 30)
    : [];

  if (!name || typeof name !== 'string') {
    return NextResponse.json({ error: 'name is required' }, { status: 400 });
  }
  if (name.trim().length > 200) {
    return NextResponse.json({ error: 'name must be under 200 characters' }, { status: 400 });
  }
  if (description && (typeof description !== 'string' || description.length > 500)) {
    return NextResponse.json({ error: 'description must be under 500 characters' }, { status: 400 });
  }

  const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  const cacheable = available.length === 0;
  const cacheKey = recipeCacheKey({ name, servings, restrictions, region, calories, protein });

  const dataset = findDatasetRecipe(name, servings, restrictions ?? []);
  if (dataset) return NextResponse.json({ recipe: dataset, source: 'dataset' });

  if (cacheable) {
    const cached = await readSharedRecipeCache(token, cacheKey);
    if (cached) return NextResponse.json({ recipe: cached, source: 'cache' });
  }

  const templated = cacheable ? templateRecipe(name, servings, restrictions ?? []) : null;
  if (templated) return NextResponse.json({ recipe: templated, source: 'template' });

  const systemPrompt = `You are a professional recipe developer. You write practical, home-kitchen recipes with exact quantities.
Always respond with STRICT JSON only — no markdown, no code fences, no commentary. Shape:
{"ingredients": ["1 cup ...", ...], "steps": ["...", ...], "servings": 2, "prepTime": "25 min"}
Rules: 6–10 ingredients with real quantities; 4–6 short steps a home cook can follow; keep it achievable with common equipment. Be concise — speed matters.`;

  const userPrompt = `Write the recipe for "${name}"${description ? ` (${description})` : ''}.
Target per serving: ~${Math.round(Number(calories) || 400)} kcal, ~${Math.round(Number(protein) || 15)}g protein.
${prepTime ? `Aim for about ${prepTime} total. ` : ''}Servings: ${Number(servings) > 0 ? servings : 2}.
${restrictions?.length ? `Must respect: ${restrictions.join(', ')} (no exceptions).` : ''}
${region ? `Home-kitchen style for ${region}; use locally available ingredients where possible.` : ''}
${available.length ? `This is a ${slot || 'meal'} designed from what is available around the user: ${available.join(', ')}. Build the recipe mainly from these. Anything NOT in that list (beyond salt, water, basic spices and a little oil) must be marked in the ingredient line as "(optional — substitute or skip)". Never silently assume an ingredient they did not list.` : ''}`;

  const result = await runAiChain(systemPrompt, userPrompt, {
    // 1200 tokens: a full recipe (12 ingredients + 8 steps) fits in ~700–900;
    // 1200 leaves room without needing the slow keyless path to grind
    // through 2000 tokens (which timed out and returned 503 instead).
    // If a provider still truncates, runAiChain retries it with double.
    maxTokens: 800,
    validate: (reply) => parseRecipeJson(reply) !== null,
  });
  if (result.ok) {
    // validate() already confirmed this parses.
    const recipe = parseRecipeJson(result.reply)!;
    if (cacheable) await writeSharedRecipeCache(token, cacheKey, name, recipe);
    return NextResponse.json({ recipe, source: 'ai' });
  }
  console.error('Recipe API: all providers failed —', result.failures.join('; '));

  return NextResponse.json(
    { error: 'Recipe service is unavailable right now. Please try again in a moment.' },
    { status: 503 },
  );
}
