// Profile completion: what information Zaiq still needs before a
// plan can be called personalized. Optional sections (religion,
// health) count as answered when the user explicitly skips them —
// consent-first means a skip is a complete answer, never a gap we
// nag about. The result is recorded on the profile itself so the
// backend copy, export and dashboard all agree.

import type { UserProfile } from './calculations';

export interface ProfileCompletion {
  percent: number;
  /** Human labels of what is still missing, in ask order. */
  missing: string[];
  /** Optional steps the user chose to skip. */
  skippedSteps: string[];
  updatedAt: string;
  /** Set when a plan was personalized at 100%. */
  personalizedAt?: string;
}

type ProfileLike = Partial<UserProfile>;

interface Check { label: string; done: (p: ProfileLike) => boolean }

const hasText = (v?: string) => !!v?.trim();
const hasList = (v?: unknown[]) => Array.isArray(v) && v.length > 0;

const CHECKS: Check[] = [
  { label: 'Full name', done: (p) => hasText(p.name) },
  { label: 'Gender', done: (p) => !!p.gender },
  { label: 'Date of birth', done: (p) => hasText(p.dateOfBirth) || (typeof p.age === 'number' && p.age >= 18) },
  { label: 'Height', done: (p) => typeof p.heightCm === 'number' && p.heightCm > 0 },
  { label: 'Weight', done: (p) => typeof p.weightKg === 'number' && p.weightKg > 0 },
  { label: 'Goal', done: (p) => !!p.goal },
  { label: 'Activity level', done: (p) => !!p.activityLevel },
  { label: 'Location', done: (p) => hasText(p.location) },
  {
    label: 'Usual meals',
    done: (p) => (p.usualMeals ?? []).some((c) => c.kept)
      || hasText(p.usualBreakfast) || hasText(p.usualLunch) || hasText(p.usualDinner),
  },
  { label: 'Foods you love', done: (p) => hasText(p.favoriteFoods) || hasText(p.favoriteCuisine) },
  {
    label: 'Diet preference',
    done: (p) => hasList(p.dietaryRestrictions) || p.dietAnswered === true,
  },
  {
    label: 'Allergies and foods to avoid',
    done: (p) => hasList(p.allergies) || hasText(p.foodsToAvoid) || p.allergyAnswered === true,
  },
  {
    label: 'Religion',
    done: (p) => hasText(p.religion) || p.religionSkipped === true,
  },
  { label: 'Healthy additions', done: (p) => Array.isArray(p.healthyAdditions) },
  { label: 'Water intake', done: (p) => typeof p.waterGlassesPerDay === 'number' },
  {
    label: 'Health',
    done: (p) => p.healthAnswered === true || p.healthSkipped === true
      || hasList(p.medicalConditions) || p.medicalNone === true
      || p.medicalNotSure === true || hasText(p.medicalConditionsOther),
  },
];

export function profileCompletion(p: ProfileLike): Omit<ProfileCompletion, 'updatedAt' | 'personalizedAt'> {
  const missing = CHECKS.filter((c) => !c.done(p)).map((c) => c.label);
  const skippedSteps: string[] = [
    ...(p.religionSkipped ? ['Religion'] : []),
    ...(p.healthSkipped ? ['Health'] : []),
  ];
  const percent = Math.round(((CHECKS.length - missing.length) / CHECKS.length) * 100);
  return { percent, missing, skippedSteps };
}

/** Stamp the current completion state onto a profile for storage. */
export function withProfileCompletion<T extends ProfileLike>(p: T): T {
  const c = profileCompletion(p);
  return {
    ...p,
    profileCompletion: {
      ...c,
      updatedAt: new Date().toISOString(),
      ...(p.profileCompletion?.personalizedAt
        ? { personalizedAt: p.profileCompletion.personalizedAt }
        : {}),
    },
  };
}

export function canPersonalize(p: ProfileLike): boolean {
  return profileCompletion(p).percent >= 100;
}
