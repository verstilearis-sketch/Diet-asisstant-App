// ── Time-aware meal hero ────────────────────────────────────────
// Breakfast and dinner are the anchors; lunch and snack sit between.
// The hero never forces one meal: it offers 3–4 swipeable options
// built from today's plan, the user's generalized usual-meal
// patterns, healthy additions, and what is available around them.

import type { UserProfile } from './calculations';
import { usualMealEstimate } from './usual-meals.ts';
import { HEALTHY_ADDITIONS } from './healthy-additions.ts';
import { hourInTimezone } from './local-time.ts';

export type MealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

export const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner',
};

/** Local hour → the meal that is up now/next. */
export function slotForHour(hour: number): MealSlot {
  if (hour >= 5 && hour < 11) return 'breakfast';
  if (hour >= 11 && hour < 15) return 'lunch';
  if (hour >= 15 && hour < 18) return 'snack';
  return 'dinner'; // evening and late night: dinner is the anchor
}

export function slotNow(timezone: string, at = new Date()): MealSlot {
  return slotForHour(hourInTimezone(timezone, at));
}

export function greetingFor(slot: MealSlot, hour: number): string {
  if (slot === 'breakfast') return "Hey, it's breakfast time.";
  if (slot === 'lunch') return hour < 12 ? "Hey, it's nearly lunchtime." : "Hey, it's afternoon — lunch time.";
  if (slot === 'snack') return "Hey, it's snack time.";
  return hour >= 21 || hour < 5 ? "Hey, it's late — dinner time." : "Hey, it's dinner time.";
}

export interface MealOption {
  id: string;
  title: string;
  detail: string;
  calories: number;
  proteinG: number;
  time: string;
  source: 'plan' | 'usual' | 'addition' | 'available';
}

interface PlanMealLike { name: string; description?: string; calories: number; protein: number; prepTime?: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * "What is around you?" logging: selected chips alone are a complete
 * meal — the text box is optional extra. Returns the exact items the
 * user picked/typed (deduped, order kept), never anything added.
 */
export function availableMealItems(picked: string[], text: string): string[] {
  const seen = new Set<string>();
  const items: string[] = [];
  for (const raw of [...picked, ...text.split(',')]) {
    const item = raw.trim();
    if (!item || seen.has(item.toLowerCase())) continue;
    seen.add(item.toLowerCase());
    items.push(item);
  }
  return items;
}

/** Append a logged meal once — a retry with the same id never duplicates. */
export function appendLoggedMeal<T extends { id: string }>(meals: T[] | undefined, entry: T): T[] {
  const list = meals ?? [];
  return list.some((m) => m.id === entry.id) ? list : [...list, entry];
}

/**
 * 3–4 distinct options for the slot. Diet/allergy/avoid constraints
 * filter every source; near-duplicates (same normalized title) drop.
 */
export function mealOptions(args: {
  slot: MealSlot;
  profile: UserProfile;
  planned?: PlanMealLike | null;
  available?: string[];
}): MealOption[] {
  const { slot, profile, planned, available = [] } = args;
  const blocked = [...(profile.foodsToAvoid || '').split(','), ...(profile.allergies ?? [])]
    .map(norm).filter(Boolean);
  const diet = (profile.dietaryRestrictions ?? []).join(' ').toLowerCase();
  const isBlocked = (text: string) => {
    const t = norm(text);
    if (blocked.some((b) => t.includes(b))) return true;
    if (/vegan/.test(diet) && /\b(chicken|egg|fish|mutton|meat|paneer|curd|milk|yogurt|dahi)\b/.test(t)) return true;
    if (/vegetarian|veg\b/.test(diet) && !/non/.test(diet) && /\b(chicken|egg|fish|mutton|meat)\b/.test(t)) return true;
    return false;
  };

  const options: MealOption[] = [];
  const seen = new Set<string>();
  const push = (o: MealOption) => {
    const key = norm(o.title);
    if (!key || seen.has(key) || isBlocked(o.title)) return;
    seen.add(key);
    options.push(o);
  };

  if (planned) {
    push({
      id: 'plan', title: planned.name,
      detail: planned.description || "Today's planned meal, portioned for your target.",
      calories: Math.round(planned.calories), proteinG: Math.round(planned.protein),
      time: planned.prepTime || '—', source: 'plan',
    });
  }

  for (const card of (profile.usualMeals ?? []).filter((c) => c.slot === slot)) {
    if (!card.kept) continue;
    const est = usualMealEstimate(card);
    push({
      id: `usual-${norm(card.text)}`, title: card.specific ? `${card.text} (${card.specific})` : card.text,
      detail: 'Your usual pattern — the main dish carries the calories, the side is a standard allowance.',
      calories: est.calories, proteinG: est.protein, time: 'home plate', source: 'usual',
    });
  }

  const chosen = new Set(profile.healthyAdditions ?? []);
  for (const a of HEALTHY_ADDITIONS) {
    if (!chosen.has(a.id)) continue;
    const fits = slot === 'snack'
      ? ['fruits', 'nuts-seeds', 'sprouts', 'curd', 'green-tea', 'coffee', 'kahwa', 'herbal-tea', 'coconut-water', 'chaas'].includes(a.id)
      : ['salads', 'dal', 'paneer', 'eggs', 'chicken', 'fish', 'soy', 'oats', 'sprouts', 'soups'].includes(a.id);
    if (!fits) continue;
    push({
      id: `add-${a.id}`, title: `Add ${a.question.replace(/^Want (more |to have |to eat )?/i, '').replace(/\?$/, '')}`,
      detail: a.benefit, calories: slot === 'snack' ? 150 : 180, proteinG: a.kind === 'veg' ? 5 : 14,
      time: 'quick', source: 'addition',
    });
    if (options.length >= 4) break;
  }

  if (available.length && options.length < 4) {
    push({
      id: 'available', title: `From what's around: ${available.slice(0, 3).join(', ')}`,
      detail: 'Tap Recipe and Zaiq builds this slot from exactly these.',
      calories: planned ? Math.round(planned.calories) : 400,
      proteinG: planned ? Math.round(planned.protein) : 15,
      time: 'you choose', source: 'available',
    });
  }

  return options.slice(0, 4);
}

/** Request body for /api/recipe — constraints always ride along. */
export function recipeRequest(args: {
  slot: MealSlot;
  profile: UserProfile;
  availableIngredients: string[];
  targetCalories: number;
  targetProteinG: number;
  region?: string;
  occasionNote?: string;
}) {
  const restrictions = [
    ...(args.profile.dietaryRestrictions ?? []),
    ...(args.profile.allergies ?? []).map((a) => `no ${a} (allergy)`),
    ...(args.profile.foodsToAvoid || '').split(',').map((a) => a.trim()).filter(Boolean).map((a) => `no ${a}`),
    args.occasionNote,
  ].filter(Boolean) as string[];
  return {
    name: `${SLOT_LABEL[args.slot]} from what's available`,
    description: `Design a ${args.slot} using mainly: ${args.availableIngredients.join(', ')}`,
    calories: args.targetCalories,
    protein: args.targetProteinG,
    servings: 1,
    restrictions,
    region: args.region,
    slot: args.slot,
    availableIngredients: args.availableIngredients.slice(0, 30),
  };
}

/** Healthy order-in guidance: generalized patterns, external links only. */
export function orderGuidance(slot: MealSlot, profile: UserProfile, areaLabel?: string) {
  const veg = /vegetarian|vegan|jain/.test((profile.dietaryRestrictions ?? []).join(' ').toLowerCase());
  const picks: Record<MealSlot, string[]> = {
    breakfast: veg
      ? ['Idli / dosa with sambar', 'Poha or upma with peanuts', 'Paratha + curd (ask for less oil)']
      : ['Egg bhurji / omelette + toast', 'Idli / dosa with sambar', 'Paratha + egg'],
    lunch: veg
      ? ['Rice + dal + sabzi thali', 'Roti + paneer + salad', 'Khichdi + curd']
      : ['Rice + non-veg side (grilled/tandoori over fried)', 'Roti + chicken curry + salad', 'Rice + dal + egg'],
    snack: ['Fruit bowl or chaat (less sev)', 'Roasted makhana / chana', 'Buttermilk, coconut water, or unsweetened chai/coffee'],
    dinner: veg
      ? ['Roti + dal + sabzi, lighter than lunch', 'Soup + grilled paneer / salad', 'Khichdi + curd']
      : ['Grilled chicken / fish + salad', 'Rice + non-veg side, smaller rice portion', 'Soup + egg / chicken'],
  };
  const q = encodeURIComponent(`healthy ${slot} near ${areaLabel || profile.location || 'me'}`);
  return {
    picks: picks[slot],
    note: 'Ordering happens on the external service — Zaiq takes no cut and shows no sponsored results. Come back and log what you ordered.',
    links: [
      { label: 'Search on Maps', href: `https://www.google.com/maps/search/${q}` },
      { label: 'Search food delivery', href: `https://www.google.com/search?q=${encodeURIComponent(`order ${slot} online ${areaLabel || profile.location || ''}`)}` },
    ],
  };
}

// ── Barcode portion math (real label data, scaled) ─────────────
export function barcodePortion(
  per100g: { kcal: number; proteinG: number; carbsG: number; fatG: number },
  grams: number,
) {
  const g = Math.max(1, Math.min(2000, grams || 0));
  const f = g / 100;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    grams: g,
    calories: Math.round(per100g.kcal * f),
    proteinG: r1(per100g.proteinG * f),
    carbsG: r1(per100g.carbsG * f),
    fatG: r1(per100g.fatG * f),
  };
}

// ── Photo meal items (estimate, user edits before logging) ─────
export interface PhotoMealItem {
  name: string;
  portion: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  confidence: 'high' | 'medium' | 'low';
}

export function parsePhotoItems(raw: unknown): PhotoMealItem[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  return raw.slice(0, 8).flatMap((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    const name = String(o.name || '').slice(0, 60).trim();
    if (!name) return [];
    const conf = String(o.confidence || '').toLowerCase();
    return [{
      name,
      portion: String(o.portion || '1 serving').slice(0, 40),
      calories: Math.min(2000, Math.round(num(o.calories))),
      proteinG: Math.round(num(o.proteinG) * 10) / 10,
      carbsG: Math.round(num(o.carbsG) * 10) / 10,
      fatG: Math.round(num(o.fatG) * 10) / 10,
      confidence: (conf === 'high' || conf === 'low' ? conf : 'medium') as PhotoMealItem['confidence'],
    }];
  });
}

export function photoItemsTotal(items: PhotoMealItem[]) {
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return {
    calories: items.reduce((a, i) => a + i.calories, 0),
    proteinG: r1(items.reduce((a, i) => a + i.proteinG, 0)),
    carbsG: r1(items.reduce((a, i) => a + i.carbsG, 0)),
    fatG: r1(items.reduce((a, i) => a + i.fatG, 0)),
  };
}

/** Rotate a chronological meal list so the current slot leads. */
export function rotateToSlot<T>(items: T[], startIndex: number): T[] {
  if (startIndex <= 0 || startIndex >= items.length) return items;
  return [...items.slice(startIndex), ...items.slice(0, startIndex)];
}
