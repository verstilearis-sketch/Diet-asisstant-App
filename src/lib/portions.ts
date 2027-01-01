// Portion guide: how much of a meal to actually eat, in grams and
// home units (katori, roti, glass). Estimates from the meal's
// calories, split across its named components — always shown with
// "~" because home cooking varies.

interface ComponentRule {
  match: RegExp;
  /** kcal per 100g (cooked, as served) */
  density: number;
  /** home unit for a gram amount */
  unit: (grams: number) => string;
  /** share of meal calories when several components compete */
  weight: number;
}

const katori = (g: number) => {
  const k = g / 150;
  return k < 0.75 ? '½ katori' : k < 1.25 ? '1 katori' : k < 1.75 ? '1½ katori' : `${Math.round(k)} katori`;
};

const RULES: ComponentRule[] = [
  { match: /roti|chapati|phulka/i, density: 300, weight: 1, unit: (g) => `${Math.max(1, Math.round(g / 35))} roti` },
  { match: /girda|lavasa|tsot|kulcha|naan|paratha|bread|bun|pav/i, density: 280, weight: 1, unit: (g) => `${Math.max(1, Math.round(g / 60))} pc` },
  { match: /rice|chawal|pulav|pulao|biryani|khichdi|tehri/i, density: 135, weight: 1.2, unit: (g) => katori(g * 1.1) },
  { match: /dal|rajma|chole|chana|lobia|beans|lentil|sambar|kadhi/i, density: 105, weight: 1, unit: katori },
  { match: /chicken|mutton|meat|gosht|fish|gaad|egg|anda|keema|kebab|tikka/i, density: 165, weight: 0.9, unit: () => 'a palm-sized portion' },
  { match: /paneer|chaman|cheese|kaladi/i, density: 260, weight: 0.7, unit: () => 'a matchbox-sized piece' },
  { match: /sabzi|haak|nadru|veg|bhindi|aloo|gobi|palak|methi|baingan|tinda|lauki/i, density: 75, weight: 0.8, unit: katori },
  { match: /curd|dahi|yogurt|raita|lassi/i, density: 65, weight: 0.5, unit: (g) => (g > 180 ? '1 glass' : katori(g)) },
  { match: /chai|kahwa|kehwa|tea|coffee|milk|doodh/i, density: 45, weight: 0.35, unit: () => '1 cup' },
  { match: /oats|porridge|dalia|upma|poha|idli|dosa|uttapam/i, density: 120, weight: 1.1, unit: katori },
  { match: /almond|walnut|nuts|peanut|seeds/i, density: 580, weight: 0.3, unit: (g) => `${Math.max(4, Math.round(g / 1.2))} nuts` },
  { match: /apple|banana|orange|fruit|mango|pear|guava|papaya/i, density: 60, weight: 0.5, unit: () => '1 fruit' },
  { match: /soup|shorba|broth/i, density: 40, weight: 0.5, unit: () => '1 bowl' },
  { match: /salad|cucumber|kachumber/i, density: 25, weight: 0.3, unit: () => '1 small bowl' },
];

const DEFAULT_RULE: ComponentRule = { match: /.*/, density: 130, weight: 1, unit: katori };

function ruleFor(name: string): ComponentRule {
  return RULES.find((r) => r.match.test(name)) ?? DEFAULT_RULE;
}

/** Split "Rajma & Rice" / "Chicken + Roti" into components. */
export function mealComponents(name: string): string[] {
  return name
    .split(/\s*(?:&|\+|\bwith\b|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    .slice(0, 4);
}

export interface PortionComponent {
  name: string;
  grams: number;
  kcal: number;
  unit: string;
}

/** Structured portion split for the visualizer plate. */
export function portionComponents(mealName: string, calories: number): PortionComponent[] {
  if (!mealName || !calories || calories <= 0) return [];
  const parts = mealComponents(mealName);
  const comps = (parts.length ? parts : [mealName]).map((name) => ({ name, rule: ruleFor(name) }));
  const totalWeight = comps.reduce((a, c) => a + c.rule.weight, 0);
  return comps.map(({ name, rule }) => {
    const kcal = (calories * rule.weight) / totalWeight;
    const grams = Math.max(20, Math.round((kcal / rule.density) * 100 / 10) * 10);
    const short = name.replace(/\s*\([^)]*\)\s*/g, '').trim();
    return { name: short, grams, kcal: Math.round(kcal), unit: rule.unit(grams) };
  });
}

/** Home-unit label for a component at an adjusted gram amount. */
export function homeUnitFor(componentName: string, grams: number): string {
  return ruleFor(componentName).unit(Math.max(10, grams));
}

export interface AdjustedPortion {
  grams: number;
  calories: number;
  proteinG: number;
  factor: number;
  components: PortionComponent[];
}

/**
 * Scale a meal portion to a target total gram amount (snapped to
 * 10g, clamped to half–one-and-a-half times the planned portion).
 * Calories and protein scale linearly — estimates, shown with ~.
 */
export function adjustPortion(
  mealName: string,
  calories: number,
  proteinG: number,
  targetGrams: number,
): AdjustedPortion {
  const base = portionComponents(mealName, calories);
  const baseGrams = base.reduce((a, c) => a + c.grams, 0) || 100;
  const min = Math.max(30, Math.round((baseGrams * 0.5) / 10) * 10);
  const max = Math.round((baseGrams * 1.5) / 10) * 10;
  const grams = Math.min(max, Math.max(min, Math.round(targetGrams / 10) * 10));
  const factor = grams / baseGrams;
  return {
    grams,
    factor,
    calories: Math.round(calories * factor),
    proteinG: Math.round(proteinG * factor * 10) / 10,
    components: base.map((c) => {
      const g = Math.max(10, Math.round((c.grams * factor) / 10) * 10);
      return { name: c.name, grams: g, kcal: Math.round(c.kcal * factor), unit: homeUnitFor(c.name, g) };
    }),
  };
}

/** Slider bounds for a meal's portion, in total grams. */
export function portionRange(mealName: string, calories: number): { min: number; max: number; base: number } {
  const base = portionComponents(mealName, calories).reduce((a, c) => a + c.grams, 0) || 100;
  return {
    base,
    min: Math.max(30, Math.round((base * 0.5) / 10) * 10),
    max: Math.round((base * 1.5) / 10) * 10,
  };
}

/**
 * "How much" line for a meal, e.g.
 * "Eat ~1½ katori rajma (~220g) + ~1 katori cooked rice (~180g)".
 */
export function portionGuide(mealName: string, calories: number): string {
  const comps = portionComponents(mealName, calories);
  if (!comps.length) return '';
  const lines = comps.map((c) => `${c.unit} ${c.name.toLowerCase()} (~${c.grams}g)`);
  return `Eat ~${lines.join(' + ')}`;
}
