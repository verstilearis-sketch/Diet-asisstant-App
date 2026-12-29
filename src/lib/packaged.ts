// ── Packaged-product photo flow ───────────────────────────────
// A compressed still of a wrapper front identifies brand, product
// and variant — that is all the photo is asked to do. Nutrition
// then comes from Open Food Facts by name where a match exists
// (real label data), otherwise a clearly-labelled per-100g
// estimate. The user picks grams; nothing is read off tiny print.

export interface PackagedProduct {
  brand: string;
  productName: string;
  variant: string;
  confidence: 'high' | 'medium' | 'low';
  /** Estimated nutrition per 100g, used only if no label match. */
  per100gEstimate: { kcal: number; proteinG: number; carbsG: number; fatG: number } | null;
}

const str = (v: unknown, max: number) => String(v ?? '').slice(0, max).trim();
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : 0;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Parse the packaged block of a vision response; null if not packaged. */
export function parsePackaged(raw: unknown): PackagedProduct | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  if (o.isPackaged !== true) return null;
  const brand = str(o.brand, 40);
  const productName = str(o.productName, 60);
  if (!brand && !productName) return null;
  const conf = String(o.confidence || '').toLowerCase();
  const est = (o.per100gEstimate ?? null) as Record<string, unknown> | null;
  const kcal = est ? num(est.kcal ?? est.calories) : 0;
  return {
    brand,
    productName,
    variant: str(o.variant, 40),
    confidence: conf === 'high' || conf === 'low' ? conf : 'medium',
    per100gEstimate: kcal > 0
      ? {
          kcal: Math.min(900, Math.round(kcal)),
          proteinG: r1(num(est?.proteinG)),
          carbsG: r1(num(est?.carbsG)),
          fatG: r1(num(est?.fatG)),
        }
      : null,
  };
}

export function packagedDisplayName(p: PackagedProduct): string {
  return [p.brand, p.productName, p.variant].filter(Boolean).join(' ').trim();
}

export function packagedSearchQuery(p: PackagedProduct): string {
  return [p.brand, p.productName, p.variant].filter(Boolean).join(' ').trim().slice(0, 100);
}

/** Common Indian pack sizes by product kind, for one-tap grams. */
export function packSizeChips(p: PackagedProduct): number[] {
  const text = packagedDisplayName(p).toLowerCase();
  if (/chip|crisp|wafer|namkeen|bhujia|mixture|kurkure|lays|lay's|doritos|pringles/.test(text)) {
    return [26, 52, 90, 150];
  }
  if (/biscuit|cookie|cracker|parle|oreo|good day|bourbon/.test(text)) return [50, 100, 150, 200];
  if (/chocolate|bar\b|candy|toffee/.test(text)) return [20, 40, 90, 150];
  if (/noodle|maggi|ramen|pasta/.test(text)) return [70, 140, 280];
  if (/juice|drink|soda|cola|cold drink|frooti|maaza/.test(text)) return [200, 250, 500, 750];
  if (/milk|curd|yogurt|dahi|lassi|chaas/.test(text)) return [100, 200, 400, 500];
  if (/nuts|almond|cashew|peanut|raisin|dry fruit/.test(text)) return [25, 50, 100, 200];
  return [30, 50, 100, 200];
}

export interface GramsNutrition {
  grams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export function nutritionForGrams(
  per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number },
  grams: number,
): GramsNutrition {
  const g = Math.max(0, Math.min(2000, grams || 0));
  const f = g / 100;
  return {
    grams: g,
    calories: Math.round(per100g.kcal * f),
    proteinG: r1(per100g.proteinG * f),
    carbsG: r1(per100g.carbsG * f),
    fatG: r1(per100g.fatG * f),
  };
}

export type Verdict = 'yes' | 'okay' | 'skip';

/** Verdict against the day's remaining calories and goal. */
export function packagedVerdict(
  calories: number,
  remainingKcal: number,
  goal?: string,
): { verdict: Verdict; why: string } {
  const remaining = Math.max(0, Math.round(remainingKcal || 0));
  const losing = /lose|weight_loss|fat/.test((goal || '').toLowerCase());
  if (remaining > 0 && calories > remaining) {
    return {
      verdict: 'skip',
      why: `That alone is ${calories} kcal — more than the ${remaining} kcal you have left today. A smaller pack keeps the day on track.`,
    };
  }
  if (remaining > 0 && calories > remaining * 0.5) {
    return {
      verdict: losing ? 'skip' : 'okay',
      why: `${calories} kcal is over half of your remaining ${remaining} kcal${losing ? ' — tough to fit while losing weight' : ''}. Fine occasionally, or share the pack.`,
    };
  }
  if (calories >= 400) {
    return {
      verdict: 'okay',
      why: `${calories} kcal is a hefty snack${remaining ? ` of your remaining ${remaining} kcal` : ''} — enjoy it, just count it as a mini-meal.`,
    };
  }
  return {
    verdict: 'yes',
    why: `${calories} kcal fits your day${remaining ? ` with ${remaining - calories} kcal still left` : ''}. Enjoy.`,
  };
}
