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

/**
 * Instant dataset recipe, or null. Any dietary restriction skips the
 * dataset (the AI path honours restrictions exactly); a plain
 * vegetarian request only matches veg dishes.
 */
export function findDatasetRecipe(
  name: string,
  servings = 2,
  restrictions: string[] = [],
): Recipe | null {
  const key = ALIASES[normalizeDishName(name)] ?? normalizeDishName(name);
  const hit = BY_NAME.get(key);
  if (!hit) return null;
  const wants = restrictions.map((r) => r.toLowerCase());
  if (wants.length > 0) {
    const vegOnly = wants.every((r) => r.includes('vegetarian') && !r.includes('non'));
    if (!vegOnly || !hit.v) return null;
  }
  const target = Number(servings) > 0 ? Math.round(Number(servings)) : 2;
  const ratio = target / DATASET_SERVINGS;
  return {
    ingredients: hit.i.map((line) => scaleIngredient(line, ratio)),
    steps: hit.s,
    servings: target,
    prepTime: '',
  };
}

/** Shared-cache key: same dish + same constraints = same recipe. */
export function recipeCacheKey(input: {
  name: string;
  servings?: number;
  restrictions?: string[];
  region?: string;
  calories?: number;
  protein?: number;
}): string {
  const bucket = (v: number | undefined, size: number) =>
    Math.round((Number(v) || 0) / size) * size;
  return [
    normalizeDishName(input.name),
    `s${Number(input.servings) > 0 ? Math.round(Number(input.servings)) : 2}`,
    (input.restrictions ?? []).map((r) => r.toLowerCase().trim()).sort().join(','),
    normalizeDishName(input.region ?? ''),
    `k${bucket(input.calories, 50)}`,
    `p${bucket(input.protein, 5)}`,
  ].join('|');
}
