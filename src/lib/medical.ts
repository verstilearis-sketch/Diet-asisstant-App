// ── Optional medical conditions + lab markers ────────────────────
// Self-reported only, skippable, editable. Zaiq uses these for general
// nutrition guidance (encourage/avoid patterns with plain reasons) —
// never diagnosis, never medication advice, never treatment claims.
// Allergy/avoid data already collected in onboarding is NOT duplicated
// here; plan exclusions for allergies keep living there and override
// everything in this file.

export type MedicalConditionId =
  | 'hypertension'
  | 'diabetes_insulin'
  | 'lactose_intolerance'
  | 'high_cholesterol'
  | 'thyroid'
  | 'pcos'
  | 'kidney'
  | 'liver'
  | 'gout_uric_acid'
  | 'gluten_intolerance'
  | 'acne_prone'
  | 'sinus_congestion';

export interface MedicalConditionDef {
  id: MedicalConditionId;
  label: string;
  hint: string;
  group: 'Metabolic & heart' | 'Digestion & intolerance' | 'Skin' | 'Nose & sinuses';
}

export const MEDICAL_CONDITIONS: MedicalConditionDef[] = [
  { id: 'hypertension', label: 'High blood pressure', hint: 'Hypertensive', group: 'Metabolic & heart' },
  { id: 'diabetes_insulin', label: 'Diabetes / insulin resistance', hint: 'Blood sugar runs high', group: 'Metabolic & heart' },
  { id: 'high_cholesterol', label: 'High cholesterol', hint: 'LDL or total raised', group: 'Metabolic & heart' },
  { id: 'thyroid', label: 'Thyroid', hint: 'Under- or over-active', group: 'Metabolic & heart' },
  { id: 'pcos', label: 'PCOS', hint: 'Polycystic ovary syndrome', group: 'Metabolic & heart' },
  { id: 'kidney', label: 'Kidney issues', hint: 'Any kidney concern', group: 'Metabolic & heart' },
  { id: 'liver', label: 'Liver issues', hint: 'Fatty liver or other', group: 'Metabolic & heart' },
  { id: 'gout_uric_acid', label: 'Gout / uric acid', hint: 'Uric acid runs high', group: 'Metabolic & heart' },
  { id: 'lactose_intolerance', label: 'Lactose intolerant', hint: 'Milk upsets digestion', group: 'Digestion & intolerance' },
  { id: 'gluten_intolerance', label: 'Gluten intolerance', hint: 'Including celiac', group: 'Digestion & intolerance' },
  { id: 'acne_prone', label: 'Acne-prone skin', hint: 'Frequent breakouts', group: 'Skin' },
  { id: 'sinus_congestion', label: 'Sinus / nasal congestion', hint: 'Blocked nose often', group: 'Nose & sinuses' },
];

const CONDITION_IDS = new Set<string>(MEDICAL_CONDITIONS.map((c) => c.id));

export function conditionLabel(id: string): string {
  return MEDICAL_CONDITIONS.find((c) => c.id === id)?.label ?? id;
}

/** Keep only known condition ids, deduped. Unknown/legacy values drop. */
export function sanitizeConditions(value: unknown): MedicalConditionId[] {
  if (!Array.isArray(value)) return [];
  const out: MedicalConditionId[] = [];
  for (const v of value) {
    if (typeof v === 'string' && CONDITION_IDS.has(v) && !out.includes(v as MedicalConditionId)) {
      out.push(v as MedicalConditionId);
    }
  }
  return out;
}

// ── Lab markers ──────────────────────────────────────────────────

export interface MedicalMarkers {
  totalCholesterol?: number; // mg/dL
  ldl?: number; // mg/dL
  hdl?: number; // mg/dL
  triglycerides?: number; // mg/dL
  fastingGlucose?: number; // mg/dL
  hba1c?: number; // %
  systolicBp?: number; // mmHg
  diastolicBp?: number; // mmHg
  uricAcid?: number; // mg/dL
  vitaminD?: number; // ng/mL
  vitaminB12?: number; // pg/mL
  tsh?: number; // mIU/L
  /** Date of the test the values came from, YYYY-MM-DD. */
  testDate?: string;
}

export type MarkerKey = Exclude<keyof MedicalMarkers, 'testDate'>;

export interface MarkerDef {
  key: MarkerKey;
  label: string;
  unit: string;
  /** Plausible entry range — outside this is almost certainly a typo. */
  min: number;
  max: number;
  step: number;
}

export const MARKER_DEFS: MarkerDef[] = [
  { key: 'totalCholesterol', label: 'Total cholesterol', unit: 'mg/dL', min: 50, max: 600, step: 1 },
  { key: 'ldl', label: 'LDL cholesterol', unit: 'mg/dL', min: 20, max: 400, step: 1 },
  { key: 'hdl', label: 'HDL cholesterol', unit: 'mg/dL', min: 10, max: 150, step: 1 },
  { key: 'triglycerides', label: 'Triglycerides', unit: 'mg/dL', min: 20, max: 2000, step: 1 },
  { key: 'fastingGlucose', label: 'Fasting glucose', unit: 'mg/dL', min: 40, max: 600, step: 1 },
  { key: 'hba1c', label: 'HbA1c', unit: '%', min: 3, max: 20, step: 0.1 },
  { key: 'systolicBp', label: 'Systolic BP', unit: 'mmHg', min: 60, max: 260, step: 1 },
  { key: 'diastolicBp', label: 'Diastolic BP', unit: 'mmHg', min: 30, max: 180, step: 1 },
  { key: 'uricAcid', label: 'Uric acid', unit: 'mg/dL', min: 1, max: 20, step: 0.1 },
  { key: 'vitaminD', label: 'Vitamin D', unit: 'ng/mL', min: 2, max: 200, step: 1 },
  { key: 'vitaminB12', label: 'Vitamin B12', unit: 'pg/mL', min: 20, max: 5000, step: 1 },
  { key: 'tsh', label: 'TSH (thyroid)', unit: 'mIU/L', min: 0.01, max: 100, step: 0.01 },
];

const MARKER_BY_KEY = new Map(MARKER_DEFS.map((d) => [d.key, d]));

export function markerInRange(key: MarkerKey, value: number): boolean {
  const def = MARKER_BY_KEY.get(key);
  return !!def && Number.isFinite(value) && value >= def.min && value <= def.max;
}

/** Keep only known, in-range numeric markers + a sane test date. */
export function sanitizeMarkers(value: unknown): MedicalMarkers {
  const out: MedicalMarkers = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  const obj = value as Record<string, unknown>;
  for (const def of MARKER_DEFS) {
    const raw = obj[def.key];
    const n = typeof raw === 'string' ? Number(raw) : raw;
    if (typeof n === 'number' && markerInRange(def.key, n)) out[def.key] = n;
  }
  if (typeof obj.testDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.testDate)) {
    out.testDate = obj.testDate;
  }
  return out;
}

export function hasMarkers(m: MedicalMarkers | undefined): boolean {
  return !!m && MARKER_DEFS.some((d) => typeof m[d.key] === 'number');
}

// ── Classification (widely used reference bands, general guidance) ─

export type MarkerBand = 'low' | 'in_range' | 'raised' | 'high' | 'very_high';

export function classifyMarker(key: MarkerKey, value: number): MarkerBand {
  switch (key) {
    case 'totalCholesterol':
      return value < 200 ? 'in_range' : value < 240 ? 'raised' : 'high';
    case 'ldl':
      return value < 100 ? 'in_range' : value < 130 ? 'raised' : value < 190 ? 'high' : 'very_high';
    case 'hdl':
      return value < 40 ? 'low' : 'in_range';
    case 'triglycerides':
      return value < 150 ? 'in_range' : value < 200 ? 'raised' : value < 500 ? 'high' : 'very_high';
    case 'fastingGlucose':
      return value < 70 ? 'low' : value < 100 ? 'in_range' : value < 126 ? 'raised' : 'high';
    case 'hba1c':
      return value < 5.7 ? 'in_range' : value < 6.5 ? 'raised' : 'high';
    case 'systolicBp':
      return value < 120 ? 'in_range' : value < 130 ? 'raised' : value < 180 ? 'high' : 'very_high';
    case 'diastolicBp':
      return value < 80 ? 'in_range' : value < 90 ? 'high' : value < 120 ? 'high' : 'very_high';
    case 'uricAcid':
      return value <= 7 ? 'in_range' : value <= 9 ? 'raised' : 'high';
    case 'vitaminD':
      return value < 20 ? 'low' : value < 30 ? 'raised' : 'in_range';
    case 'vitaminB12':
      return value < 200 ? 'low' : value < 300 ? 'raised' : 'in_range';
    case 'tsh':
      return value < 0.4 ? 'low' : value <= 4.5 ? 'in_range' : value <= 10 ? 'raised' : 'high';
    default:
      return 'in_range';
  }
}

/** Values far outside range deserve a doctor conversation, not just food tips. */
export function markerNeedsDoctorNote(key: MarkerKey, value: number): boolean {
  const band = classifyMarker(key, value);
  if (band === 'very_high') return true;
  if (key === 'fastingGlucose' && (value >= 200 || value < 54)) return true;
  if (key === 'hba1c' && value >= 9) return true;
  if (key === 'systolicBp' && value >= 160) return true;
  if (key === 'diastolicBp' && value >= 100) return true;
  if (key === 'ldl' && value >= 190) return true;
  if (key === 'triglycerides' && value >= 500) return true;
  if (key === 'tsh' && (value > 10 || value < 0.1)) return true;
  return false;
}

// ── Encourage / avoid adjustments ────────────────────────────────

export interface MedicalAdjustment {
  /** Short plain reason, shown to the user. */
  reason: string;
  encourage: string[];
  limit: string[];
  /** Dish text keywords the plan leans toward. */
  encourageKeywords: string[];
  /** Dish text keywords the plan leans away from (soft, never allergy-hard). */
  limitKeywords: string[];
  doctorNote?: boolean;
}

export interface MedicalProfileLike {
  medicalConditions?: string[];
  medicalConditionsOther?: string;
  medicalMarkers?: MedicalMarkers;
}

const adj = (
  reason: string,
  encourage: string[],
  limit: string[],
  encourageKeywords: string[],
  limitKeywords: string[],
  doctorNote = false,
): MedicalAdjustment => ({ reason, encourage, limit, encourageKeywords, limitKeywords, doctorNote });

export function medicalAdjustments(profile: MedicalProfileLike): MedicalAdjustment[] {
  const conditions = new Set(sanitizeConditions(profile.medicalConditions));
  const m = sanitizeMarkers(profile.medicalMarkers);
  const out: MedicalAdjustment[] = [];
  const band = (key: MarkerKey) =>
    typeof m[key] === 'number' ? classifyMarker(key, m[key] as number) : null;
  const raised = (key: MarkerKey) => {
    const b = band(key);
    return b === 'raised' || b === 'high' || b === 'very_high';
  };
  const doctor = (...keys: MarkerKey[]) =>
    keys.some((k) => typeof m[k] === 'number' && markerNeedsDoctorNote(k, m[k] as number));

  if (conditions.has('hypertension') || raised('systolicBp') || band('diastolicBp') === 'high' || band('diastolicBp') === 'very_high') {
    out.push(adj(
      'Blood pressure: sodium awareness with potassium-rich foods',
      ['banana', 'leafy greens', 'dal and beans', 'curd/yogurt', 'oats'],
      ['very salty snacks', 'pickles and papad in excess', 'processed meats', 'instant noodles'],
      ['banana', 'spinach', 'dal', 'lentil', 'beans', 'curd', 'yogurt', 'oats', 'salad'],
      ['pickle', 'papad', 'sausage', 'salami', 'instant noodle', 'salted'],
      doctor('systolicBp', 'diastolicBp'),
    ));
  }

  if (conditions.has('diabetes_insulin') || raised('fastingGlucose') || raised('hba1c')) {
    out.push(adj(
      'Blood sugar: lower-GI choices, fibre and protein paired with carbs',
      ['whole grains', 'dal and beans', 'vegetables', 'nuts', 'curd/yogurt'],
      ['sugary drinks', 'sweets and desserts', 'large white-rice/refined-flour portions'],
      ['brown rice', 'millet', 'oats', 'dal', 'lentil', 'chickpea', 'vegetable', 'salad', 'nuts', 'curd'],
      ['sweet', 'dessert', 'sugar', 'cola', 'soda', 'juice', 'white bread'],
      doctor('fastingGlucose', 'hba1c'),
    ));
  }

  if (conditions.has('high_cholesterol') || raised('ldl') || raised('totalCholesterol') || band('hdl') === 'low') {
    out.push(adj(
      'Cholesterol: soluble fibre and unsaturated fats, less saturated fat',
      ['oats', 'dal and beans', 'nuts and seeds', 'oily fish', 'olive/mustard oil in moderation'],
      ['fried food', 'red and processed meat', 'butter/ghee in excess', 'full-cream desserts'],
      ['oats', 'dal', 'lentil', 'beans', 'nuts', 'almond', 'walnut', 'fish', 'salmon', 'sardine'],
      ['fried', 'pakora', 'samosa', 'mutton', 'beef', 'sausage', 'butter', 'cream'],
      doctor('ldl'),
    ));
  }

  if (raised('triglycerides')) {
    out.push(adj(
      'Triglycerides: less sugar, refined carbs and alcohol',
      ['oily fish', 'vegetables', 'whole grains', 'nuts'],
      ['sugary drinks and sweets', 'refined flour snacks', 'alcohol', 'deep-fried food'],
      ['fish', 'vegetable', 'salad', 'whole', 'nuts'],
      ['sweet', 'dessert', 'sugar', 'cola', 'soda', 'fried', 'pakora'],
      doctor('triglycerides'),
    ));
  }

  if (conditions.has('lactose_intolerance')) {
    out.push(adj(
      'Lactose intolerance: dairy swaps that still cover calcium and protein',
      ['curd/yogurt if tolerated', 'paneer in small portions if tolerated', 'ragi', 'sesame', 'leafy greens', 'soy/tofu', 'fortified alternatives'],
      ['large glasses of milk', 'milk-heavy shakes and desserts'],
      ['ragi', 'sesame', 'tofu', 'soy', 'spinach', 'leafy'],
      ['milkshake', 'glass of milk', 'milky'],
    ));
  }

  if (conditions.has('gluten_intolerance')) {
    out.push(adj(
      'Gluten intolerance: naturally gluten-free staples first',
      ['rice', 'millets', 'dal and beans', 'potato', 'quinoa'],
      ['wheat roti/bread', 'pasta and noodles', 'biscuits and bakery items'],
      ['rice', 'millet', 'dal', 'lentil', 'quinoa', 'potato'],
      ['roti', 'paratha', 'bread', 'pasta', 'noodle', 'biscuit', 'wheat'],
    ));
  }

  if (conditions.has('gout_uric_acid') || raised('uricAcid')) {
    out.push(adj(
      'Uric acid: purine caution and steady hydration',
      ['water through the day', 'vegetables', 'dal in normal portions', 'cherries/berries', 'curd/yogurt'],
      ['organ meat', 'large portions of red meat and some seafood', 'alcohol', 'sugary drinks'],
      ['vegetable', 'salad', 'curd', 'yogurt', 'berries'],
      ['liver', 'kidney meat', 'organ', 'mutton', 'beef', 'prawn', 'sardine'],
      doctor('uricAcid'),
    ));
  }

  if (conditions.has('kidney')) {
    out.push(adj(
      'Kidney issues: conservative general guidance only — your doctor/dietitian leads here',
      ['home-cooked, lightly salted meals', 'vegetables in normal portions'],
      ['very salty and processed food', 'protein supplements unless your doctor says so'],
      ['vegetable', 'salad', 'soup'],
      ['pickle', 'papad', 'sausage', 'processed', 'protein shake'],
      true,
    ));
  }

  if (conditions.has('liver')) {
    out.push(adj(
      'Liver issues: lighter, less fried, no alcohol pattern',
      ['vegetables', 'dal and beans', 'whole grains', 'curd/yogurt'],
      ['deep-fried food', 'alcohol', 'sugary drinks', 'very fatty meat'],
      ['vegetable', 'dal', 'lentil', 'salad', 'curd'],
      ['fried', 'pakora', 'samosa', 'mutton', 'cream'],
      true,
    ));
  }

  if (conditions.has('thyroid') || raised('tsh') || band('tsh') === 'low') {
    out.push(adj(
      'Thyroid: steady protein, iodine from normal iodised salt, selenium-rich foods',
      ['eggs', 'fish', 'dal and beans', 'nuts and seeds', 'curd/yogurt'],
      ['crash diets', 'megadose supplements without medical advice'],
      ['egg', 'fish', 'dal', 'nuts', 'curd', 'paneer'],
      [],
      doctor('tsh'),
    ));
  }

  if (conditions.has('pcos')) {
    out.push(adj(
      'PCOS: fibre, protein and slower carbs for steadier energy',
      ['dal and beans', 'vegetables', 'whole grains', 'nuts and seeds', 'curd/yogurt'],
      ['sugary drinks', 'refined-flour snacks', 'large dessert portions'],
      ['dal', 'lentil', 'chickpea', 'vegetable', 'salad', 'nuts', 'oats'],
      ['sweet', 'dessert', 'sugar', 'cola', 'soda'],
    ));
  }

  if (conditions.has('acne_prone')) {
    out.push(adj(
      'Acne-prone skin: lower-glycaemic pattern, zinc and omega-3 sources; some people notice dairy/sugar links — general guidance only, dermatologist for persistent acne',
      ['vegetables', 'dal and beans', 'nuts and seeds', 'oily fish', 'whole grains'],
      ['sugary drinks and sweets', 'large refined-carb portions', 'very large milk/whey portions if you notice a link'],
      ['vegetable', 'salad', 'dal', 'nuts', 'fish', 'oats'],
      ['sweet', 'dessert', 'sugar', 'cola', 'soda', 'milkshake'],
    ));
  }



  if (conditions.has('sinus_congestion')) {
    out.push(adj(
      'Nasal congestion: hydration, warm fluids and vitamin-C-rich foods for general comfort — food does not treat sinus issues; doctor/ENT for persistent blockage',
      ['warm soups and teas', 'citrus and amla', 'vegetables', 'water through the day', 'ginger/turmeric in cooking'],
      ['very sugary drinks'],
      ['soup', 'orange', 'lemon', 'amla', 'ginger', 'vegetable'],
      ['cola', 'soda'],
    ));
  }

  if (band('vitaminD') === 'low' || band('vitaminD') === 'raised') {
    out.push(adj(
      'Vitamin D on the lower side: food sources plus daylight; supplements only with medical advice',
      ['oily fish', 'eggs', 'fortified milk/curd', 'mushrooms'],
      [],
      ['fish', 'egg', 'mushroom', 'curd'],
      [],
    ));
  }

  if (band('vitaminB12') === 'low' || band('vitaminB12') === 'raised') {
    out.push(adj(
      'Vitamin B12 on the lower side: B12 food sources; supplements only with medical advice',
      ['eggs', 'milk/curd/paneer', 'fish/chicken if you eat them', 'fortified foods'],
      [],
      ['egg', 'curd', 'paneer', 'fish', 'chicken'],
      [],
    ));
  }

  return out;
}

/**
 * Soft scoring nudge for a dish. Deliberately small: allergies, avoids,
 * diet and religion rules are hard filters elsewhere and always win;
 * this only leans close calls.
 */
export function medicalBoost(profile: MedicalProfileLike, dishText: string): number {
  const adjustments = medicalAdjustments(profile);
  if (!adjustments.length) return 0;
  const hay = dishText.toLowerCase();
  let score = 0;
  for (const a of adjustments) {
    if (a.encourageKeywords.some((k) => hay.includes(k))) score += 0.06;
    if (a.limitKeywords.some((k) => hay.includes(k))) score -= 0.08;
  }
  return Math.max(-0.3, Math.min(0.3, score));
}

/** One-line-per-adjustment summary for plan tips and the coach. */
export function medicalSummaryLines(profile: MedicalProfileLike): string[] {
  return medicalAdjustments(profile).map(
    (a) => `${a.reason}. Encourage: ${a.encourage.join(', ')}${a.limit.length ? `. Limit: ${a.limit.join(', ')}` : ''}.${a.doctorNote ? ' Discuss with your doctor.' : ''}`,
  );
}

export function medicalCoachContext(profile: MedicalProfileLike): string {
  const conditions = sanitizeConditions(profile.medicalConditions);
  const markers = sanitizeMarkers(profile.medicalMarkers);
  const lines: string[] = [];
  if (conditions.length) {
    lines.push(`Self-reported conditions: ${conditions.map(conditionLabel).join(', ')}.`);
  }
  if (profile.medicalConditionsOther?.trim()) {
    lines.push(`Other self-reported: ${profile.medicalConditionsOther.trim().slice(0, 200)}.`);
  }
  const markerBits = MARKER_DEFS
    .filter((d) => typeof markers[d.key] === 'number')
    .map((d) => `${d.label} ${markers[d.key]} ${d.unit}`);
  if (markerBits.length) {
    lines.push(`Lab values they shared${markers.testDate ? ` (test date ${markers.testDate})` : ''}: ${markerBits.join('; ')}.`);
  }
  if (!lines.length) return '';
  const adjustments = medicalSummaryLines(profile);
  return [
    '',
    '- Medical context (self-reported, general nutrition guidance only — never diagnose, never advise on medication, point to their doctor for anything medical):',
    ...lines.map((l) => `  ${l}`),
    ...(adjustments.length ? [`  Plan adjustments: ${adjustments.join(' ')}`] : []),
  ].join('\n');
}

// ── Lab report extraction parsing ────────────────────────────────

/**
 * Parse a model reply into candidate marker values. Only known keys,
 * only in-range numbers — anything else is dropped, never guessed.
 * The user confirms/edits every value before it is saved.
 */
export function parseExtractedMarkers(raw: unknown): MedicalMarkers {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const inner =
    obj.markers && typeof obj.markers === 'object' && !Array.isArray(obj.markers)
      ? (obj.markers as Record<string, unknown>)
      : obj;
  const aliases: Record<string, MarkerKey> = {
    total_cholesterol: 'totalCholesterol',
    cholesterol: 'totalCholesterol',
    ldl_cholesterol: 'ldl',
    hdl_cholesterol: 'hdl',
    triglyceride: 'triglycerides',
    fasting_glucose: 'fastingGlucose',
    fasting_blood_sugar: 'fastingGlucose',
    fbs: 'fastingGlucose',
    hb_a1c: 'hba1c',
    systolic: 'systolicBp',
    diastolic: 'diastolicBp',
    uric_acid: 'uricAcid',
    vitamin_d: 'vitaminD',
    vit_d: 'vitaminD',
    vitamin_b12: 'vitaminB12',
    b12: 'vitaminB12',
  };
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inner)) {
    const key = aliases[k] ?? k;
    if (normalized[key] === undefined) normalized[key] = v;
  }
  if (typeof obj.testDate === 'string') normalized.testDate = obj.testDate;
  if (typeof inner.test_date === 'string') normalized.testDate = inner.test_date;
  return sanitizeMarkers(normalized);
}
