export interface PortionMeal {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function scaleMeal<T extends PortionMeal>(meal: T, factor: number): T {
  return {
    ...meal,
    calories: Math.max(1, Math.round(meal.calories * factor)),
    protein: round1(meal.protein * factor),
    carbs: round1(meal.carbs * factor),
    fat: round1(meal.fat * factor),
  };
}

/**
 * Portion the day so it covers the calorie and protein targets.
 * The foods stay the same. Portions move from low protein meals
 * to high protein meals when protein is short.
 */
export function balanceDayPortions<T extends PortionMeal>(
  meals: T[],
  calorieTarget: number,
  proteinTarget: number,
): T[] {
  if (!meals.length || calorieTarget <= 0) return meals;
  const original = meals.map((m) => ({ ...m }));
  let out = meals.map((m) => ({ ...m }));
  const totalCalories = () => out.reduce((n, m) => n + m.calories, 0);
  const totalProtein = () => out.reduce((n, m) => n + m.protein, 0);

  const firstTotal = totalCalories();
  if (firstTotal > 0) {
    const factor = Math.min(2.4, Math.max(0.5, calorieTarget / firstTotal));
    out = out.map((m) => scaleMeal(m, factor));
  }

  for (let i = 0; i < 24 && proteinTarget > 0 && totalProtein() < proteinTarget * 0.98; i++) {
    const ranked = out
      .map((m, index) => ({ index, density: m.calories > 0 ? m.protein / m.calories : 0 }))
      .sort((a, b) => b.density - a.density);
    const receiver = ranked[0];
    const donor = [...ranked].reverse().find(({ index }) => index !== receiver.index && out[index].calories > 90);
    if (!donor || receiver.density - donor.density <= 0.005) break;

    const neededProtein = proteinTarget - totalProtein();
    const transfer = Math.min(
      160,
      neededProtein / (receiver.density - donor.density),
      out[donor.index].calories - 80,
      Math.max(0, original[receiver.index].calories * 2.8 - out[receiver.index].calories),
    );
    if (transfer < 10) break;

    out[receiver.index] = scaleMeal(
      out[receiver.index],
      (out[receiver.index].calories + transfer) / out[receiver.index].calories,
    );
    out[donor.index] = scaleMeal(
      out[donor.index],
      (out[donor.index].calories - transfer) / out[donor.index].calories,
    );
  }

  const diff = Math.round(calorieTarget - totalCalories());
  if (diff !== 0 && Math.abs(diff) <= 80) {
    const index = out.length - 1;
    const next = out[index].calories + diff;
    if (next > 40) out[index] = scaleMeal(out[index], next / out[index].calories);
  }
  return out;
}
