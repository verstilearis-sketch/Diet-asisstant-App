import { FESTIVALS } from './festivals.ts';

/**
 * Religion-aware occasions, confirm-first.
 *
 * Religion is only ever what the user chose to tell us in
 * onboarding — never inferred from name, location, language or
 * food — and it only gates which occasions are OFFERED. Diet
 * preference stays the user's separate answer, and fasting is
 * always their confirmed choice: the plan adapts only after a
 * "yes", never on a calendar guess.
 *
 * Lunar/moon-sighting dates are labelled "expected" with honest
 * uncertainty; they can shift by a day with local sighting.
 */

export const RELIGIONS = [
  'Hindu', 'Muslim', 'Christian', 'Sikh', 'Jain', 'Buddhist',
  'Other', 'Prefer not to say',
] as const;
export type Religion = (typeof RELIGIONS)[number];

export interface Occasion {
  /** Instance id: festival id + date, so responses are per occasion. */
  instanceId: string;
  festivalId: string;
  name: string;
  type: 'feast' | 'fast';
  date: string; // YYYY-MM-DD
  daysUntil: number;
  /** True when the date can shift (moon sighting / lunar calendar). */
  expected: boolean;
  blurb: string;
  tips: string[];
}

/** Which occasions are offered to whom. 'all' = widely shared. */
const OCCASION_RELIGION: Record<string, string[]> = {
  diwali: ['Hindu', 'Jain', 'Sikh'],
  holi: ['Hindu'],
  dussehra: ['Hindu'],
  'durga-puja': ['Hindu'],
  'ganesh-chaturthi': ['Hindu'],
  janmashtami: ['Hindu'],
  'karva-chauth': ['Hindu'],
  'raksha-bandhan': ['Hindu'],
  onam: ['Hindu', 'Christian', 'Muslim'],
  pongal: ['Hindu'],
  lohri: ['Hindu', 'Sikh'],
  'maha-shivratri': ['Hindu'],
  chhath: ['Hindu'],
  navratri: ['Hindu'],
  teej: ['Hindu'],
  bihu: ['Hindu'],
  'gudi-padwa': ['Hindu'],
  'eid-fitr': ['Muslim'],
  'eid-adha': ['Muslim'],
  ramadan: ['Muslim'],
  'shab-e-barat': ['Muslim'],
  'eid-e-milad': ['Muslim'],
  muharram: ['Muslim'],
  baisakhi: ['Sikh', 'Hindu'],
  gurpurab: ['Sikh'],
  christmas: ['Christian'],
  'new-year': ['all'],
};

/** Moon-sighting / lunar-calendar dates: always "expected". */
const EXPECTED_IDS = new Set([
  'eid-fitr', 'eid-adha', 'ramadan', 'shab-e-barat', 'eid-e-milad',
  'muharram', 'diwali', 'holi', 'navratri', 'karva-chauth',
  'maha-shivratri', 'janmashtami', 'ganesh-chaturthi', 'raksha-bandhan',
  'teej', 'chhath', 'gurpurab', 'gudi-padwa',
]);

const DAY_MS = 86_400_000;
function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / DAY_MS);
}
function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Thanksgiving: fourth Thursday of November (US rule). */
export function thanksgivingDate(year: number): string {
  const nov1 = new Date(Date.UTC(year, 10, 1));
  const firstThursday = 1 + ((4 - nov1.getUTCDay() + 7) % 7);
  return iso(new Date(Date.UTC(year, 10, firstThursday + 21)));
}

/** Easter Sunday (Gregorian computus), Good Friday and Lent start. */
export function easterDate(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(new Date(Date.UTC(year, month - 1, day)));
}

function shiftDays(date: string, days: number): string {
  return iso(new Date((dayNumber(date) + days) * DAY_MS));
}

interface ComputedOccasion {
  id: string; name: string; type: 'feast' | 'fast'; date: string;
  religions: string[]; expected: boolean; blurb: string; tips: string[];
}

function computedOccasions(year: number): ComputedOccasion[] {
  const easter = easterDate(year);
  return [
    {
      id: 'thanksgiving', name: 'Thanksgiving', type: 'feast',
      date: thanksgivingDate(year), religions: ['Christian'], expected: false,
      blurb: 'A gratitude feast — enjoy it, fitted into your day.',
      tips: ['Protein and vegetables first, then the sides you love.', 'One plate, eaten slowly, beats three trips back.'],
    },
    {
      id: 'easter', name: 'Easter', type: 'feast', date: easter,
      religions: ['Christian'], expected: false,
      blurb: 'Easter Sunday — festive meals and chocolate.',
      tips: ['Enjoy the chocolate after a proper meal, not instead of one.'],
    },
    {
      id: 'good-friday', name: 'Good Friday', type: 'fast',
      date: shiftDays(easter, -2), religions: ['Christian'], expected: false,
      blurb: 'A fasting / abstinence day for many Christians.',
      tips: ['If you are fasting, hydrate well and keep the evening meal gentle.'],
    },
    {
      id: 'lent', name: 'Lent begins (Ash Wednesday)', type: 'fast',
      date: shiftDays(easter, -46), religions: ['Christian'], expected: false,
      blurb: 'The Lenten season begins — many people give something up.',
      tips: ['If you are giving something up, tell Zaiq in foods-to-avoid and the plan will respect it.'],
    },
    {
      id: 'mahavir-jayanti', name: 'Mahavir Jayanti', type: 'fast',
      date: `${year}-03-31`, religions: ['Jain'], expected: true,
      blurb: 'Birth of Lord Mahavir — many Jains fast or eat simply.',
      tips: ['Simple, sattvic meals; hydrate through the day.'],
    },
    {
      id: 'paryushana', name: 'Paryushana', type: 'fast',
      date: `${year}-09-05`, religions: ['Jain'], expected: true,
      blurb: 'Days of fasting and reflection in the Jain calendar.',
      tips: ['Eat before sunset if that is your practice; keep meals light and hydrating.'],
    },
    {
      id: 'vesak', name: 'Vesak (Buddha Purnima)', type: 'feast',
      date: `${year}-05-01`, religions: ['Buddhist'], expected: true,
      blurb: 'Buddha’s birthday — many keep the day vegetarian and simple.',
      tips: ['A simple vegetarian plate fits the spirit of the day.'],
    },
  ];
}

/**
 * Upcoming occasions for the user's chosen religion, soonest first.
 * No religion / prefer-not-to-say / other → only shared occasions
 * (New Year), never a guessed faith calendar.
 */
export function upcomingOccasions(
  religion: string | undefined,
  today: string,
  withinDays = 120,
): Occasion[] {
  const year = Number(today.slice(0, 4));
  const offered = (religions: string[]) =>
    religions.includes('all') ||
    (!!religion && religion !== 'Prefer not to say' && religion !== 'Other'
      && religions.includes(religion));

  const fromFestivals: Occasion[] = FESTIVALS
    .filter((f) => offered(OCCASION_RELIGION[f.id] ?? []))
    .map((f) => ({
      instanceId: `${f.id}@${f.defaultDate}`,
      festivalId: f.id,
      name: f.name,
      type: f.type,
      date: f.defaultDate,
      daysUntil: dayNumber(f.defaultDate) - dayNumber(today),
      expected: EXPECTED_IDS.has(f.id),
      blurb: f.blurb,
      tips: f.tips,
    }));

  const computed: Occasion[] = [year, year + 1]
    .flatMap(computedOccasions)
    .filter((c) => offered(c.religions))
    .map((c) => ({
      instanceId: `${c.id}@${c.date}`,
      festivalId: c.id,
      name: c.name,
      type: c.type,
      date: c.date,
      daysUntil: dayNumber(c.date) - dayNumber(today),
      expected: c.expected,
      blurb: c.blurb,
      tips: c.tips,
    }));

  return [...fromFestivals, ...computed]
    .filter((o) => o.daysUntil >= -1 && o.daysUntil <= withinDays)
    .sort((a, b) => a.daysUntil - b.daysUntil);
}

export type OccasionResponse = 'yes' | 'no' | 'never';

/**
 * Confirm-first: ask only when the occasion is today, tomorrow or
 * within a few days, and only until the user answers for that
 * instance. Declining is remembered; nothing adapts without a yes.
 */
export function occasionToConfirm(
  religion: string | undefined,
  today: string,
  responses: Record<string, OccasionResponse> | undefined,
): Occasion | null {
  const soon = upcomingOccasions(religion, today, 3);
  return soon.find((o) => !responses?.[o.instanceId]) ?? null;
}

export function confirmPrompt(occasion: Occasion): string {
  const when = occasion.daysUntil <= 0 ? 'today'
    : occasion.daysUntil === 1 ? 'tomorrow'
    : `in ${occasion.daysUntil} days`;
  const expected = occasion.expected ? ' (expected date — it can shift with moon sighting)' : '';
  return occasion.type === 'fast'
    ? `${occasion.name} is ${when}${expected}. Will you be fasting?`
    : `${occasion.name} is ${when}${expected}. Shall Zaiq plan around it?`;
}

/** Guidance shown only after the user confirms. */
export function occasionGuidance(occasion: Occasion): string[] {
  const safety = occasion.type === 'fast'
    ? [
        'Hydrate well in the hours you eat and drink — water first at iftar / vrat-breaking.',
        'Break the fast gently: dates or fruit, soup, then the main meal.',
        'If you take medication or have a health condition, check with your doctor about fasting — Zaiq cannot judge that for you.',
      ]
    : ['Enjoy the feast — the plan fits around it, not the other way round.'];
  return [...occasion.tips, ...safety];
}
