import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeBarcode, gtinChecksumValid, validateManualBarcode,
  nutrimentsToMacros, parseOffProduct, offProductUrls,
} from '../src/lib/barcode.ts';
import {
  parsePackaged, packSizeChips, nutritionForGrams, packagedVerdict,
  packagedDisplayName, packagedSearchQuery,
} from '../src/lib/packaged.ts';
import { isInAppBrowser } from '../src/lib/browser-env.ts';

test('normalize strips spaces, dashes and scanner noise', () => {
  assert.equal(normalizeBarcode(' 8901 2345-6789 0 '), '8901234567890');
  assert.equal(normalizeBarcode(''), '');
});

test('checksum: valid EAN-13, UPC-A, EAN-8 pass; typos fail', () => {
  assert.equal(gtinChecksumValid('3017620422003'), true); // Nutella EAN-13
  assert.equal(gtinChecksumValid('3017620422004'), false);
  assert.equal(gtinChecksumValid('036000291452'), true); // UPC-A
  assert.equal(gtinChecksumValid('036000291453'), false);
  assert.equal(gtinChecksumValid('96385074'), true); // EAN-8
  assert.equal(gtinChecksumValid('96385075'), false);
  assert.equal(gtinChecksumValid('12345'), null); // not a GTIN length
});

test('manual entry validates length and checksum with honest errors', () => {
  assert.deepEqual(validateManualBarcode('3017 6204 2200 3'), { ok: true, code: '3017620422003' });
  assert.equal(validateManualBarcode('123').ok, false);
  assert.match(validateManualBarcode('3017620422004').error, /checksum/);
  assert.equal(validateManualBarcode('').ok, false);
});

test('nutriments: kcal field, kJ conversion, string values', () => {
  assert.deepEqual(
    nutrimentsToMacros({ 'energy-kcal_100g': 536, proteins_100g: 6.5, carbohydrates_100g: 53, fat_100g: 33 }),
    { kcal: 536, proteinG: 6.5, carbsG: 53, fatG: 33 },
  );
  const kj = nutrimentsToMacros({ energy_100g: 2243, proteins_100g: '6.5' });
  assert.equal(kj.kcal, 536);
  assert.equal(kj.proteinG, 6.5);
  assert.equal(nutrimentsToMacros({ proteins_100g: 6 }), null); // no energy: never invent
  assert.equal(nutrimentsToMacros(null), null);
});

test('OFF product parse: name, serving, source; missing nutrition is null', () => {
  const entry = parseOffProduct({
    status: 1,
    product: {
      brands: "Lay's", product_name_en: 'Classic Salted', serving_quantity: 52,
      nutriments: { 'energy-kcal_100g': 536, proteins_100g: 6.5, carbohydrates_100g: 53, fat_100g: 33 },
    },
  }, '8901234567890');
  assert.equal(entry.name, "Lay's Classic Salted");
  assert.equal(entry.per100g.kcal, 536);
  assert.deepEqual(entry.serving, { unit: 'serving', grams: 52 });
  assert.equal(entry.source, 'Open Food Facts');
  assert.equal(parseOffProduct({ status: 0 }, '123'), null);
  assert.equal(parseOffProduct({ product: { product_name: 'Mystery' } }, '123'), null);
  const servingStr = parseOffProduct({
    product: { product_name: 'Chips', serving_size: '30 g', nutriments: { 'energy-kcal_100g': 500 } },
  }, '123');
  assert.deepEqual(servingStr.serving, { unit: 'serving', grams: 30 });
});

test('lookup tries v2 with fields, then v3', () => {
  const urls = offProductUrls('3017620422003');
  assert.match(urls[0], /api\/v2\/product\/3017620422003\.json\?fields=/);
  assert.match(urls[1], /api\/v3\/product\/3017620422003\.json$/);
});

test('packaged parse: wrapper identity, estimate, non-packaged null', () => {
  const p = parsePackaged({
    isPackaged: true, brand: "Lay's", productName: 'Chips', variant: 'Magic Masala',
    confidence: 'high',
    per100gEstimate: { kcal: 536, proteinG: 6.5, carbsG: 53, fatG: 33 },
  });
  assert.equal(packagedDisplayName(p), "Lay's Chips Magic Masala");
  assert.equal(packagedSearchQuery(p), "Lay's Chips Magic Masala");
  assert.equal(p.per100gEstimate.kcal, 536);
  assert.equal(parsePackaged({ isPackaged: false }), null);
  assert.equal(parsePackaged(null), null);
  assert.equal(parsePackaged({ isPackaged: true }), null); // no identity
});

test('pack size chips: chips get 26/52/90 style sizes', () => {
  const chips = parsePackaged({ isPackaged: true, brand: "Lay's", productName: 'Chips' });
  assert.deepEqual(packSizeChips(chips), [26, 52, 90, 150]);
  const maggi = parsePackaged({ isPackaged: true, brand: 'Maggi', productName: 'Noodles' });
  assert.deepEqual(packSizeChips(maggi), [70, 140, 280]);
});

test('grams math scales per-100g values', () => {
  const n = nutritionForGrams({ kcal: 536, proteinG: 6.5, carbsG: 53, fatG: 33 }, 52);
  assert.equal(n.calories, 279);
  assert.equal(n.proteinG, 3.4);
  assert.equal(nutritionForGrams({ kcal: 536, proteinG: 0, carbsG: 0, fatG: 0 }, 0).calories, 0);
});

test('verdict against remaining calories and goal', () => {
  assert.equal(packagedVerdict(279, 600, 'lose_weight').verdict, 'yes');
  assert.equal(packagedVerdict(279, 400, 'lose_weight').verdict, 'skip'); // >half, losing
  assert.equal(packagedVerdict(279, 400, 'gain_weight').verdict, 'okay');
  assert.equal(packagedVerdict(500, 300, 'maintain').verdict, 'skip'); // over remaining
  assert.match(packagedVerdict(500, 300, 'maintain').why, /300 kcal/);
});

test('in-app browser detection: Google app and webviews, not plain Chrome/Safari', () => {
  assert.equal(isInAppBrowser('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 GSA/300.0'), true);
  assert.equal(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605 Instagram 300.0'), true);
  assert.equal(isInAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'), false);
  assert.equal(isInAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'), false);
});
