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

    // ── Hindu (beyond festivals.ts) ──
    { id: 'makar-sankranti', name: 'Makar Sankranti', type: 'feast', date: `${year}-01-14`, religions: ['Hindu'], expected: false,
      blurb: 'Harvest festival — til-gud sweets and khichdi.', tips: ['Til-gud is energy-dense; enjoy a small portion after a proper meal.'] },
    { id: 'basant-panchami', name: 'Basant Panchami', type: 'feast', date: `${year}-02-03`, religions: ['Hindu'], expected: true,
      blurb: 'Spring and learning — yellow foods and sweets.', tips: ['Balance festive sweets with a protein-rich main meal.'] },
    { id: 'ram-navami', name: 'Ram Navami', type: 'fast', date: `${year}-04-06`, religions: ['Hindu'], expected: true,
      blurb: 'Birth of Lord Ram — many keep a vrat.', tips: ['If fasting: fruit, milk/curd if you take it, and sabudana or kuttu preparations; hydrate well.'] },
    { id: 'akshaya-tritiya', name: 'Akshaya Tritiya', type: 'feast', date: `${year}-04-30`, religions: ['Hindu', 'Jain'], expected: true,
      blurb: 'An auspicious day of new beginnings and festive food.', tips: ['Enjoy the festive meal; keep portions gentle.'] },
    { id: 'guru-purnima', name: 'Guru Purnima', type: 'fast', date: `${year}-07-10`, religions: ['Hindu', 'Buddhist', 'Jain'], expected: true,
      blurb: 'Honouring teachers — many eat simply or fast.', tips: ['A simple sattvic plate fits the day.'] },
    { id: 'nag-panchami', name: 'Nag Panchami', type: 'feast', date: `${year}-07-29`, religions: ['Hindu'], expected: true,
      blurb: 'Festival honouring snakes, with milk offerings and festive food.', tips: ['Enjoy festive food in moderation alongside your usual meals.'] },
    { id: 'hartalika-teej', name: 'Hartalika Teej', type: 'fast', date: `${year}-08-26`, religions: ['Hindu'], expected: true,
      blurb: 'A fasting day observed by many women.', tips: ['If fasting: hydrate in eating hours and break the fast gently.'] },
    { id: 'pitru-paksha', name: 'Pitru Paksha begins', type: 'fast', date: `${year}-09-07`, religions: ['Hindu'], expected: true,
      blurb: 'Fortnight honouring ancestors — many eat simply and vegetarian.', tips: ['Simple vegetarian meals; avoid onion-garlic if that is your practice — tell Zaiq in foods-to-avoid.'] },
    { id: 'dhanteras', name: 'Dhanteras', type: 'feast', date: `${year}-10-18`, religions: ['Hindu', 'Jain'], expected: true,
      blurb: 'Diwali season begins — sweets and festive snacks.', tips: ['Sweets after meals, not instead of them, keeps the day balanced.'] },
    { id: 'bhai-dooj', name: 'Bhai Dooj', type: 'feast', date: `${year}-10-23`, religions: ['Hindu'], expected: true,
      blurb: 'Celebrating siblings, with festive meals and sweets.', tips: ['Enjoy the family meal; a walk after helps.'] },
    // ── Sikh ──
    { id: 'guru-gobind-gurpurab', name: 'Guru Gobind Singh Gurpurab', type: 'feast', date: `${year}-01-06`, religions: ['Sikh'], expected: true,
      blurb: 'Birth of Guru Gobind Singh — langar and kirtan.', tips: ['Langar is wholesome; take portions that fit your day.'] },
    { id: 'hola-mohalla', name: 'Hola Mohalla', type: 'feast', date: `${year}-03-15`, religions: ['Sikh'], expected: true,
      blurb: 'Sikh festival of martial arts and community food.', tips: ['Fuel well if you are active in the celebrations; hydrate.'] },
    { id: 'guru-nanak-gurpurab', name: 'Guru Nanak Gurpurab', type: 'feast', date: `${year}-11-05`, religions: ['Sikh'], expected: true,
      blurb: 'Birth of Guru Nanak — langar, kirtan and community meals.', tips: ['Enjoy langar; dal, roti and sabzi make a balanced plate.'] },
    { id: 'bandi-chhor', name: 'Bandi Chhor Divas', type: 'feast', date: `${year}-10-21`, religions: ['Sikh'], expected: true,
      blurb: 'Celebrated alongside Diwali — sweets and festive food.', tips: ['Festive sweets in small portions after a proper meal.'] },
    { id: 'martyrdom-guru-tegh', name: 'Shaheedi Guru Tegh Bahadur', type: 'fast', date: `${year}-11-24`, religions: ['Sikh'], expected: true,
      blurb: 'A solemn day of remembrance — many eat simply.', tips: ['Simple meals fit the spirit of the day.'] },
    // ── Christian (beyond computed Easter cycle) ──
    { id: 'palm-sunday', name: 'Palm Sunday', type: 'feast', date: shiftDays(easter, -7), religions: ['Christian'], expected: false,
      blurb: 'Beginning of Holy Week.', tips: ['Keep meals balanced through Holy Week.'] },
    { id: 'pentecost', name: 'Pentecost', type: 'feast', date: shiftDays(easter, 49), religions: ['Christian'], expected: false,
      blurb: 'Feast of Pentecost — festive meals.', tips: ['Enjoy the feast fitted into your day.'] },
    { id: 'advent', name: 'Advent begins', type: 'fast', date: `${year}-11-30`, religions: ['Christian'], expected: true,
      blurb: 'Season of preparation before Christmas — some fast or abstain.', tips: ['If you are abstaining from something, add it to foods-to-avoid and Zaiq will respect it.'] },
    { id: 'christmas-eve', name: 'Christmas Eve', type: 'feast', date: `${year}-12-24`, religions: ['Christian'], expected: false,
      blurb: 'Christmas Eve dinner and celebrations.', tips: ['Protein and vegetables first, then the festive dishes you love.'] },
    { id: 'all-saints', name: "All Saints' Day", type: 'feast', date: `${year}-11-01`, religions: ['Christian'], expected: false,
      blurb: 'Honouring saints, with family meals in many traditions.', tips: ['A balanced family meal fits the day.'] },
    // ── Jain ──
    { id: 'samvatsari', name: 'Samvatsari', type: 'fast', date: `${year}-09-12`, religions: ['Jain'], expected: true,
      blurb: 'The most important day of Paryushana — fasting and forgiveness.', tips: ['If fasting: hydrate in permitted hours and break the fast gently.'] },
    { id: 'mahavir-nirvana', name: 'Mahavir Nirvana (Jain Diwali)', type: 'feast', date: `${year}-10-21`, religions: ['Jain'], expected: true,
      blurb: 'Mahavir attained nirvana — celebrated at Diwali.', tips: ['Festive sweets in moderation; simple Jain meals otherwise.'] },
    { id: 'ayambil-oli', name: 'Ayambil Oli begins', type: 'fast', date: `${year}-03-27`, religions: ['Jain'], expected: true,
      blurb: 'Nine days of simple, one-meal-a-day Ayambil fasting.', tips: ['One simple meal; hydrate well and keep it nourishing.'] },
    // ── Buddhist ──
    { id: 'losar', name: 'Losar (Tibetan New Year)', type: 'feast', date: `${year}-02-28`, religions: ['Buddhist'], expected: true,
      blurb: 'Tibetan New Year — festive foods like khapse and momos.', tips: ['Enjoy festive food; balance with vegetables and soup.'] },
    { id: 'asalha', name: 'Asalha Puja (Dharma Day)', type: 'fast', date: `${year}-07-10`, religions: ['Buddhist'], expected: true,
      blurb: 'The Buddha’s first sermon — many keep the day simple/vegetarian.', tips: ['A simple vegetarian plate fits the day.'] },
    { id: 'magha-puja', name: 'Magha Puja', type: 'fast', date: `${year}-02-12`, religions: ['Buddhist'], expected: true,
      blurb: 'Commemorating the Buddha’s teaching — simple observance.', tips: ['Eat simply and mindfully.'] },
    { id: 'kathina', name: 'Kathina', type: 'feast', date: `${year}-10-15`, religions: ['Buddhist'], expected: true,
      blurb: 'Robe-offering festival with community food.', tips: ['Enjoy community meals in balanced portions.'] },
    // ── Muslim (beyond festivals.ts) ──
    { id: 'laylat-al-qadr', name: 'Laylat al-Qadr (expected)', type: 'fast', date: `${year}-03-26`, religions: ['Muslim'], expected: true,
      blurb: 'The Night of Decree in the last ten nights of Ramadan.', tips: ['Hydrate well at iftar and sehri; keep sehri protein-rich.'] },
    { id: 'ashura', name: 'Ashura', type: 'fast', date: `${year}-07-05`, religions: ['Muslim'], expected: true,
      blurb: '10th Muharram — many observe a voluntary fast.', tips: ['If fasting: hydrate at iftar and break the fast gently.'] },
    { id: 'arafah', name: 'Day of Arafah', type: 'fast', date: `${year}-06-05`, religions: ['Muslim'], expected: true,
      blurb: '9th Dhul Hijjah — many observe a voluntary fast.', tips: ['If fasting: protein-rich sehri, water first at iftar.'] },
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
    .map((f) => {
      // Festival dates are seeded for one year; roll past dates to the
      // next year (labelled expected) so occasions never vanish.
      let date = f.defaultDate;
      while (dayNumber(date) < dayNumber(today) - 1) {
        date = `${Number(date.slice(0, 4)) + 1}${date.slice(4)}`;
      }
      return {
      instanceId: `${f.id}@${date}`,
      festivalId: f.id,
      name: f.name,
      type: f.type,
      date,
      daysUntil: dayNumber(date) - dayNumber(today),
      expected: EXPECTED_IDS.has(f.id) || date !== f.defaultDate,
      blurb: f.blurb,
      tips: f.tips,
      };
    });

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
