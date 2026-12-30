// ── Instant recipe lookup ─────────────────────────────────────
// Dataset-first recipes: the 200 Kashmiri dishes ship with full
// ingredients + method (MIT dataset), so those taps never wait on
// AI. Everything else falls through to the shared cache, then AI.

import { createRequire } from 'node:module';

const kashmiri = createRequire(import.meta.url)('../data/kashmiri-recipes.json');

export interface Recipe {
  ingredients: string[];
  steps: string[];
  servings: number;
  prepTime: string;
}

interface DatasetRecipe {
  n: string;
  v: boolean;
  i: string[];
  s: string[];
}

const DATASET = kashmiri as DatasetRecipe[];
const DATASET_SERVINGS = 4;

export function normalizeDishName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

// Local spellings the meal engine / users actually type.
const ALIASES: Record<string, string> = {
  'dama oluv': 'dum aloo',
  'dam aloo': 'dum aloo',
  'roganjosh': 'rogan josh',
  'gushtaba': 'gushtaba',
  'yakhni pulao': 'yakhni',
  'nadru yakhni': 'nadru yakhni',
  'haak': 'haak saag',
  'monje haak': 'monje haakh',
};

const BY_NAME = new Map<string, DatasetRecipe>();
for (const r of DATASET) BY_NAME.set(normalizeDishName(r.n), r);

/** Scale a leading quantity ("800 g lamb", "1/2 tsp salt", "2 cups water"). */
export function scaleIngredient(line: string, ratio: number): string {
  if (ratio === 1) return line;
  const m = line.match(/^(\d+(?:\.\d+)?(?:\/\d+)?)\s+(.*)$/);
  if (!m) return line;
  let qty: number;
  if (m[1].includes('/')) {
    const [a, b] = m[1].split('/').map(Number);
    qty = b ? a / b : a;
  } else {
    qty = Number(m[1]);
  }
  const scaled = qty * ratio;
  const rounded = scaled >= 10 ? Math.round(scaled) : Math.round(scaled * 4) / 4;
  const text = Number.isInteger(rounded) ? String(rounded) : String(rounded);
  return `${text} ${m[2]}`;
}

const NON_VEGAN = /\b(milk|curd|yogurt|yoghurt|ghee|paneer|cheese|butter|cream|honey|egg|khoya|mawa|whey)\b/;
const GLUTEN = /\b(flour|wheat|maida|semolina|sooji|rava|bread|roti|chapati|naan|noodle|pasta|atta|barley|rye)\b/;

/** Does this dataset recipe respect every restriction? Ingredient-checked. */
function respectsRestrictions(hit: DatasetRecipe, restrictions: string[]): boolean {
  const ingredients = hit.i.join(' ').toLowerCase();
  for (const raw of restrictions) {
    const r = raw.toLowerCase().trim();
    if (!r) continue;
    // Goal-style preferences: the dish is already in their plan, so its
    // own recipe is always the right answer.
    if (r.includes('high-protein') || r.includes('high protein') || r.includes('low-carb') || r.includes('low carb') || r.includes('keto')) continue;
    if (r.includes('vegan')) {
      if (!hit.v || NON_VEGAN.test(ingredients)) return false;
    } else if (r.includes('vegetarian')) {
      if (!hit.v) return false;
    } else if (r.includes('gluten')) {
      if (GLUTEN.test(ingredients)) return false;
    } else if (r.includes('jain')) {
      if (/\b(onion|garlic|potato|carrot|ginger|radish|beetroot)\b/.test(ingredients)) return false;
    } else if (r.includes('halal') || r.includes('kosher')) {
      if (!hit.v) return false;
    } else if (r.includes('pescatarian')) {
      if (!hit.v && !/\bfish\b/.test(ingredients)) return false;
    } else {
      // Allergies / free text: block if the word shows up in ingredients.
      const word = r.replace(/[^a-z ]/g, '').split(' ').filter((w) => w.length > 2)[0];
      if (word && ingredients.includes(word)) return false;
      if (r.includes('dairy') && NON_VEGAN.test(ingredients)) return false;
      if (r.includes('nut') && /\b(almond|cashew|walnut|peanut|pistachio|hazelnut)\b/.test(ingredients)) return false;
    }
  }
  return true;
}

/** Fuzzy dish match: plan names carry suffixes like "& Rice" / "(Light)". */
function matchDataset(name: string): DatasetRecipe | null {
  const clean = normalizeDishName(name.replace(/\([^)]*\)/g, ' '));
  const key = ALIASES[clean] ?? clean;
  const exact = BY_NAME.get(key);
  if (exact) return exact;
  const stripped = key
    .replace(/\b(and|with)\b.*$/, '')
    .replace(/\b(light|baked|grilled|steamed|healthy|style|special|combo|platter|meal|bowl|plate)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hit = BY_NAME.get(ALIASES[stripped] ?? stripped);
  if (hit) return hit;
  // Longest dataset dish named inside the plan name ("Rogan Josh & Rice").
  let best: DatasetRecipe | null = null;
  for (const [dishKey, recipe] of BY_NAME) {
    if (dishKey.length >= 6 && ` ${clean} `.includes(` ${dishKey} `)) {
      if (!best || dishKey.length > normalizeDishName(best.n).length) best = recipe;
    }
  }
  return best;
}

/**
 * Instant dataset recipe, or null. Restrictions are checked against
 * the actual ingredients, so most users keep the instant path.
 */
export function findDatasetRecipe(
  name: string,
  servings = 2,
  restrictions: string[] = [],
): Recipe | null {
  const hit = matchDataset(name);
  if (!hit || !respectsRestrictions(hit, restrictions)) return null;
  const target = Number(servings) > 0 ? Math.round(Number(servings)) : 2;
  const ratio = target / DATASET_SERVINGS;
  return {
    ingredients: hit.i.map((line) => scaleIngredient(line, ratio)),
    steps: hit.s,
    servings: target,
    prepTime: '',
  };
}

/** Shared-cache key: same dish + servings + restrictions = same recipe.
 *  Calorie/protein targets and region are deliberately excluded — a
 *  dish's recipe does not change with the eater's target, and including
 *  them made almost every user miss the cache. */
export function recipeCacheKey(input: {
  name: string;
  servings?: number;
  restrictions?: string[];
  region?: string;
  calories?: number;
  protein?: number;
}): string {
  return [
    normalizeDishName(input.name.replace(/\([^)]*\)/g, ' ')),
    `s${Number(input.servings) > 0 ? Math.round(Number(input.servings)) : 2}`,
    (input.restrictions ?? []).map((r) => r.toLowerCase().trim()).sort().join(','),
  ].join('|');
}
