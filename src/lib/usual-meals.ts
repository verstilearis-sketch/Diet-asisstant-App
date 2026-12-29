import type {
  UsualMealCard, UsualMealSide, UsualMealSlot, UserProfile,
} from './calculations';

/**
 * "What people usually eat near you" suggestions for onboarding step 4.
 *
 * Cards are GENERALIZED patterns, not specific dishes: "Rice + veg
 * side", "Roti + dal", "Girda / lavasa + chai". That is how people
 * actually eat — the main/base (rice, roti, bread) is the calorie
 * factor, and the exact sabzi on the side rarely moves a diet plan.
 * Regional character lives in the base choices (Kashmir is
 * rice-and-girda country; the south runs on idli/dosa). Naming the
 * exact dish is the user's opt-in, via the card's `specific` field.
 *
 * Sourcing, honestly: curated from Zaiq's own regional meal database
 * and common home food in each region — not scraped from the web.
 */

export const USUAL_SLOTS: { slot: UsualMealSlot; label: string }[] = [
  { slot: 'breakfast', label: 'Usual breakfast' },
  { slot: 'lunch', label: 'Usual lunch' },
  { slot: 'snack', label: 'Usual snack' },
  { slot: 'dinner', label: 'Usual dinner' },
];

interface Suggestion { text: string; base: string; side: UsualMealSide }
type Suggestions = Record<UsualMealSlot, Suggestion[]>;

const s = (text: string, base: string, side: UsualMealSide): Suggestion => ({ text, base, side });

const SUGGESTIONS: Record<string, Suggestions> = {
  kashmir: {
    breakfast: [
      s('Girda / lavasa + nun chai', 'Girda / lavasa', 'dairy'),
      s('Bread + egg', 'Bread', 'egg'),
      s('Kulcha / roth + milk', 'Kulcha / roth', 'dairy'),
      s('Meat porridge + bread (winter)', 'Meat porridge', 'non-veg'),
    ],
    lunch: [
      s('Rice + veg side', 'Rice', 'veg'),
      s('Rice + non-veg side', 'Rice', 'non-veg'),
      s('Rice + dal', 'Rice', 'dal'),
      s('Rice + dairy side (paneer / curd)', 'Rice', 'dairy'),
    ],
    snack: [
      s('Kehwa + nuts', 'Kehwa', 'none'),
      s('Fruit', 'Fruit', 'none'),
      s('Roasted makhana', 'Makhana', 'none'),
      s('Sheermal + chai', 'Sheermal', 'dairy'),
    ],
    dinner: [
      s('Rice + non-veg side', 'Rice', 'non-veg'),
      s('Rice + veg side', 'Rice', 'veg'),
      s('Rice + dal', 'Rice', 'dal'),
      s('Bread + dal', 'Bread', 'dal'),
    ],
  },
  'north-india': {
    breakfast: [
      s('Paratha + curd', 'Paratha', 'dairy'),
      s('Poha + peanuts', 'Poha', 'veg'),
      s('Chilla + chutney', 'Chilla', 'dal'),
      s('Bread + egg', 'Bread', 'egg'),
    ],
    lunch: [
      s('Roti + dal + sabzi', 'Roti', 'dal'),
      s('Rice + dal', 'Rice', 'dal'),
      s('Roti + veg side', 'Roti', 'veg'),
      s('Khichdi + curd', 'Khichdi', 'dairy'),
    ],
    snack: [
      s('Roasted chana', 'Chana', 'dal'),
      s('Chai + biscuits', 'Biscuits', 'dairy'),
      s('Fruit', 'Fruit', 'none'),
      s('Sprouts chaat', 'Sprouts', 'dal'),
    ],
    dinner: [
      s('Roti + veg side', 'Roti', 'veg'),
      s('Rice + dal', 'Rice', 'dal'),
      s('Roti + dairy side (paneer)', 'Roti', 'dairy'),
      s('Khichdi + veg side', 'Khichdi', 'veg'),
    ],
  },
  'south-india': {
    breakfast: [
      s('Idli + sambar', 'Idli', 'dal'),
      s('Dosa + chutney', 'Dosa', 'veg'),
      s('Upma + chutney', 'Upma', 'veg'),
      s('Pongal + sambar', 'Pongal', 'dal'),
    ],
    lunch: [
      s('Rice + sambar + veg side', 'Rice', 'dal'),
      s('Curd rice', 'Rice', 'dairy'),
      s('Rice + non-veg side', 'Rice', 'non-veg'),
      s('Rice + dal', 'Rice', 'dal'),
    ],
    snack: [
      s('Filter coffee + murukku', 'Murukku', 'none'),
      s('Sundal (legumes)', 'Sundal', 'dal'),
      s('Fruit + nuts', 'Fruit', 'none'),
      s('Kesari / sweet', 'Kesari', 'dairy'),
    ],
    dinner: [
      s('Dosa + chutney', 'Dosa', 'veg'),
      s('Chapati + veg side', 'Chapati', 'veg'),
      s('Rice + dal', 'Rice', 'dal'),
      s('Idiyappam + stew', 'Idiyappam', 'veg'),
    ],
  },
  'west-india': {
    breakfast: [
      s('Poha + peanuts', 'Poha', 'veg'),
      s('Dhokla + chutney', 'Dhokla', 'dal'),
      s('Thepla + curd', 'Thepla', 'dairy'),
      s('Upma + chai', 'Upma', 'veg'),
    ],
    lunch: [
      s('Roti + dal + sabzi', 'Roti', 'dal'),
      s('Bhakri + veg side', 'Bhakri', 'veg'),
      s('Rice + dal', 'Rice', 'dal'),
      s('Pav + usal (legumes)', 'Pav', 'dal'),
    ],
    snack: [
      s('Roasted makhana', 'Makhana', 'none'),
      s('Bhel', 'Bhel', 'veg'),
      s('Chai + khakhra', 'Khakhra', 'dairy'),
      s('Fruit', 'Fruit', 'none'),
    ],
    dinner: [
      s('Bhakri + veg side', 'Bhakri', 'veg'),
      s('Khichdi + kadhi', 'Khichdi', 'dairy'),
      s('Roti + dal', 'Roti', 'dal'),
      s('Pav + veg side', 'Pav', 'veg'),
    ],
  },
  'east-india': {
    breakfast: [
      s('Luchi / paratha + veg side', 'Paratha', 'veg'),
      s('Poha + curd', 'Poha', 'dairy'),
      s('Paratha + egg', 'Paratha', 'egg'),
      s('Idli + sambar', 'Idli', 'dal'),
    ],
    lunch: [
      s('Rice + dal + veg side', 'Rice', 'dal'),
      s('Rice + non-veg side (fish / chicken)', 'Rice', 'non-veg'),
      s('Khichdi + fried veg side', 'Khichdi', 'veg'),
      s('Rice + dal', 'Rice', 'dal'),
    ],
    snack: [
      s('Jhal muri', 'Muri', 'veg'),
      s('Roasted chana', 'Chana', 'dal'),
      s('Tea + biscuits', 'Biscuits', 'dairy'),
      s('Ghugni (legumes)', 'Ghugni', 'dal'),
    ],
    dinner: [
      s('Roti + veg side', 'Roti', 'veg'),
      s('Rice + dal + fried side', 'Rice', 'dal'),
      s('Rice + non-veg side', 'Rice', 'non-veg'),
      s('Khichdi', 'Khichdi', 'none'),
    ],
  },
  pakistan: {
    breakfast: [
      s('Paratha + egg + chai', 'Paratha', 'egg'),
      s('Halwa puri (weekends)', 'Puri', 'veg'),
      s('Paratha + curd', 'Paratha', 'dairy'),
      s('Bread + egg', 'Bread', 'egg'),
    ],
    lunch: [
      s('Roti + dal', 'Roti', 'dal'),
      s('Naan + non-veg side', 'Naan', 'non-veg'),
      s('Biryani + raita', 'Biryani', 'dairy'),
      s('Roti + veg side', 'Roti', 'veg'),
    ],
    snack: [
      s('Chai + biscuits', 'Biscuits', 'dairy'),
      s('Roasted chana', 'Chana', 'dal'),
      s('Fruit chaat', 'Fruit', 'none'),
      s('Dahi bhallay', 'Bhallay', 'dairy'),
    ],
    dinner: [
      s('Roti + dal', 'Roti', 'dal'),
      s('Roti + non-veg side', 'Roti', 'non-veg'),
      s('Pulao + raita', 'Pulao', 'dairy'),
      s('Roti + veg side', 'Roti', 'veg'),
    ],
  },
  bangladesh: {
    breakfast: [
      s('Ruti + veg side + egg', 'Ruti', 'egg'),
      s('Paratha + dal', 'Paratha', 'dal'),
      s('Khichuri', 'Khichuri', 'none'),
      s('Poha + curd', 'Poha', 'dairy'),
    ],
    lunch: [
      s('Rice + dal + veg side', 'Rice', 'dal'),
      s('Rice + non-veg side (fish / chicken)', 'Rice', 'non-veg'),
      s('Rice + bhorta (mashed side)', 'Rice', 'veg'),
      s('Khichuri + egg', 'Khichuri', 'egg'),
    ],
    snack: [
      s('Tea + biscuits', 'Biscuits', 'dairy'),
      s('Muri makha', 'Muri', 'veg'),
      s('Fruit', 'Fruit', 'none'),
      s('Singara', 'Singara', 'veg'),
    ],
    dinner: [
      s('Rice + dal + veg side', 'Rice', 'dal'),
      s('Ruti + non-veg side', 'Ruti', 'non-veg'),
      s('Rice + non-veg side', 'Rice', 'non-veg'),
      s('Khichuri', 'Khichuri', 'none'),
    ],
  },
  gulf: {
    breakfast: [
      s('Khubz + foul (beans)', 'Khubz', 'dal'),
      s('Bread + egg', 'Bread', 'egg'),
      s('Bread + labneh', 'Bread', 'dairy'),
      s('Dates + laban', 'Dates', 'dairy'),
    ],
    lunch: [
      s('Rice + non-veg side (kabsa style)', 'Rice', 'non-veg'),
      s('Rice + grilled fish', 'Rice', 'non-veg'),
      s('Shawarma plate', 'Shawarma', 'non-veg'),
      s('Lentil soup + salad', 'Soup', 'dal'),
    ],
    snack: [
      s('Dates + coffee', 'Dates', 'none'),
      s('Mixed nuts', 'Nuts', 'none'),
      s('Fruit', 'Fruit', 'none'),
      s('Pita + hummus', 'Pita', 'dal'),
    ],
    dinner: [
      s('Grilled non-veg + salad', 'Grilled protein', 'veg'),
      s('Soup + bread', 'Soup', 'none'),
      s('Rice + grilled fish', 'Rice', 'non-veg'),
      s('Salad + labneh', 'Salad', 'dairy'),
    ],
  },
  global: {
    breakfast: [
      s('Toast + egg', 'Toast', 'egg'),
      s('Oats + milk + fruit', 'Oats', 'dairy'),
      s('Yogurt + fruit', 'Yogurt', 'dairy'),
      s('Bread + peanut butter', 'Bread', 'none'),
    ],
    lunch: [
      s('Rice + dal / beans', 'Rice', 'dal'),
      s('Rice + non-veg side', 'Rice', 'non-veg'),
      s('Pasta + veg side', 'Pasta', 'veg'),
      s('Sandwich + salad', 'Sandwich', 'veg'),
    ],
    snack: [
      s('Fruit', 'Fruit', 'none'),
      s('A handful of nuts', 'Nuts', 'none'),
      s('Yogurt', 'Yogurt', 'dairy'),
      s('Tea / coffee + biscuits', 'Biscuits', 'dairy'),
    ],
    dinner: [
      s('Grilled protein + vegetables', 'Grilled protein', 'veg'),
      s('Soup + bread', 'Soup', 'none'),
      s('Rice + veg side', 'Rice', 'veg'),
      s('Rice + non-veg side', 'Rice', 'non-veg'),
    ],
  },
};

/** Small standalone region mapping (the full engine stays lazy-loaded). */
export function usualMealRegion(location?: string): string {
  const loc = (location || '').toLowerCase();
  if (/kashmir|srinagar|jammu|ladakh|leh|anantnag|baramulla|kupwara|pulwama/.test(loc)) return 'kashmir';
  if (/chennai|tamil|kerala|bangalore|bengaluru|karnataka|andhra|telangana|hyderabad|kochi|mysore|mysuru|puducherry/.test(loc)) return 'south-india';
  if (/mumbai|maharashtra|goa|gujarat|pune|nagpur|surat|ahmedabad|nashik/.test(loc)) return 'west-india';
  if (/kolkata|bengal|odisha|bihar|jharkhand|assam|guwahati|bhubaneswar|patna|ranchi|meghalaya|manipur|mizoram|nagaland|tripura|sikkim/.test(loc)) return 'east-india';
  if (/pakistan|karachi|lahore|islamabad|rawalpindi|faisalabad|peshawar|multan/.test(loc)) return 'pakistan';
  if (/bangladesh|dhaka|chattogram|chittagong|khulna|sylhet/.test(loc)) return 'bangladesh';
  if (/saudi|riyadh|jeddah|uae|emirates|dubai|abu dhabi|sharjah|qatar|doha|kuwait|oman|muscat|bahrain|gulf/.test(loc)) return 'gulf';
  if (/india|delhi|punjab|haryana|uttar pradesh|rajasthan|himachal|chandigarh|lucknow|jaipur|amritsar|madhya pradesh|chhattisgarh|bhopal|indore/.test(loc)) return 'north-india';
  return 'global';
}

export function suggestUsualMeals(location?: string): UsualMealCard[] {
  const set = SUGGESTIONS[usualMealRegion(location)] ?? SUGGESTIONS.global;
  return USUAL_SLOTS.flatMap(({ slot }) =>
    set[slot].map(({ text, base, side }) => ({
      slot, text, base, side, source: 'suggested' as const, kept: true,
    })),
  );
}

/**
 * Region changed: refresh untouched suggestions, but never silently
 * delete cards the user added, edited, or made specific themselves.
 */
export function mergeUsualMealSuggestions(
  existing: UsualMealCard[] | undefined,
  location?: string,
): UsualMealCard[] {
  const mine = (existing ?? []).filter(
    (c) => c.source === 'custom' || c.edited || c.specific?.trim(),
  );
  const fresh = suggestUsualMeals(location).filter(
    (c) => !mine.some((m) => m.slot === c.slot && m.text.toLowerCase() === c.text.toLowerCase()),
  );
  return [...fresh, ...mine];
}

// ── Structure inference (old text-only cards, custom cards) ──────

const BASE_KEYWORDS: [RegExp, string][] = [
  [/biryani/, 'Biryani'], [/pulao/, 'Pulao'], [/khichdi|khichuri/, 'Khichdi'],
  [/paratha/, 'Paratha'], [/girda|lavasa/, 'Girda / lavasa'],
  [/kulcha|roth|sheermal/, 'Kulcha / roth'], [/naan/, 'Naan'],
  [/bhakri/, 'Bhakri'], [/thepla/, 'Thepla'], [/chapati|roti|ruti/, 'Roti'],
  [/idli/, 'Idli'], [/dosa/, 'Dosa'], [/upma/, 'Upma'], [/pongal/, 'Pongal'],
  [/poha|chire|chira/, 'Poha'], [/chilla/, 'Chilla'], [/dhokla/, 'Dhokla'],
  [/pasta/, 'Pasta'], [/sandwich|shawarma/, 'Sandwich'], [/oats/, 'Oats'],
  [/soup/, 'Soup'], [/salad/, 'Salad'], [/fruit/, 'Fruit'],
  [/makhana/, 'Makhana'], [/chana|sprouts|ghugni|sundal/, 'Legumes'],
  [/toast|bread|pav|khubz|pita|biscuit|khakhra|murukku|muri|bhel|singara|puri|luchi/, 'Bread'],
  [/rice|chawal|bhaat/, 'Rice'], [/chai|tea|coffee|kehwa|kahwa/, 'Chai'],
  [/harissa/, 'Meat porridge'], [/yogurt|dahi|curd/, 'Curd'],
];

/** Best-effort base/side split for a free-text card. Never throws. */
export function inferUsualMealStructure(text: string): { base?: string; side: UsualMealSide } {
  const t = text.toLowerCase();
  const base = BASE_KEYWORDS.find(([re]) => re.test(t))?.[1];
  let side: UsualMealSide = 'none';
  if (/non-?veg|chicken|mutton|meat|fish|keema|kebab|yakhni|rogan|harissa|prawn|shrimp/.test(t)) side = 'non-veg';
  else if (/\begg|anda|omelette|omelet/.test(t)) side = 'egg';
  else if (/dal|daal|lentil|rajma|chole|chana|sambar|beans|legume|sprouts/.test(t)) side = 'dal';
  else if (/paneer|chaman|dahi|curd|yogurt|milk|doodh|labneh|laban|cheese|nun chai/.test(t)) side = 'dairy';
  else if (/veg|sabzi|vegetable|haak|haakh|nadru|gogji|aloo|bhindi|gobi|palak|poriyal|bhaja|posto|salad|chutney/.test(t)) side = 'veg';
  return { base, side };
}

/** Card with base/side filled in — old saved text-only cards included. */
export function structuredCard(card: UsualMealCard): UsualMealCard {
  if (card.base && card.side) return card;
  const inferred = inferUsualMealStructure(`${card.text} ${card.specific ?? ''}`);
  return {
    ...card,
    base: card.base ?? inferred.base,
    side: card.side ?? inferred.side,
  };
}

// ── Calorie weighting: the main dish is the factor ───────────────

/**
 * Standard home-plate portion estimates, rounded to the nearest 10.
 * These are category-level planning numbers, not measurements: the
 * BASE (rice/roti/bread portion) carries most of the calories, a veg
 * side adds only a small allowance (the exact sabzi is not the diet
 * factor), and a non-veg/dal/egg/dairy side adds a category-level
 * protein-and-calorie estimate. If the user named the exact dish in
 * `specific`, a known dish keyword refines the side estimate;
 * unknown specifics keep the category number rather than inventing
 * precision.
 */
const BASE_CALORIES: [RegExp, number][] = [
  [/biryani|kabsa/, 450], [/pulao/, 400], [/khichdi|khichuri/, 320],
  [/meat porridge|harissa/, 350], [/paratha/, 300], [/rice/, 280],
  [/pasta/, 350], [/sandwich|shawarma/, 320], [/poha|upma|pongal/, 250],
  [/idli|dosa|idiyappam|chilla|dhokla/, 240], [/roti|chapati|ruti|bhakri|thepla/, 220],
  [/naan/, 260], [/girda|lavasa|kulcha|roth|sheermal|bread|toast|pav|khubz|pita/, 200],
  [/oats/, 200], [/soup/, 150], [/legumes|chana|sprouts|ghugni|sundal|bhallay/, 180],
  [/makhana|murukku|khakhra|biscuit|muri|bhel|singara|kesari/, 140],
  [/fruit|dates/, 90], [/nuts|walnut/, 160], [/salad/, 80],
  [/curd|yogurt/, 100], [/kehwa|chai|tea|coffee/, 60], [/grilled protein/, 220],
];

const SIDE_ESTIMATE: Record<UsualMealSide, { calories: number; protein: number }> = {
  veg: { calories: 60, protein: 2 },
  'non-veg': { calories: 180, protein: 18 },
  dal: { calories: 140, protein: 8 },
  egg: { calories: 140, protein: 12 },
  dairy: { calories: 110, protein: 7 },
  none: { calories: 0, protein: 0 },
};

/** Known exact dishes refine the side; anything else stays category-level. */
const SPECIFIC_SIDE: [RegExp, { calories: number; protein: number }][] = [
  [/mutton|rogan|gosht|lamb/, { calories: 240, protein: 20 }],
  [/chicken|yakhni/, { calories: 190, protein: 22 }],
  [/fish|prawn|shrimp/, { calories: 170, protein: 20 }],
  [/paneer|chaman/, { calories: 180, protein: 12 }],
  [/rajma|chole|chana|dal|daal|lentil/, { calories: 160, protein: 9 }],
  [/egg|anda|omelette|omelet/, { calories: 140, protein: 12 }],
  [/aloo|potato|nadru|gogji|turnip/, { calories: 130, protein: 3 }],
  [/haak|haakh|palak|spinach|greens|bhindi|gobi|beans|mixed veg/, { calories: 50, protein: 2 }],
  [/dahi|curd|raita|yogurt/, { calories: 80, protein: 4 }],
];

export interface UsualMealEstimate {
  calories: number;
  protein: number;
  baseCalories: number;
  sideCalories: number;
  side: UsualMealSide;
  /** True when the user's exact dish refined the side estimate. */
  refinedBySpecific: boolean;
}

export function usualMealEstimate(card: UsualMealCard): UsualMealEstimate {
  const c = structuredCard(card);
  const baseText = (c.base ?? c.text).toLowerCase();
  const baseCalories = BASE_CALORIES.find(([re]) => re.test(baseText))?.[1] ?? 250;
  const side = c.side ?? 'none';
  let sideEst = SIDE_ESTIMATE[side];
  let refinedBySpecific = false;
  const specific = c.specific?.trim().toLowerCase();
  if (specific) {
    const known = SPECIFIC_SIDE.find(([re]) => re.test(specific));
    if (known) { sideEst = known[1]; refinedBySpecific = true; }
  }
  return {
    calories: baseCalories + sideEst.calories,
    protein: sideEst.protein,
    baseCalories,
    sideCalories: sideEst.calories,
    side,
    refinedBySpecific,
  };
}

// ── Anchors for the plan generator ───────────────────────────────

function exclusionTerms(
  profile: Pick<UserProfile, 'foodsToAvoid' | 'allergies'>,
): string[] {
  return [
    ...(profile.foodsToAvoid || '').split(','),
    ...(profile.allergies || []),
  ].map((x) => x.trim().toLowerCase()).filter(Boolean);
}

/**
 * A card is excluded when an avoid/allergy term hits its label, base,
 * specific dish, or side category itself (egg allergy kills an
 * egg-side card; dairy allergy kills a dairy-side card). Avoids and
 * allergies always override a kept card.
 */
function cardExcluded(card: UsualMealCard, excluded: string[]): boolean {
  const c = structuredCard(card);
  const haystack = `${c.text} ${c.base ?? ''} ${c.specific ?? ''}`.toLowerCase();
  return excluded.some((x) => {
    if (haystack.includes(x)) return true;
    if (x === 'egg' || x === 'eggs') return c.side === 'egg';
    if (x === 'dairy' || x === 'milk' || x === 'lactose') return c.side === 'dairy';
    if (x === 'meat' || x === 'non-veg' || x === 'non veg') return c.side === 'non-veg';
    return false;
  });
}

function keptCards(
  profile: Pick<UserProfile, 'usualMeals' | 'foodsToAvoid' | 'allergies'>,
  slot: UsualMealSlot,
): UsualMealCard[] {
  const excluded = exclusionTerms(profile);
  return (profile.usualMeals ?? [])
    .filter((c) => c.slot === slot && c.kept && c.text.trim())
    .map(structuredCard)
    .filter((c) => !cardExcluded(c, excluded));
}

/** Kept card labels for one slot, exclusions applied. */
export function usualMealAnchors(
  profile: Pick<UserProfile, 'usualMeals' | 'foodsToAvoid' | 'allergies'>,
  slot: UsualMealSlot,
): string[] {
  return keptCards(profile, slot).map((c) =>
    c.specific?.trim() ? `${c.text} (${c.specific.trim()})` : c.text.trim(),
  );
}

const SIDE_MATCH_TERMS: Record<UsualMealSide, string[]> = {
  veg: ['sabzi', 'vegetable', 'veg'],
  'non-veg': ['chicken', 'mutton', 'fish', 'meat', 'egg', 'keema', 'kebab'],
  dal: ['dal', 'lentil', 'rajma', 'chole', 'sambar'],
  egg: ['egg', 'anda', 'omelette'],
  dairy: ['paneer', 'dahi', 'curd', 'yogurt', 'milk'],
  none: [],
};

/**
 * Scoring boost a dish earns for matching a kept usual-meal card.
 * The MAIN/base match is the factor (0.45); an exact specific-dish
 * match counts slightly more (0.5) because the user chose to name
 * it; a side-category match alone is a small nudge (0.15, and only
 * 0.08 for a veg side — the exact sabzi is not the diet factor).
 * Best single card wins; boosts do not stack across cards.
 */
export function usualMealAnchorBoost(
  profile: Pick<UserProfile, 'usualMeals' | 'foodsToAvoid' | 'allergies'>,
  slot: UsualMealSlot,
  dishNameAndDescription: string,
): number {
  const dish = dishNameAndDescription.toLowerCase();
  let best = 0;
  for (const card of keptCards(profile, slot)) {
    let boost = 0;
    const baseTerms = (card.base ?? '')
      .toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3);
    if (baseTerms.some((w) => dish.includes(w))) boost = Math.max(boost, 0.45);
    const specific = card.specific?.trim().toLowerCase();
    if (specific && specific.length >= 3 && dish.includes(specific)) {
      boost = Math.max(boost, 0.5);
    }
    const side = card.side ?? 'none';
    if (SIDE_MATCH_TERMS[side].some((w) => dish.includes(w))) {
      boost = Math.max(boost, side === 'veg' ? 0.08 : 0.15);
    }
    best = Math.max(best, boost);
  }
  return best;
}

/** Legacy string fields stay in sync so old readers keep working. */
export function usualMealsToLegacy(cards: UsualMealCard[] | undefined): {
  usualBreakfast?: string; usualLunch?: string; usualDinner?: string;
} {
  const join = (slot: UsualMealSlot) => {
    const texts = (cards ?? [])
      .filter((c) => c.slot === slot && c.kept && c.text.trim())
      .map((c) => c.specific?.trim() ? `${c.text.trim()} (${c.specific.trim()})` : c.text.trim());
    return texts.length ? texts.join(', ') : undefined;
  };
  return {
    usualBreakfast: join('breakfast'),
    usualLunch: join('lunch'),
    usualDinner: join('dinner'),
  };
}
