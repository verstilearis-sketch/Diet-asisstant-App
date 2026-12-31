// ── Nutrition & Fitness Calculation Engine ──────────────────────────────────
// Uses Mifflin-St Jeor formula (most accurate for general population)

export type Gender = 'male' | 'female' | 'other';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type PrimaryGoal = 'lose_weight' | 'gain_weight' | 'maintain';
export type SecondaryGoal = 'improve_health' | 'athletic';
export type Goal = PrimaryGoal | SecondaryGoal;

/** Every goal the user picked: one primary plus any secondary goals.
 *  Legacy profiles stored improve_health/athletic as the sole goal;
 *  those keep working as-is. */
export function effectiveGoals(profile: Pick<UserProfile, 'goal' | 'secondaryGoals'>): Goal[] {
  const goals: Goal[] = [profile.goal];
  for (const g of profile.secondaryGoals ?? []) {
    if ((g === 'improve_health' || g === 'athletic') && !goals.includes(g)) goals.push(g);
  }
  return goals;
}
export function hasGoal(profile: Pick<UserProfile, 'goal' | 'secondaryGoals'>, goal: Goal): boolean {
  return effectiveGoals(profile).includes(goal);
}
export type BudgetTier = 'budget' | 'moderate' | 'premium';
export type CuisineMix = 'local' | 'mixed' | 'international';

export type UsualMealSlot = 'breakfast' | 'lunch' | 'snack' | 'dinner';

/**
 * Side-dish category of a usual meal. Cards are generalized on
 * purpose: "Rice + veg side", not a named curry. The main/base is
 * the calorie factor; the side is a category unless the user opts
 * into naming the exact dish in `specific`.
 */
export type UsualMealSide = 'veg' | 'non-veg' | 'dal' | 'egg' | 'dairy' | 'none';

export interface UsualMealCard {
  slot: UsualMealSlot;
  /** Generalized label, e.g. "Rice + non-veg side". */
  text: string;
  source: 'suggested' | 'custom';
  kept: boolean;
  /** User edited a suggested card — region changes must preserve it. */
  edited?: boolean;
  /** Deleted by the user. Kept as a tombstone so suggestions do not return. */
  deleted?: boolean;
  /** Main/base component, e.g. "Rice", "Roti", "Girda / lavasa". */
  base?: string;
  /** Side as a category — exact sabzi usually does not move the plan. */
  side?: UsualMealSide;
  /**
   * Optional exact dish, only if the user chooses to be specific
   * (e.g. "haak", "rajma", "chicken yakhni"). Empty by default;
   * when present it refines the category estimate.
   */
  specific?: string;
}

export interface UserProfile {
  name: string;
  gender: Gender;
  age: number;
  /** Date of birth (YYYY-MM-DD). When set, age is derived from it and
   *  increases automatically on each birthday. */
  dateOfBirth?: string;
  heightCm: number;
  weightKg: number;
  targetWeightKg?: number;
  goal: Goal;
  /** Extra goals that ride along with the primary: health, athletic. */
  secondaryGoals?: SecondaryGoal[];
  /** Legacy field: timeline in weeks. New profiles use timelineMonths. */
  timeline?: number;
  /** Goal timeline in months — the current source of truth. */
  timelineMonths?: number;
  activityLevel: ActivityLevel;
  exerciseType?: string;
  exerciseFrequency?: number; // days/week
  exerciseDuration?: number; // minutes/session
  sleepHours?: number;
  stressLevel?: number; // 1-5
  workType?: 'desk' | 'physical' | 'mixed';
  /** When workType is 'mixed': how the week splits between desk and physical work. */
  workMix?: 'mostly_desk' | 'balanced' | 'mostly_physical';
  /** Structured usual-meal cards from onboarding (kept ones anchor the plan). */
  usualMeals?: UsualMealCard[];
  /** Legacy free-text usual meals — kept in sync with usualMeals. */
  usualBreakfast?: string;
  usualLunch?: string;
  usualDinner?: string;
  /** Favorite foods (comma-separated) and cuisine — the plan leans into these. */
  favoriteFoods?: string;
  favoriteCuisine?: string;
  dietaryRestrictions?: string[];
  allergies?: string[];
  /** Foods the user avoids (comma-separated) — the plan steers clear of these. */
  foodsToAvoid?: string;
  /** Closest body-type figure the user picked (5 options per gender). */
  bodyType?: 'lean' | 'athletic' | 'average' | 'soft' | 'plus';
  /** Detailed body-photo analysis (photo discarded; only this is saved). */
  bodyAnalysis?: import('./body-photo').BodyAnalysis;
  /** Self-reported metabolism speed — nudges TDEE. */
  metabolism?: 'very-slow' | 'slow' | 'average' | 'fast' | 'very-fast';
  /** Compressed profile photo (data URL), stored with the plan. */
  photoUrl?: string;
  location?: string;
  budget?: BudgetTier;       // cost preference for meal planning
  cuisineMix?: CuisineMix;   // how much regional vs international food
  /** Chosen healthy-addition ids from onboarding — the plan leans into them. */
  healthyAdditions?: string[];
  /** Usual water intake in glasses (250 ml) per day, as reported. */
  waterGlassesPerDay?: number;
  /** Water reminder opt-in; absent/disabled means never nag. */
  waterReminder?: import('./water').WaterReminderPref;
  /**
   * Religion, only if the user chose to answer — never inferred.
   * Used only to offer relevant occasions, confirm-first.
   */
  religion?: string;
  /** Confirm-first occasion answers, keyed by occasion instance. */
  occasionResponses?: Record<string, 'yes' | 'no' | 'never'>;
  /** Coarse location + timezone, only with consent. Never precise. */
  coarseLocation?: import('./local-time').CoarseLocation;
  /** Login/logout security log, capped at 50. Deleted with Delete Data. */
  sessionLog?: import('./account-data').SessionRecord[];
  /** Self-reported medical condition ids (optional, skippable). */
  medicalConditions?: string[];
  /** Free-text other conditions the user chose to share. */
  medicalConditionsOther?: string;
  /** User ticked "None of these" on the conditions checklist. */
  medicalNone?: boolean;
  /** User ticked "Not sure" on the conditions checklist. */
  medicalNotSure?: boolean;
  /** Optional lab values the user confirmed; report itself never stored. */
  medicalMarkers?: import('./medical').MedicalMarkers;
  /** Religion step explicitly skipped — a complete answer, stored as such. */
  religionSkipped?: boolean;
  /** Health step answered (swipe deck finished) or explicitly skipped. */
  healthAnswered?: boolean;
  healthSkipped?: boolean;
  /** Diet / allergy questions answered with "none" rather than left blank. */
  dietAnswered?: boolean;
  allergyAnswered?: boolean;
  /** Completion state recorded with the profile (percent, missing, skips). */
  profileCompletion?: import('./profile-completion').ProfileCompletion;
}

export interface Calculations {
  bmi: number;
  bmiCategory: string;
  bmr: number;
  tdee: number;
  dailyCalorieGoal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterLiters: number;
  weeklyWeightChangeKg: number;
}

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export function calculateBMI(weightKg: number, heightCm: number): number {
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

export function getBMICategory(bmi: number): string {
  if (bmi < 18.5) return 'Underweight';
  if (bmi < 25) return 'Normal weight';
  if (bmi < 30) return 'Overweight';
  return 'Obese';
}

export function ageFromDateOfBirth(dob?: string, now = new Date()): number | undefined {
  if (!dob) return undefined;
  const d = new Date(dob + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return undefined;
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
}

/** Age today: from date of birth when known (auto-increases yearly),
 *  else the stored age from older profiles. */
export function effectiveAge(profile: Pick<UserProfile, 'age' | 'dateOfBirth'>): number {
  return ageFromDateOfBirth(profile.dateOfBirth) ?? profile.age;
}

export function calculateBMR(profile: UserProfile): number {
  const { weightKg, heightCm, gender } = profile;
  const age = effectiveAge(profile);
  // Mifflin-St Jeor
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  let mifflin: number;
  if (gender === 'male') mifflin = base + 5;
  else if (gender === 'female') mifflin = base - 161;
  else mifflin = base - 78; // average for 'other'
  // Body-type refinement: the picked figure maps to an estimated body-fat %,
  // giving lean mass for the Katch-McArdle equation — blended 50/50 with
  // Mifflin-St Jeor so neither formula dominates.
  const bf = estimatedBodyFat(profile.bodyType, gender);
  if (bf == null) return Math.round(mifflin);
  const leanMassKg = weightKg * (1 - bf / 100);
  const katch = 370 + 21.6 * leanMassKg;
  return Math.round((mifflin + katch) / 2);
}

/** Estimated body-fat % for each body-type figure, by gender. */
export function estimatedBodyFat(
  bodyType?: UserProfile['bodyType'],
  gender?: UserProfile['gender'],
): number | null {
  if (!bodyType) return null;
  const female = gender === 'female';
  const table: Record<NonNullable<UserProfile['bodyType']>, number> = female
    ? { lean: 20, athletic: 24, average: 29, soft: 35, plus: 40 }
    : { lean: 12, athletic: 16, average: 21, soft: 27, plus: 33 };
  return table[bodyType];
}

/** Self-reported metabolism speed → small TDEE nudge. */
export function metabolismFactor(metabolism?: UserProfile['metabolism']): number {
  switch (metabolism) {
    case 'very-slow': return 0.93;
    case 'slow': return 0.96;
    case 'fast': return 1.04;
    case 'very-fast': return 1.07;
    default: return 1.0; // average or unset
  }
}

export function calculateTDEE(bmr: number, activityLevel: ActivityLevel): number {
  return Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel]);
}

/** Small TDEE nudge from the kind of work someone does — the activity-level
 *  multiplier alone doesn't capture an 8-hour physical shift vs a desk day. */
export function workTypeFactor(workType?: UserProfile['workType'], workMix?: UserProfile['workMix']): number {
  if (workType === 'physical') return 1.06;
  if (workType === 'mixed') {
    if (workMix === 'mostly_desk') return 1.02;
    if (workMix === 'mostly_physical') return 1.05;
    return 1.035; // balanced, or older profiles without a mix set
  }
  return 1.0; // desk (or unset): activity level already covers it
}

// Commonly used unsupervised minimums. Below these, a target needs
// medical supervision, so no goal maths may push under the floor —
// a small sedentary user must never land near 650 kcal/day.
export function calorieFloor(gender?: Gender): number {
  return gender === 'male' ? 1500 : 1200;
}

/** Plausible input ranges, shared by onboarding and tests. */
export const MINIMUM_AGE = 18;

/** Zaiq is adults-only: 18 exactly is allowed, anything under is blocked. */
export function isAdultAge(age: number | undefined): boolean {
  return age != null && Number.isFinite(age) && age >= MINIMUM_AGE;
}

export const PROFILE_RANGES = {
  age: [18, 100],
  heightCm: [120, 230],
  weightKg: [30, 300],
  targetWeightKg: [30, 300],
} as const;

export function validateProfileRanges(
  profile: Partial<Pick<UserProfile, 'age' | 'heightCm' | 'weightKg' | 'targetWeightKg'>>,
): string[] {
  const errors: string[] = [];
  const check = (label: string, v: number | undefined, [lo, hi]: readonly [number, number], unit: string) => {
    if (v == null || !Number.isFinite(v) || v < lo || v > hi) {
      errors.push(`${label} needs to be between ${lo} and ${hi}${unit}.`);
    }
  };
  if (profile.age != null && Number.isFinite(profile.age) && profile.age < MINIMUM_AGE) {
    errors.push('Zaiq is for adults aged 18 and over.');
  } else {
    check('Age', profile.age, PROFILE_RANGES.age, '');
  }
  check('Height', profile.heightCm, PROFILE_RANGES.heightCm, ' cm');
  check('Weight', profile.weightKg, PROFILE_RANGES.weightKg, ' kg');
  if (profile.targetWeightKg != null) {
    check('Target weight', profile.targetWeightKg, PROFILE_RANGES.targetWeightKg, ' kg');
  }
  return errors;
}

export function calculateDailyCalorieGoal(
  tdee: number,
  goal: Goal,
  profile?: Pick<UserProfile, 'weightKg' | 'targetWeightKg' | 'timeline' | 'timelineMonths' | 'gender'>,
): number {
  const floor = calorieFloor(profile?.gender);
  const applyFloor = (target: number) => Math.max(floor, Math.round(target));
  // When the user gave a target weight AND a timeline, the daily
  // deficit/surplus comes from their own pace: kg to change ÷ weeks.
  // 1 kg of body fat ≈ 7,700 kcal. Clamped to safe daily rates so an
  // aggressive timeline can never starve or force-feed anyone.
  // Months are the source of truth; legacy profiles stored weeks.
  const timelineWeeks = profile?.timelineMonths
    ? profile.timelineMonths * 4.345
    : profile?.timeline;
  if (profile?.targetWeightKg != null && timelineWeeks) {
    const kgToChange = profile.weightKg - profile.targetWeightKg; // +ve = lose
    const weeklyKg = kgToChange / Math.max(1, timelineWeeks);
    if (goal === 'lose_weight' && weeklyKg > 0) {
      const deficit = Math.round((weeklyKg * 7700) / 7);
      return applyFloor(tdee - Math.min(750, Math.max(250, deficit)));
    }
    if (goal === 'gain_weight' && weeklyKg < 0) {
      const surplus = Math.round((-weeklyKg * 7700) / 7);
      return applyFloor(tdee + Math.min(500, Math.max(200, surplus)));
    }
  }
  switch (goal) {
    case 'lose_weight': return applyFloor(tdee - 500);   // ~0.5 kg/week loss
    case 'gain_weight': return applyFloor(tdee + 400);   // ~0.4 kg/week gain
    case 'maintain':    return applyFloor(tdee);
    case 'improve_health': return applyFloor(tdee - 100);
    case 'athletic':    return applyFloor(tdee + 200);
    default: return applyFloor(tdee);
  }
}

export function calculateMacros(calories: number, goal: Goal | Goal[], weightKg: number, bodyAnalysis?: UserProfile['bodyAnalysis']): { proteinG: number; carbsG: number; fatG: number } {
  let proteinPct: number, carbsPct: number, fatPct: number;

  const goals = Array.isArray(goal) ? goal : [goal];
  const primary = goals[0];
  switch (primary) {
    case 'lose_weight':
      proteinPct = 0.35; carbsPct = 0.35; fatPct = 0.30; break;
    case 'gain_weight':
    case 'athletic':
      proteinPct = 0.30; carbsPct = 0.45; fatPct = 0.25; break;
    case 'maintain':
    case 'improve_health':
    default:
      proteinPct = 0.25; carbsPct = 0.45; fatPct = 0.30; break;
  }
  // Athletic alongside a primary goal raises protein share; the
  // primary goal still owns the calorie direction.
  if (goals.includes('athletic')) proteinPct = Math.max(proteinPct, 0.30);

  // ISSN-aligned ceiling: meta-analyses (Morton et al. 2018) show no added benefit
  // beyond ~2.2 g/kg/day even in a deficit; excess protein just displaces carbs/fat.
  // Body-photo analysis nudges protein: high muscle to preserve, low muscle
  // to build, central fat for satiety in a deficit. Small, capped nudges —
  // the analysis is a rough visual estimate, never a measurement.
  if (bodyAnalysis?.muscleLevel === 'high') proteinPct += 0.03;
  if (bodyAnalysis?.muscleLevel === 'low') proteinPct += 0.02;
  if (bodyAnalysis?.fatDistribution === 'central') proteinPct += 0.02;
  const proteinG = Math.min(Math.round((calories * proteinPct) / 4), Math.round(2.2 * weightKg));
  const remainingCal = Math.max(0, calories - proteinG * 4);
  const carbShare = carbsPct / (carbsPct + fatPct);
  const carbsG = Math.round((remainingCal * carbShare) / 4);
  const fatG = Math.round((remainingCal * (1 - carbShare)) / 9);

  return { proteinG, carbsG, fatG };
}

export function calculateWater(weightKg: number, activityLevel: ActivityLevel): number {
  const base = weightKg * 0.033;
  const activityBonus = activityLevel === 'very_active' ? 0.7
    : activityLevel === 'active' ? 0.5
    : activityLevel === 'moderate' ? 0.3 : 0;
  return Math.round((base + activityBonus) * 10) / 10;
}

export function computeAll(profile: UserProfile): Calculations {
  const bmi = calculateBMI(profile.weightKg, profile.heightCm);
  const bmiCategory = getBMICategory(bmi);
  const bmr = calculateBMR(profile);
  const tdee = Math.round(
    calculateTDEE(bmr, profile.activityLevel)
    * workTypeFactor(profile.workType, profile.workMix)
    * metabolismFactor(profile.metabolism),
  );
  const dailyCalorieGoal = calculateDailyCalorieGoal(tdee, profile.goal, profile);
  const macros = calculateMacros(dailyCalorieGoal, effectiveGoals(profile), profile.weightKg, profile.bodyAnalysis);
  const waterLiters = calculateWater(profile.weightKg, profile.activityLevel);
  const weeklyWeightChangeKg = Math.round(((dailyCalorieGoal - tdee) * 7) / 7700 * 100) / 100;

  return {
    bmi,
    bmiCategory,
    bmr,
    tdee,
    dailyCalorieGoal,
    ...macros,
    waterLiters,
    weeklyWeightChangeKg,
  };
}

// Calorie equivalence examples
export function getCalorieEquivalences(calories: number): string[] {
  const examples: { cal: number; text: string }[] = [
    { cal: 78,  text: '1 large egg' },
    { cal: 234, text: '3 large eggs' },
    { cal: 160, text: '1 medium avocado' },
    { cal: 105, text: '1 medium banana' },
    { cal: 85,  text: '1 cup cooked oats' },
    { cal: 206, text: '1 cup cooked brown rice' },
    { cal: 120, text: '100g grilled chicken breast' },
    { cal: 240, text: '200g Greek yogurt' },
    { cal: 350, text: '1 slice whole wheat pizza' },
    { cal: 500, text: '1 standard cheeseburger' },
    { cal: 670, text: '1 large chicken shawarma wrap' },
    { cal: 400, text: '2 medium chapati with dal' },
    { cal: 280, text: '1 bowl biryani (small)' },
  ];

  return examples
    .filter(e => Math.abs(e.cal - calories) < calories * 0.5)
    .sort((a, b) => Math.abs(a.cal - calories) - Math.abs(b.cal - calories))
    .slice(0, 4)
    .map(e => `≈ ${e.cal} kcal = ${e.text}`);
}

// Exercise calorie burn context
export function getExerciseEquivalences(deficit: number): string[] {
  if (Math.abs(deficit) < 50) return ['≈ 10 min brisk walk'];
  const abs = Math.abs(deficit);
  const results: string[] = [];
  if (abs > 0) results.push(`≈ ${Math.round(abs / 6)} min of brisk walking`);
  if (abs > 0) results.push(`≈ ${Math.round(abs / 9)} min of running`);
  if (abs > 200) results.push(`≈ ${Math.round(abs / 8)} min of cycling`);
  return results.slice(0, 2);
}
