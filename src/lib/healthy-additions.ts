import { effectiveGoals } from './calculations.ts';
import type { Goal, UserProfile } from './calculations.ts';

/**
 * "Healthy additions" — friendly yes/no cards in onboarding, shaped
 * by goal + diet + allergies/avoids. Weight loss leans volume and
 * fibre (salads, fruits, sprouts); weight gain leans calorie- and
 * protein-dense (chicken, paneer, peanut butter, milk); everyone
 * else gets a balanced set. Vegetarians never see chicken or egg,
 * vegans see no dairy or egg, and allergy/avoid terms always win.
 * Copy stays warm and general — no medical claims.
 *
 * Drinks are region-aware: general drinks (milk, green tea, herbal
 * tea, kahwa, coffee, infused water) show everywhere, while local
 * drinks (nun chai in Kashmir, chaas/lassi/masala chai in South
 * Asia, coconut water where coconuts grow, matcha, ayran) only
 * show for a matching selected location and lead the drinks group.
 * Unknown/global location gets the general set only. A drink the
 * user already saved stays honoured by the plan even if their
 * location later changes — explicit choice wins, allergies aside.
 */

export type HealthyAdditionGroup =
  | 'Drinks' | 'Protein' | 'Fibre & volume' | 'Healthy fats' | 'Everyday staples';

export interface HealthyAddition {
  id: string;
  group: HealthyAdditionGroup;
  /** Card question, e.g. "Want to have chicken?" */
  question: string;
  /** One warm line on why it helps, no medical claims. */
  benefit: string;
  kind: 'veg' | 'dairy' | 'egg' | 'meat';
  /** Goals this addition suits best (empty = everyone). */
  goals: Goal[];
  /** Dish-name terms the plan generator boosts when chosen. */
  matchTerms: string[];
  /** Allergy/avoid terms that remove this card. */
  blockedBy: string[];
  /** Cuisine regions this drink belongs to; absent = general, everywhere. */
  regions?: string[];
  /** Finer localities (e.g. 'kashmir') inside a region. */
  localities?: string[];
  /** Regions where a general drink is a local favourite — shown first. */
  priorityRegions?: string[];
}

export const HEALTHY_ADDITIONS: HealthyAddition[] = [
  { id: 'salads', group: 'Fibre & volume', question: 'Want more salads?', benefit: 'Big, crunchy plates that fill you up for very few calories.', kind: 'veg', goals: ['lose_weight', 'improve_health'], matchTerms: ['salad', 'kachumber', 'raita'], blockedBy: [] },
  { id: 'fruits', group: 'Fibre & volume', question: 'Want more fruits?', benefit: 'A sweet, fibre-rich swap for heavier snacks.', kind: 'veg', goals: ['lose_weight', 'improve_health', 'maintain'], matchTerms: ['fruit', 'apple', 'banana', 'orange', 'papaya', 'berries'], blockedBy: [] },
  { id: 'sprouts', group: 'Fibre & volume', question: 'Want sprouts and legumes?', benefit: 'Filling, fibre-rich and easy on the wallet.', kind: 'veg', goals: ['lose_weight', 'improve_health', 'athletic'], matchTerms: ['sprouts', 'chana', 'rajma', 'chole', 'dal', 'lentil'], blockedBy: ['legume'] },
  { id: 'oats', group: 'Everyday staples', question: 'Want oats for breakfast?', benefit: 'A slow, steady start that keeps you full till lunch.', kind: 'veg', goals: ['lose_weight', 'improve_health', 'maintain'], matchTerms: ['oats', 'oatmeal'], blockedBy: [] },
  { id: 'dal', group: 'Protein', question: 'Want more dal and lentils?', benefit: 'Everyday protein and fibre from the home pot.', kind: 'veg', goals: [], matchTerms: ['dal', 'lentil', 'sambar', 'rajma', 'chole'], blockedBy: ['legume', 'lentil'] },
  { id: 'nuts-seeds', group: 'Healthy fats', question: 'Want nuts and seeds?', benefit: 'Small handfuls, lots of staying power.', kind: 'veg', goals: ['gain_weight', 'athletic', 'maintain'], matchTerms: ['nuts', 'almond', 'walnut', 'seeds', 'peanut'], blockedBy: ['nuts', 'nut', 'peanut', 'almond', 'walnut'] },
  { id: 'peanut-butter', group: 'Healthy fats', question: 'Want peanut butter?', benefit: 'An easy, tasty way to add energy to toast and shakes.', kind: 'veg', goals: ['gain_weight', 'athletic'], matchTerms: ['peanut butter', 'peanut'], blockedBy: ['peanut', 'nuts', 'nut'] },
  { id: 'curd', group: 'Protein', question: 'Want curd or yogurt?', benefit: 'Cool, creamy protein that pairs with almost everything.', kind: 'dairy', goals: [], matchTerms: ['curd', 'dahi', 'yogurt', 'raita', 'lassi'], blockedBy: ['dairy', 'milk', 'curd', 'yogurt', 'lactose'] },
  { id: 'paneer', group: 'Protein', question: 'Want to eat paneer?', benefit: 'Satisfying protein for curries, wraps and grills.', kind: 'dairy', goals: ['gain_weight', 'athletic', 'maintain'], matchTerms: ['paneer', 'chaman'], blockedBy: ['dairy', 'milk', 'paneer', 'lactose'] },
  { id: 'milk', group: 'Drinks', question: 'Want a glass of milk a day?', benefit: 'Simple extra energy and protein, morning or night.', kind: 'dairy', goals: ['gain_weight', 'athletic'], matchTerms: ['milk', 'doodh', 'shake', 'smoothie'], blockedBy: ['dairy', 'milk', 'lactose'] },
  { id: 'eggs', group: 'Protein', question: 'Want eggs in your week?', benefit: 'Quick, affordable protein any time of day.', kind: 'egg', goals: ['gain_weight', 'athletic', 'maintain', 'lose_weight'], matchTerms: ['egg', 'anda', 'omelette'], blockedBy: ['egg', 'eggs'] },
  { id: 'chicken', group: 'Protein', question: 'Want to have chicken?', benefit: 'Lean, filling protein that fits most home cooking.', kind: 'meat', goals: ['gain_weight', 'athletic', 'lose_weight'], matchTerms: ['chicken'], blockedBy: ['chicken', 'meat', 'non-veg', 'non veg'] },
  { id: 'green-tea', group: 'Drinks', question: 'Want green tea?', benefit: 'A light, unsweetened pause between meals. Keep caffeine earlier in the day so sleep stays easy.', kind: 'veg', goals: ['lose_weight', 'improve_health'], matchTerms: ['green tea'], blockedBy: ['caffeine', 'tea'] },
  { id: 'coffee', group: 'Drinks', question: 'Want coffee, kept sensible?', benefit: 'Enjoy it in the morning or early afternoon; late-evening caffeine can disturb sleep, and sugary versions add up fast.', kind: 'veg', goals: ['athletic', 'maintain'], matchTerms: ['coffee', 'filter coffee'], blockedBy: ['caffeine', 'coffee'] },
  { id: 'kahwa', group: 'Drinks', question: 'Want kahwa?', benefit: 'Warm saffron tea, lovely after meals — go easy on added sugar.', kind: 'veg', goals: ['improve_health', 'maintain', 'lose_weight'], matchTerms: ['kahwa', 'kehwa'], blockedBy: ['caffeine', 'tea'], priorityRegions: ['kashmir', 'north-india', 'pakistan'] },
  { id: 'nun-chai', group: 'Drinks', question: 'Want nun chai?', benefit: 'The Kashmiri salt tea ritual, kept in your plan — watch the salt and butter if you have it daily.', kind: 'dairy', goals: ['maintain', 'gain_weight'], matchTerms: ['nun chai', 'noon chai'], blockedBy: ['dairy', 'milk', 'lactose', 'caffeine', 'tea'], localities: ['kashmir'] },
  { id: 'herbal-tea', group: 'Drinks', question: 'Want herbal teas?', benefit: 'Caffeine-free warmth for the evening wind-down.', kind: 'veg', goals: ['improve_health', 'lose_weight', 'maintain'], matchTerms: ['herbal tea', 'chamomile', 'mint tea'], blockedBy: ['tea'] },
  { id: 'infused-water', group: 'Drinks', question: 'Want infused water?', benefit: 'Mint, lemon or cucumber in the bottle makes plain water easier to finish.', kind: 'veg', goals: ['lose_weight', 'improve_health'], matchTerms: ['infused water', 'lemon water'], blockedBy: [] },
  { id: 'chaas', group: 'Drinks', question: 'Want buttermilk / chaas?', benefit: 'Cool, light and salty-sour — a classic with lunch.', kind: 'dairy', goals: ['lose_weight', 'improve_health', 'maintain'], matchTerms: ['chaas', 'buttermilk'], blockedBy: ['dairy', 'milk', 'lactose'], regions: ['north-india', 'west-india', 'south-india', 'east-india', 'pakistan', 'bangladesh', 'nepal'] },
  { id: 'coconut-water', group: 'Drinks', question: 'Want coconut water?', benefit: 'Naturally sweet hydration, great after a walk or workout.', kind: 'veg', goals: ['athletic', 'improve_health'], matchTerms: ['coconut water'], blockedBy: ['coconut'], regions: ['south-india', 'west-india', 'east-india', 'sri-lanka', 'thailand', 'vietnam', 'indonesia', 'malaysia-singapore', 'philippines', 'brazil'] },
  { id: 'masala-chai', group: 'Drinks', question: 'Want masala chai, kept sensible?', benefit: 'The everyday spiced cup — go easy on sugar, and keep caffeine earlier in the day so sleep stays easy.', kind: 'dairy', goals: ['maintain', 'improve_health'], matchTerms: ['masala chai', 'chai'], blockedBy: ['dairy', 'milk', 'lactose', 'caffeine', 'tea'], regions: ['north-india', 'west-india', 'south-india', 'east-india', 'pakistan', 'bangladesh', 'nepal'] },
  { id: 'lassi', group: 'Drinks', question: 'Want lassi?', benefit: 'Thick, cool and filling — salted keeps it light, sweet counts more like dessert.', kind: 'dairy', goals: ['gain_weight', 'maintain', 'athletic'], matchTerms: ['lassi'], blockedBy: ['dairy', 'milk', 'lactose'], regions: ['north-india', 'west-india', 'pakistan'] },
  { id: 'matcha', group: 'Drinks', question: 'Want matcha?', benefit: 'Whisked green tea, unsweetened — caffeine included, so earlier in the day suits sleep better.', kind: 'veg', goals: ['improve_health', 'lose_weight'], matchTerms: ['matcha'], blockedBy: ['caffeine', 'tea'], regions: ['japan'] },
  { id: 'ayran', group: 'Drinks', question: 'Want ayran / doogh?', benefit: 'Salty, frothy yogurt drink that loves grilled food and hot afternoons.', kind: 'dairy', goals: ['improve_health', 'maintain', 'lose_weight'], matchTerms: ['ayran', 'doogh'], blockedBy: ['dairy', 'milk', 'lactose'], regions: ['turkey', 'levant', 'gulf', 'iran'] },
  { id: 'soups', group: 'Fibre & volume', question: 'Want soups to start meals?', benefit: 'A warm bowl first takes the edge off hunger, gently.', kind: 'veg', goals: ['lose_weight', 'improve_health'], matchTerms: ['soup', 'shorba'], blockedBy: [] },
  { id: 'seeds', group: 'Healthy fats', question: 'Want seeds on salads and curd?', benefit: 'Flax, chia or pumpkin seeds — tiny spoonfuls, real staying power.', kind: 'veg', goals: ['improve_health', 'maintain', 'gain_weight'], matchTerms: ['seeds', 'flax', 'chia'], blockedBy: ['seeds', 'seed'] },
  { id: 'fish', group: 'Protein', question: 'Want fish in your week?', benefit: 'Light protein that grills and curries beautifully.', kind: 'meat', goals: ['athletic', 'lose_weight', 'improve_health'], matchTerms: ['fish'], blockedBy: ['fish', 'meat', 'non-veg', 'non veg', 'seafood'] },
  { id: 'soy', group: 'Protein', question: 'Want soy / tofu?', benefit: 'Affordable plant protein for curries and stir-fries.', kind: 'veg', goals: ['gain_weight', 'athletic', 'lose_weight'], matchTerms: ['soy', 'tofu', 'soya'], blockedBy: ['soy', 'soya'] },
];

type AdditionProfile = Pick<
  UserProfile, 'goal' | 'secondaryGoals' | 'dietaryRestrictions' | 'allergies' | 'foodsToAvoid' | 'location'
>;

function dietFlags(profile: AdditionProfile): { vegetarian: boolean; vegan: boolean } {
  const diet = (profile.dietaryRestrictions ?? []).join(' ').toLowerCase();
  const vegan = /vegan/.test(diet);
  return { vegan, vegetarian: vegan || /vegetarian|jain/.test(diet) };
}

function blockedTerms(profile: AdditionProfile): string[] {
  return [
    ...(profile.foodsToAvoid || '').split(','),
    ...(profile.allergies || []),
  ].map((x) => x.trim().toLowerCase()).filter(Boolean);
}

/** Lightweight location → drink region (full engine stays lazy). */
export function drinkRegionForLocation(location?: string): { region: string; locality?: string } {
  const loc = (location || '').toLowerCase();
  if (!loc.trim()) return { region: 'global' };
  if (/kashmir|srinagar|anantnag|baramulla|kupwara|pulwama|ganderbal|bandipora|shopian|kulgam/.test(loc))
    return { region: 'north-india', locality: 'kashmir' };
  const rules: [RegExp, string][] = [
    [/chennai|tamil|kerala|bangalore|bengaluru|karnataka|andhra|telangana|hyderabad|kochi|mysore|mysuru|puducherry/, 'south-india'],
    [/mumbai|maharashtra|goa|gujarat|pune|surat|ahmedabad|nashik/, 'west-india'],
    [/kolkata|bengal|odisha|bihar|jharkhand|assam|guwahati|bhubaneswar|patna|ranchi|meghalaya|manipur|mizoram|nagaland|tripura|sikkim/, 'east-india'],
    [/pakistan|karachi|lahore|islamabad|rawalpindi|faisalabad|peshawar|multan/, 'pakistan'],
    [/bangladesh|dhaka|chattogram|chittagong|khulna|sylhet/, 'bangladesh'],
    [/nepal|kathmandu|pokhara/, 'nepal'],
    [/sri lanka|srilanka|colombo|kandy/, 'sri-lanka'],
    [/saudi|riyadh|jeddah|uae|emirates|dubai|abu dhabi|sharjah|qatar|doha|kuwait|oman|muscat|bahrain|gulf/, 'gulf'],
    [/iran|tehran|isfahan|shiraz/, 'iran'],
    [/turkey|türkiye|istanbul|ankara|izmir/, 'turkey'],
    [/egypt|cairo|alexandria/, 'egypt'],
    [/lebanon|beirut|jordan|amman|syria|damascus|palestine/, 'levant'],
    [/japan|tokyo|osaka|kyoto|nagoya|fukuoka/, 'japan'],
    [/korea|seoul|busan/, 'korea'],
    [/taiwan|taipei/, 'taiwan'],
    [/china|beijing|shanghai|guangzhou|shenzhen|chengdu/, 'china'],
    [/thailand|bangkok|chiang mai|phuket/, 'thailand'],
    [/vietnam|hanoi|ho chi minh|da nang/, 'vietnam'],
    [/indonesia|jakarta|bali|surabaya/, 'indonesia'],
    [/malaysia|kuala lumpur|singapore|penang/, 'malaysia-singapore'],
    [/philippines|manila|cebu|davao/, 'philippines'],
    [/brazil|sao paulo|são paulo|rio de janeiro/, 'brazil'],
    [/india|delhi|punjab|haryana|uttar pradesh|rajasthan|himachal|chandigarh|lucknow|jaipur|amritsar|madhya pradesh|chhattisgarh|bhopal|indore|nagpur|jammu|ladakh|leh|uttarakhand/, 'north-india'],
  ];
  for (const [re, region] of rules) if (re.test(loc)) return { region };
  return { region: 'global' };
}

function regionMatches(addition: HealthyAddition, profile: AdditionProfile): boolean {
  if (!addition.regions && !addition.localities) return true;
  const { region, locality } = drinkRegionForLocation(profile.location);
  if (addition.localities) return !!locality && addition.localities.includes(locality);
  return addition.regions!.includes(region);
}

function isRegionalDrink(addition: HealthyAddition, profile: AdditionProfile): boolean {
  if (addition.regions || addition.localities) return regionMatches(addition, profile);
  const { region, locality } = drinkRegionForLocation(profile.location);
  return !!addition.priorityRegions?.some((r) => r === region || r === locality);
}

function isAllowed(
  addition: HealthyAddition,
  profile: AdditionProfile,
  opts: { ignoreRegion?: boolean } = {},
): boolean {
  if (!opts.ignoreRegion && !regionMatches(addition, profile)) return false;
  const { vegetarian, vegan } = dietFlags(profile);
  if (vegetarian && (addition.kind === 'meat' || addition.kind === 'egg')) return false;
  if (vegan && addition.kind === 'dairy') return false;
  const blocked = blockedTerms(profile);
  return !addition.blockedBy.some((b) => blocked.some((x) => x.includes(b) || b.includes(x)));
}

/**
 * Cards to show, best fits first. Goal-matching additions lead;
 * general ones follow. Capped so onboarding stays a quick yes/no
 * pass, not a catalogue.
 */
export function suggestHealthyAdditions(
  profile: AdditionProfile,
  limit = 6,
): HealthyAddition[] {
  const allowed = HEALTHY_ADDITIONS.filter((a) => isAllowed(a, profile));
  const score = (a: HealthyAddition) =>
    (a.goals.some((g) => effectiveGoals(profile).includes(g)) ? 0 : a.goals.length === 0 ? 1 : 2)
    - (a.group === 'Drinks' && isRegionalDrink(a, profile) ? 0.5 : 0);
  return [...allowed].sort((a, b) => score(a) - score(b)).slice(0, limit);
}

/** All allowed additions grouped for progressive disclosure. */
export function groupedHealthyAdditions(
  profile: AdditionProfile,
): { group: HealthyAdditionGroup; additions: HealthyAddition[]; relevant: boolean }[] {
  const order: HealthyAdditionGroup[] = [
    'Drinks', 'Protein', 'Fibre & volume', 'Healthy fats', 'Everyday staples',
  ];
  const allowed = HEALTHY_ADDITIONS.filter((a) => isAllowed(a, profile));
  return order
    .map((group) => {
      const additions = allowed
        .filter((a) => a.group === group)
        .sort((a, b) =>
          Number(isRegionalDrink(b, profile)) - Number(isRegionalDrink(a, profile)));
      return {
        group,
        additions,
        relevant: additions.some(
          (a) => a.goals.some((g) => effectiveGoals(profile).includes(g)) || a.goals.length === 0,
        ),
      };
    })
    .filter((g) => g.additions.length > 0);
}

/** Sensible defaults: goal-matching cards start on. */
export function defaultHealthyAdditionIds(profile: AdditionProfile): string[] {
  return suggestHealthyAdditions(profile)
    .filter((a) => a.goals.some((g) => effectiveGoals(profile).includes(g)) || a.goals.length === 0)
    .map((a) => a.id);
}

/**
 * Chosen additions actually steer the plan: a dish matching a chosen
 * addition earns a boost. Diet/allergy/avoid rules are re-checked
 * here, so a stale selection can never override them.
 */
export function healthyAdditionBoost(
  profile: AdditionProfile & Pick<UserProfile, 'healthyAdditions'>,
  dishNameAndDescription: string,
): number {
  const chosen = new Set(profile.healthyAdditions ?? []);
  if (!chosen.size) return 0;
  const dish = dishNameAndDescription.toLowerCase();
  for (const addition of HEALTHY_ADDITIONS) {
    if (!chosen.has(addition.id) || !isAllowed(addition, profile, { ignoreRegion: true })) continue;
    if (addition.matchTerms.some((t) => dish.includes(t))) return 0.25;
  }
  return 0;
}
