// ── Barcode helpers ───────────────────────────────────────────
// Pure functions shared by the scanner UI, the lookup route and tests:
// normalization, EAN/UPC checksum validation, and parsing an Open Food
// Facts product record into the app's per-100g shape. No nutrition is
// ever invented here — a record without usable energy values parses to
// null and the UI says so honestly.

export interface BarcodeMacros {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface BarcodeEntry {
  name: string;
  per100g: BarcodeMacros;
  serving?: { unit: string; grams: number };
  source: string;
  sourceUrl?: string;
}

/** Strip spaces/dashes scanners and humans add; keep digits only. */
export function normalizeBarcode(raw: string): string {
  return String(raw ?? '').replace(/[\s-]/g, '').replace(/\D/g, '');
}

/**
 * GTIN checksum (EAN-8, UPC-A, EAN-13, GTIN-14 share the algorithm:
 * digits right-to-left, alternating x3/x1, check digit makes the total
 * a multiple of 10). UPC-E (8 digits starting 0/1) is expanded to
 * UPC-A first. Returns null when the length is not a GTIN length, so
 * callers can distinguish "not checkable" from "wrong".
 */
export function gtinChecksumValid(code: string): boolean | null {
  const digits = normalizeBarcode(code);
  if (![8, 12, 13, 14].includes(digits.length)) return null;
  let expanded = digits;
  if (digits.length === 8 && (digits[0] === '0' || digits[0] === '1')) {
    // Could be EAN-8 or UPC-E; EAN-8 is far more common on food packs,
    // so only fall back to UPC-E expansion if EAN-8 checksum fails.
    if (gtinCheck(digits)) return true;
    const upcE = expandUpcE(digits);
    if (!upcE) return false;
    expanded = upcE;
  }
  return gtinCheck(expanded);
}

function gtinCheck(digits: string): boolean {
  const nums = digits.split('').map(Number);
  const check = nums[nums.length - 1];
  let sum = 0;
  for (let i = nums.length - 2, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += nums[i] * weight;
  }
  return (10 - (sum % 10)) % 10 === check;
}

function expandUpcE(code: string): string | null {
  if (code.length !== 8) return null;
  const ns = code[0];
  const [d1, d2, d3, d4, d5, d6] = code.slice(1, 7).split('');
  const check = code[7];
  let body: string;
  if (d6 === '0' || d6 === '1' || d6 === '2') body = `${ns}${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === '3') body = `${ns}${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === '4') body = `${ns}${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${ns}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return body + check;
}

export type ManualBarcodeResult =
  | { ok: true; code: string }
  | { ok: false; error: string };

/** Validate digits typed from under a barcode before lookup. */
export function validateManualBarcode(raw: string): ManualBarcodeResult {
  const code = normalizeBarcode(raw);
  if (!code) return { ok: false, error: 'Type the numbers printed under the barcode.' };
  if (![8, 12, 13, 14].includes(code.length)) {
    return {
      ok: false,
      error: `That is ${code.length} digits — pack barcodes are 8, 12 or 13 digits. Check for a missed number.`,
    };
  }
  if (gtinChecksumValid(code) === false) {
    return {
      ok: false,
      error: 'Those digits do not pass the barcode checksum — one number is probably mistyped. Compare with the pack and try again.',
    };
  }
  return { ok: true, code };
}

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number);
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Macros per 100g from an Open Food Facts `nutriments` object.
 * Handles the field variants seen in the wild: energy-kcal_100g,
 * energy_100g in kJ (converted), values as strings, and the
 * *_value / *_100g naming differences between API versions.
 */
export function nutrimentsToMacros(
  n: Record<string, unknown> | null | undefined,
): BarcodeMacros | null {
  if (!n || typeof n !== 'object') return null;
  let kcal = num(n['energy-kcal_100g']) ?? num(n['energy-kcal_value']);
  if (kcal === null) {
    const kj = num(n['energy_100g']) ?? num(n['energy-kj_100g']) ?? num(n['energy_value']);
    if (kj !== null) kcal = kj / 4.184;
  }
  if (kcal === null || kcal < 0) return null;
  return {
    kcal: Math.round(kcal),
    proteinG: r1(num(n['proteins_100g']) ?? num(n['proteins_value']) ?? 0),
    carbsG: r1(num(n['carbohydrates_100g']) ?? num(n['carbohydrates_value']) ?? 0),
    fatG: r1(num(n['fat_100g']) ?? num(n['fat_value']) ?? 0),
  };
}

interface OffProduct {
  product_name?: string;
  product_name_en?: string;
  generic_name?: string;
  brands?: string;
  nutriments?: Record<string, unknown>;
  serving_size?: string;
  serving_quantity?: number | string;
  quantity?: string;
}

/**
 * Parse an Open Food Facts product response (v2 or v3 shape) into an
 * entry. Returns null when the product is absent or carries no usable
 * nutrition — the caller must surface that as an honest not-found.
 */
export function parseOffProduct(data: unknown, code: string): BarcodeEntry | null {
  const root = (data ?? {}) as { product?: OffProduct; status?: unknown };
  const p = root.product;
  if (!p || typeof p !== 'object') return null;
  const macros = nutrimentsToMacros(p.nutriments);
  if (!macros) return null;

  // Prefer the label serving so logging defaults to one serving, not 100g.
  let servingG: number | null = num(p.serving_quantity);
  if (!servingG || servingG <= 0 || servingG > 2000) {
    const m = String(p.serving_size || '').match(/([\d.]+)\s*(?:g|ml)\b/i);
    servingG = m ? parseFloat(m[1]) : null;
  }
  if (servingG && (servingG <= 0 || servingG > 2000)) servingG = null;

  const name =
    [p.brands, p.product_name_en || p.product_name || p.generic_name]
      .filter(Boolean)
      .join(' ')
      .trim()
      .slice(0, 80) || `Product ${code}`;

  return {
    name,
    per100g: macros,
    serving: servingG ? { unit: 'serving', grams: servingG } : undefined,
    source: 'Open Food Facts',
    sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
  };
}

/** Endpoint variants tried in order for a barcode lookup. */
export function offProductUrls(code: string): string[] {
  const fields =
    'product_name,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity,quantity,code';
  return [
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${fields}`,
    `https://world.openfoodfacts.org/api/v3/product/${code}.json`,
  ];
}
