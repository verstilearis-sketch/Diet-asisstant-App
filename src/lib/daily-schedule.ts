export interface ScheduleMeal {
  label: string;
  name: string;
  calories: number;
  protein?: number;
  description?: string;
}

export interface ScheduleRow {
  label: string;
  lines: string[];
  mealIndex?: number;
}

export interface ScheduleProfile {
  goal?: string;
  secondaryGoals?: string[];
  healthyAdditions?: string[];
  allergies?: string[];
  foodsToAvoid?: string;
  favoriteFoods?: string;
}

const blocked = (text: string, profile: ScheduleProfile) => {
  const terms = [
    ...(profile.allergies ?? []),
    ...(profile.foodsToAvoid ?? '').split(','),
  ].map((t) => t.trim().toLowerCase()).filter(Boolean);
  const lower = text.toLowerCase();
  return terms.some((t) => lower.includes(t));
};

const mealLine = (m: ScheduleMeal) =>
  `${m.name}. ${m.calories} kcal${m.protein ? `, ${Math.round(m.protein)}g protein` : ''}.`;

/**
 * The day, written the way a diet plan is handed over: early morning,
 * movement, breakfast, brunch, lunch with options, evening snack,
 * dinner, before bed. Built only from the user's usual and loved
 * foods and chosen additions. Allergies and avoids remove lines.
 */
export function buildDailySchedule(
  meals: ScheduleMeal[],
  profile: ScheduleProfile,
  lunchOptions: string[] = [],
): ScheduleRow[] {
  const chosen = new Set(profile.healthyAdditions ?? []);
  const loved = (profile.favoriteFoods ?? '').toLowerCase();
  const rows: ScheduleRow[] = [];

  const early = chosen.has('seeds') || /seed|flax|chia/.test(loved)
    ? 'Seed water: soak 1 tsp pumpkin seeds and 1 tsp flaxseeds overnight. Have with 1 glass of water.'
    : chosen.has('infused-water')
      ? 'Infused water: 1 glass with mint, lemon or cucumber.'
      : '1 glass of water.';
  if (!blocked(early, profile)) rows.push({ label: 'Early morning', lines: [early] });

  const goals = [profile.goal, ...(profile.secondaryGoals ?? [])];
  const movement = goals.includes('athletic')
    ? 'Training as planned, plus 5 to 10 minutes of easy walking.'
    : profile.goal === 'lose_weight'
      ? '20 to 30 minutes of active walking, as tolerated.'
      : profile.goal === 'gain_weight'
        ? '5 to 10 minutes of active walking. Strength training as planned.'
        : '10 to 15 minutes of active walking, as tolerated.';
  rows.push({ label: 'Movement', lines: [movement] });

  const labels = ['Breakfast', 'Brunch', 'Lunch', 'Evening snack', 'Dinner'];
  meals.slice(0, 5).forEach((meal, i) => {
    const lines = [mealLine(meal)];
    if (meal.description && !/usual home food|food you like/i.test(meal.description)) {
      lines.push(meal.description);
    }
    if (i === 2) {
      const options = [...new Set(lunchOptions)]
        .filter((o) => o && o !== meal.name && !blocked(o, profile))
        .slice(0, 5);
      if (options.length) {
        lines.push('Choose one main option:');
        options.forEach((o, n) => lines.push(`Option ${n + 1}: ${o}.`));
      }
    }
    if (i === 4 && profile.goal === 'lose_weight') lines.push('Keep dinner light and finish 2 hours before bed.');
    if (i === 4 && profile.goal === 'gain_weight') lines.push('Eat the full portion. This is where the extra energy lands.');
    rows.push({ label: labels[i], lines, mealIndex: i });
  });

  const bedtime = profile.goal === 'gain_weight' && chosen.has('milk')
    ? '1 glass of warm milk before sleeping.'
    : chosen.has('herbal-tea')
    ? '1 cup herbal tea before sleeping.'
    : chosen.has('milk')
      ? '1 glass of warm milk before sleeping.'
      : chosen.has('infused-water')
        ? '1 glass infused water before sleeping.'
        : '1 glass of water before sleeping.';
  if (!blocked(bedtime, profile)) rows.push({ label: 'Before bed', lines: [bedtime] });

  return rows;
}
