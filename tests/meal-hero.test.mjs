import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  slotForHour, slotNow, greetingFor, mealOptions, recipeRequest,
  orderGuidance, barcodePortion, parsePhotoItems, photoItemsTotal, rotateToSlot,
} from '../src/lib/meal-hero.ts';

const baseProfile = {
  name: 'Test', gender: 'male', age: 25, heightCm: 170, weightKg: 70,
  goal: 'lose_weight', activityLevel: 'moderate', location: 'Srinagar',
};

test('slot mapping covers breakfast, lunch, snack, dinner anchors', () => {
  assert.equal(slotForHour(7), 'breakfast');
  assert.equal(slotForHour(10), 'breakfast');
  assert.equal(slotForHour(12), 'lunch');
  assert.equal(slotForHour(16), 'snack');
  assert.equal(slotForHour(19), 'dinner');
  assert.equal(slotForHour(23), 'dinner');
  assert.equal(slotForHour(2), 'dinner');
});

test('slot uses the synced timezone, not server time', () => {
  // 03:30 UTC is 09:00 in Srinagar (breakfast), 23:30 previous day in New York (dinner).
  const at = new Date('2026-12-29T03:30:00Z');
  assert.equal(slotNow('Asia/Kolkata', at), 'breakfast');
  assert.equal(slotNow('America/New_York', at), 'dinner');
});

test('greetings match Peer voice per slot', () => {
  assert.match(greetingFor('breakfast', 8), /breakfast time/);
  assert.match(greetingFor('lunch', 13), /afternoon/);
  assert.match(greetingFor('snack', 16), /snack time/);
  assert.match(greetingFor('dinner', 20), /dinner time/);
});

test('options: plan first, usual patterns, no duplicates, allergy wins', () => {
  const profile = {
    ...baseProfile,
    allergies: ['egg'],
    healthyAdditions: ['salads', 'eggs', 'dal'],
    usualMeals: [
      { slot: 'lunch', text: 'Rice + veg side', source: 'suggested', kept: true, base: 'Rice', side: 'veg' },
      { slot: 'lunch', text: 'Rice + egg side', source: 'suggested', kept: true, base: 'Rice', side: 'egg' },
      { slot: 'dinner', text: 'Rice + non-veg side', source: 'suggested', kept: true },
    ],
  };
  const options = mealOptions({
    slot: 'lunch', profile,
    planned: { name: 'Rajma rice bowl', calories: 520, protein: 18, prepTime: '25 min' },
    available: ['rice', 'haak'],
  });
  assert.equal(options[0].source, 'plan');
  assert.ok(options.length >= 3 && options.length <= 4);
  assert.ok(!options.some((o) => /egg/i.test(o.title)), 'egg allergy excludes egg options');
  const titles = options.map((o) => o.title.toLowerCase());
  assert.equal(new Set(titles).size, titles.length);
});

test('vegetarian never gets chicken option', () => {
  const profile = { ...baseProfile, dietaryRestrictions: ['Vegetarian'], healthyAdditions: ['chicken', 'paneer'] };
  const options = mealOptions({ slot: 'dinner', profile, planned: null });
  assert.ok(!options.some((o) => /chicken/i.test(o.title)));
});

test('recipe request carries slot, available ingredients and constraints', () => {
  const req = recipeRequest({
    slot: 'breakfast',
    profile: { ...baseProfile, dietaryRestrictions: ['Vegetarian'], allergies: ['peanut'], foodsToAvoid: 'mushroom' },
    availableIngredients: ['girda', 'eggs', 'nun chai'],
    targetCalories: 450, targetProteinG: 20, region: 'Srinagar',
    occasionNote: 'occasion: Ramadan (fast)',
  });
  assert.equal(req.slot, 'breakfast');
  assert.deepEqual(req.availableIngredients, ['girda', 'eggs', 'nun chai']);
  assert.ok(req.restrictions.some((r) => /peanut.*allergy/.test(r)));
  assert.ok(req.restrictions.some((r) => r === 'no mushroom'));
  assert.ok(req.restrictions.some((r) => /Ramadan/.test(r)));
  assert.equal(req.calories, 450);
});

test('order guidance is external-only with generalized picks', () => {
  const g = orderGuidance('lunch', baseProfile, 'Srinagar');
  assert.ok(g.picks.length >= 3);
  assert.match(g.note, /external service/);
  assert.ok(g.links.every((l) => l.href.startsWith('https://')));
  const veg = orderGuidance('dinner', { ...baseProfile, dietaryRestrictions: ['Vegetarian'] });
  assert.ok(!veg.picks.some((p) => /chicken|fish|egg/i.test(p)));
});

test('barcode portion math scales label data and clamps grams', () => {
  const p = barcodePortion({ kcal: 400, proteinG: 10, carbsG: 50, fatG: 15 }, 50);
  assert.deepEqual(p, { grams: 50, calories: 200, proteinG: 5, carbsG: 25, fatG: 7.5 });
  assert.equal(barcodePortion({ kcal: 100, proteinG: 1, carbsG: 1, fatG: 1 }, 99999).grams, 2000);
});

test('photo items parse with portions/confidence and honest totals', () => {
  const items = parsePhotoItems([
    { name: 'rice', portion: '1.5 cups, about 200g', calories: 260, proteinG: 5, carbsG: 56, fatG: 1, confidence: 'high' },
    { name: 'haak', portion: '1 bowl', calories: 60, proteinG: 3, carbsG: 6, fatG: 2, confidence: 'wild-guess' },
    { name: '', calories: 999 },
    'junk',
  ]);
  assert.equal(items.length, 2);
  assert.equal(items[0].confidence, 'high');
  assert.equal(items[1].confidence, 'medium');
  assert.deepEqual(photoItemsTotal(items), { calories: 320, proteinG: 8, carbsG: 62, fatG: 3 });
  assert.deepEqual(parsePhotoItems(undefined), []);
});

test('queue rotation puts current slot first', () => {
  assert.deepEqual(rotateToSlot(['b', 'ms', 'l', 'as', 'd'], 4), ['d', 'b', 'ms', 'l', 'as']);
  assert.deepEqual(rotateToSlot(['b', 'l'], 0), ['b', 'l']);
});

test('log this meal: selected chips alone are a complete meal', async () => {
  const { availableMealItems, appendLoggedMeal } = await import('../src/lib/meal-hero.ts');
  // Slex's screenshot: chips picked, text box empty — must log.
  assert.deepEqual(
    availableMealItems(['Bananas (6–8)', 'Seasonal fruit (6 pieces)'], ''),
    ['Bananas (6–8)', 'Seasonal fruit (6 pieces)'],
  );
  assert.deepEqual(availableMealItems([], 'rice, haak ,rice'), ['rice', 'haak']);
  assert.deepEqual(availableMealItems(['Eggs'], 'eggs, curd'), ['Eggs', 'curd']);
  assert.deepEqual(availableMealItems([], '  '), []);
  const entry = { id: 'em-1', name: 'Bananas (6–8)' };
  const once = appendLoggedMeal([], entry);
  assert.equal(appendLoggedMeal(once, entry).length, 1, 'retry never duplicates');
  assert.equal(appendLoggedMeal(undefined, entry).length, 1);
});
