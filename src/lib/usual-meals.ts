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
    (c) => c.source === 'custom' || c.edited || c.deleted || c.specific?.trim(),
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

// ── Plan options: usual home food only ───────────────────────────
//
// The week is built from what the user already eats at home. Mother
// cooks the usual food and that continues. Zaiq does not invent a
// named dish the user may not like or cannot get. It rotates the
// kept usual cards, portion scaled to the target, and liked foods
// join the snack rotation. Changing one meal offers the other usual
// options, a choice from the home inventory, or the user's own
// suggestion. Nothing random.

export interface MealChangeOption {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  description: string;
  source: 'usual' | 'liked' | 'inventory' | 'own';
}

type PlanProfile = Pick<
  UserProfile,
  'usualMeals' | 'usualBreakfast' | 'usualLunch' | 'usualDinner'
  | 'favoriteFoods' | 'foodsToAvoid' | 'allergies' | 'dietaryRestrictions'
>;

/** Carbs and fat split from what protein does not cover. Estimate. */
function macrosFor(calories: number, protein: number): { carbs: number; fat: number } {
  const rest = Math.max(0, calories - protein * 4);
  return {
    carbs: Math.round((rest * 0.65) / 4),
    fat: Math.round((rest * 0.35) / 9),
  };
}

function optionFromCard(card: UsualMealCard, source: MealChangeOption['source']): MealChangeOption {
  const est = usualMealEstimate(card);
  const name = card.specific?.trim()
    ? `${card.text.trim()} (${card.specific.trim()})`
    : card.text.trim();
  return {
    name,
    calories: est.calories,
    protein: est.protein,
    ...macrosFor(est.calories, est.protein),
    description: 'Usual home food. Eat the portion shown.',
    source,
  };
}

/** Kept cards for a slot, with legacy text fields as a fallback. */
function planCards(profile: PlanProfile, slot: UsualMealSlot): UsualMealCard[] {
  const cards = keptCards(profile, slot);
  if (cards.length) return cards;
  const legacy = slot === 'breakfast' ? profile.usualBreakfast
    : slot === 'lunch' ? profile.usualLunch
    : slot === 'dinner' ? profile.usualDinner
    : undefined;
  const excluded = exclusionTerms(profile);
  return (legacy || '')
    .split(',')
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => structuredCard({ slot, text, source: 'custom' as const, kept: true }))
    .filter((c) => !cardExcluded(c, excluded));
}

const LIKED_SNACK: [RegExp, { calories: number; protein: number }][] = [
  [/almond|walnut|cashew|peanut|pistachio|\bnuts?\b|seeds/, { calories: 170, protein: 6 }],
  [/apple|banana|mango|orange|papaya|guava|pear|peach|plum|grapes|watermelon|melon|pineapple|kiwi|pomegranate|\bfruit\b|dates|raisins|fig/, { calories: 100, protein: 1 }],
  [/yogurt|yoghurt|curd|dahi|lassi|chaas|buttermilk/, { calories: 110, protein: 6 }],
  [/\beggs?\b|anda|omelette|omelet/, { calories: 140, protein: 12 }],
  [/milk|doodh/, { calories: 120, protein: 6 }],
  [/makhana|roasted chana|sprouts/, { calories: 130, protein: 6 }],
  [/kahwa|kehwa|green tea|herbal tea|black coffee|coffee|\btea\b|chai/, { calories: 40, protein: 0 }],
  [/carrot|cucumber|tomato|salad/, { calories: 60, protein: 2 }],
  [/paneer|cheese/, { calories: 180, protein: 12 }],
  [/honey/, { calories: 60, protein: 0 }],
];

function likedFoods(profile: PlanProfile): string[] {
  const excluded = exclusionTerms(profile);
  return (profile.favoriteFoods || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .filter((x) => !excluded.some((e) => x.toLowerCase().includes(e)));
}

const LIKED_MAIN: [RegExp, { calories: number; protein: number }][] = [
  [/fish|prawn|shrimp|seafood/, { calories: 220, protein: 28 }],
  [/chicken/, { calories: 220, protein: 30 }],
  [/mutton|lamb|\bmeat\b/, { calories: 280, protein: 26 }],
  [/paneer|tofu|soya|soy/, { calories: 240, protein: 18 }],
  [/\beggs?\b|anda|omelette|omelet/, { calories: 210, protein: 18 }],
  [/rajma|chole|chana|dal|daal|lentil/, { calories: 240, protein: 14 }],
  [/yogurt|yoghurt|curd|dahi/, { calories: 150, protein: 9 }],
  [/milk|doodh|cheese/, { calories: 170, protein: 10 }],
];

/**
 * Options the week can rotate for one slot. Usual cards first.
 * Liked foods join where they fit. Protein foods they love can
 * sit with the usual lunch or dinner base.
 * Empty means the user gave nothing for this slot.
 */
export function usualPlanOptions(profile: PlanProfile, slot: UsualMealSlot): MealChangeOption[] {
  const cards = planCards(profile, slot);
  const options = cards.map((c) => optionFromCard(c, 'usual'));
  for (const food of likedFoods(profile)) {
    const lower = food.toLowerCase();
    const pretty = food.charAt(0).toUpperCase() + food.slice(1);
    if (slot === 'snack' || slot === 'breakfast') {
      const hit = LIKED_SNACK.find(([re]) => re.test(lower));
      if (!hit) continue;
      if (slot === 'breakfast' && /carrot|cucumber|tomato|salad|kahwa|kehwa|tea|chai|coffee|honey/.test(lower)) continue;
      if (options.some((o) => o.name.toLowerCase() === pretty.toLowerCase())) continue;
      options.push({
        name: pretty,
        calories: hit[1].calories,
        protein: hit[1].protein,
        ...macrosFor(hit[1].calories, hit[1].protein),
        description: 'A food you like. Eat the portion shown.',
        source: 'liked',
      });
      continue;
    }
    const hit = LIKED_MAIN.find(([re]) => re.test(lower));
    if (!hit || options.some((o) => o.name.toLowerCase().includes(lower))) continue;
    const base = cards[0] ? structuredCard(cards[0]).base : undefined;
    const baseCalories = base
      ? BASE_CALORIES.find(([re]) => re.test(base.toLowerCase()))?.[1] ?? 250
      : 0;
    const calories = baseCalories + hit[1].calories;
    const protein = hit[1].protein + (base ? 4 : 0);
    options.push({
      name: base ? `${base} + ${lower}` : pretty,
      calories,
      protein,
      ...macrosFor(calories, protein),
      description: base
        ? 'Your usual base with a food you like.'
        : 'A food you like. Eat the portion shown.',
      source: 'liked',
    });
  }
  return options;
}

const INVENTORY_SKIP = /oil|water|spice|masala|salt|garlic|ginger|curry leaves|coriander|filter|pack of|serving pack|protein powder/i;

/** "Paneer (250g)" to "Paneer". Quantities are not food names. */
export function cleanInventoryItem(item: string): string {
  return item
    .replace(/^[^A-Za-z]+/, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+(if non-veg|fresh or frozen|fresh|frozen)$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Change a meal using what is already at home. The usual base stays
 * and the chosen inventory item becomes the side, so home cooking
 * continues with what is in the kitchen.
 */
export function inventoryMealOptions(
  profile: PlanProfile,
  slot: UsualMealSlot,
  inventory: string[],
): MealChangeOption[] {
  const excluded = exclusionTerms(profile);
  const baseCard = planCards(profile, slot)[0];
  const base = baseCard ? structuredCard(baseCard).base : undefined;
  const seen = new Set<string>();
  const options: MealChangeOption[] = [];
  for (const raw of inventory) {
    const item = cleanInventoryItem(raw);
    const lower = item.toLowerCase();
    if (!item || INVENTORY_SKIP.test(lower) || seen.has(lower)) continue;
    if (excluded.some((e) => lower.includes(e))) continue;
    seen.add(lower);
    const side = inferUsualMealStructure(item).side;
    if (slot === 'snack' || !base) {
      const hit = LIKED_SNACK.find(([re]) => re.test(lower));
      const calories = hit ? hit[1].calories : 150;
      const protein = hit ? hit[1].protein : SIDE_ESTIMATE[side].protein;
      options.push({
        name: item, calories, protein, ...macrosFor(calories, protein),
        description: 'From your home inventory.', source: 'inventory',
      });
    } else {
      const baseCalories = BASE_CALORIES.find(([re]) => re.test(base.toLowerCase()))?.[1] ?? 250;
      const sideEst = SIDE_ESTIMATE[side === 'none' ? 'veg' : side];
      const calories = baseCalories + sideEst.calories;
      options.push({
        name: `${base} + ${item.charAt(0).toLowerCase() + item.slice(1)}`,
        calories, protein: sideEst.protein, ...macrosFor(calories, sideEst.protein),
        description: 'Usual base with this from your home inventory.',
        source: 'inventory',
      });
    }
    if (options.length >= 8) break;
  }
  return options;
}

/**
 * The user's own suggestion for one meal. Checked against allergies,
 * foods to avoid and diet. Returns the meal when it is possible, or
 * a plain reason when it is not.
 */
export function ownSuggestionMeal(
  profile: PlanProfile,
  slot: UsualMealSlot,
  text: string,
): { meal: MealChangeOption; possible: true } | { meal: null; possible: false; reason: string } {
  const name = text.trim().replace(/\s+/g, ' ');
  if (!name) return { meal: null, possible: false, reason: 'Write the food first.' };
  const lower = name.toLowerCase();
  const excluded = exclusionTerms(profile);
  const hit = excluded.find((e) => lower.includes(e));
  if (hit) {
    return { meal: null, possible: false, reason: `Not possible. It has ${hit}, which you said to avoid.` };
  }
  const restrictions = (profile.dietaryRestrictions || []).map((r) => r.toLowerCase());
  const side = inferUsualMealStructure(name).side;
  if ((restrictions.includes('vegetarian') || restrictions.includes('vegan')) && (side === 'non-veg' || side === 'egg')) {
    return { meal: null, possible: false, reason: 'Not possible with your diet choice.' };
  }
  if (restrictions.includes('vegan') && side === 'dairy') {
    return { meal: null, possible: false, reason: 'Not possible with your diet choice.' };
  }
  const card = structuredCard({ slot, text: name, source: 'custom', kept: true });
  const est = usualMealEstimate(card);
  return {
    possible: true,
    meal: {
      name: name.charAt(0).toUpperCase() + name.slice(1),
      calories: est.calories,
      protein: est.protein,
      ...macrosFor(est.calories, est.protein),
      description: 'Your own suggestion. Eat the portion shown.',
      source: 'own',
    },
  };
}
