import type { UsualMealCard, UsualMealSlot, UserProfile } from './calculations';

/**
 * "What people usually eat near you" suggestions for onboarding step 4.
 *
 * Sourcing, honestly: these are curated from Zaiq's own regional meal
 * database and common home food in each region — not scraped from the
 * web. If live web grounding is ever wanted, it needs a proper search
 * API with per-region caching and cited sources, not scraping.
 */

export const USUAL_SLOTS: { slot: UsualMealSlot; label: string }[] = [
  { slot: 'breakfast', label: 'Usual breakfast' },
  { slot: 'lunch', label: 'Usual lunch' },
  { slot: 'snack', label: 'Usual snack' },
  { slot: 'dinner', label: 'Usual dinner' },
];

type Suggestions = Record<UsualMealSlot, string[]>;

const SUGGESTIONS: Record<string, Suggestions> = {
  kashmir: {
    breakfast: ['Nun chai with girda or lavasa', 'Harissa in winter', 'Anda curry with girda', 'Doodh with kulcha or roth'],
    lunch: ['Rice with haak and dal', 'Razmah with rice', 'Dum aloo with rice', 'Gogji nadru with rice'],
    snack: ['Kehwa with walnuts', 'Fruit chaat', 'Roasted makhana', 'Sheermal with chai'],
    dinner: ['Rice with yakhni', 'Rogan josh with rice', 'Chaman qaliya with rice', 'Dal with girda'],
  },
  'north-india': {
    breakfast: ['Aloo paratha with dahi', 'Poha with peanuts', 'Moong dal chilla', 'Bread omelette with chai'],
    lunch: ['Dal, sabzi, roti and rice', 'Rajma chawal', 'Chole with rice', 'Khichdi with dahi'],
    snack: ['Roasted chana', 'Masala chai with biscuits', 'Fruit bowl', 'Sprouts chaat'],
    dinner: ['Roti with seasonal sabzi', 'Dal tadka with jeera rice', 'Paneer sabzi with roti', 'Vegetable khichdi'],
  },
  'south-india': {
    breakfast: ['Idli with sambar and chutney', 'Masala dosa', 'Upma with coconut chutney', 'Pongal with sambar'],
    lunch: ['Rice, sambar, rasam and poriyal', 'Curd rice with pickle', 'Lemon rice with appalam', 'Bisi bele bath'],
    snack: ['Filter coffee with murukku', 'Masala sundal', 'Banana with nuts', 'Rava kesari'],
    dinner: ['Dosa with chutney', 'Chapati with kurma', 'Rice with dal and sabzi', 'Idiyappam with stew'],
  },
  'west-india': {
    breakfast: ['Kanda poha', 'Dhokla with chutney', 'Thepla with dahi', 'Upma with chai'],
    lunch: ['Dal, sabzi, roti and rice', 'Pithla bhakri', 'Gujarati thali', 'Usal pav'],
    snack: ['Roasted makhana', 'Bhel puri', 'Masala chai with khakhra', 'Fruit chaat'],
    dinner: ['Bhakri with sabzi', 'Khichdi with kadhi', 'Roti with dal and sabzi', 'Pav bhaji'],
  },
  'east-india': {
    breakfast: ['Luchi with aloo dum', 'Chire doi (poha with curd)', 'Paratha with sabzi', 'Idli with sambar'],
    lunch: ['Rice, dal, sabzi and fish curry', 'Khichuri with beguni', 'Rice with aloo posto', 'Dalma with rice'],
    snack: ['Jhal muri', 'Roasted chana', 'Tea with biscuits', 'Ghugni chaat'],
    dinner: ['Roti with sabzi', 'Rice with dal and bhaja', 'Chicken curry with rice', 'Khichdi'],
  },
  pakistan: {
    breakfast: ['Paratha with omelette and chai', 'Halwa puri on weekends', 'Anda paratha', 'Dahi with paratha'],
    lunch: ['Daal with roti and salad', 'Chicken karahi with naan', 'Biryani', 'Sabzi with roti'],
    snack: ['Chai with biscuits', 'Roasted chana', 'Fruit chaat', 'Dahi bhallay'],
    dinner: ['Roti with daal', 'Chicken curry with roti', 'Pulao with raita', 'Sabzi with roti'],
  },
  bangladesh: {
    breakfast: ['Ruti with sabzi and egg', 'Paratha with dal', 'Khichuri', 'Chira doi'],
    lunch: ['Rice, dal, sabzi and fish', 'Bhorta with rice', 'Chicken curry with rice', 'Khichuri with egg'],
    snack: ['Cha with biscuits', 'Muri makha', 'Fruit', 'Singara'],
    dinner: ['Rice with dal and sabzi', 'Ruti with chicken curry', 'Fish curry with rice', 'Khichuri'],
  },
  gulf: {
    breakfast: ['Foul with khubz', 'Shakshuka with bread', 'Labneh with olive oil and bread', 'Dates with laban'],
    lunch: ['Chicken kabsa', 'Grilled fish with rice', 'Shawarma plate', 'Lentil soup with salad'],
    snack: ['Dates with Arabic coffee', 'Mixed nuts', 'Fruit bowl', 'Hummus with pita'],
    dinner: ['Grilled chicken with salad', 'Soup with bread', 'Rice with grilled fish', 'Fattoush with labneh'],
  },
  global: {
    breakfast: ['Eggs with toast', 'Oats with milk and fruit', 'Yogurt with fruit', 'Bread with peanut butter'],
    lunch: ['Rice with dal or beans', 'Chicken with vegetables', 'Pasta with vegetables', 'Sandwich with salad'],
    snack: ['Fruit', 'A handful of nuts', 'Yogurt', 'Tea or coffee with biscuits'],
    dinner: ['Grilled protein with vegetables', 'Soup with bread', 'Rice with curry', 'Stir-fry with rice'],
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
    set[slot].map((text) => ({ slot, text, source: 'suggested' as const, kept: true })),
  );
}

/**
 * Region changed: refresh untouched suggestions, but never silently
 * delete cards the user added or edited themselves.
 */
export function mergeUsualMealSuggestions(
  existing: UsualMealCard[] | undefined,
  location?: string,
): UsualMealCard[] {
  const mine = (existing ?? []).filter((c) => c.source === 'custom' || c.edited);
  const fresh = suggestUsualMeals(location).filter(
    (c) => !mine.some((m) => m.slot === c.slot && m.text.toLowerCase() === c.text.toLowerCase()),
  );
  return [...fresh, ...mine];
}

/** Kept card texts for one slot, with avoid/allergy exclusions applied. */
export function usualMealAnchors(
  profile: Pick<UserProfile, 'usualMeals' | 'foodsToAvoid' | 'allergies'>,
  slot: UsualMealSlot,
): string[] {
  const excluded = [
    ...(profile.foodsToAvoid || '').split(','),
    ...(profile.allergies || []),
  ].map((x) => x.trim().toLowerCase()).filter(Boolean);
  return (profile.usualMeals ?? [])
    .filter((c) => c.slot === slot && c.kept && c.text.trim())
    .map((c) => c.text.trim())
    .filter((text) => !excluded.some((x) => text.toLowerCase().includes(x)));
}

/** Legacy string fields stay in sync so old readers keep working. */
export function usualMealsToLegacy(cards: UsualMealCard[] | undefined): {
  usualBreakfast?: string; usualLunch?: string; usualDinner?: string;
} {
  const join = (slot: UsualMealSlot) => {
    const texts = (cards ?? []).filter((c) => c.slot === slot && c.kept && c.text.trim()).map((c) => c.text.trim());
    return texts.length ? texts.join(', ') : undefined;
  };
  return {
    usualBreakfast: join('breakfast'),
    usualLunch: join('lunch'),
    usualDinner: join('dinner'),
  };
}
