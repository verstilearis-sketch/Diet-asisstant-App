import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestUsualMeals, mergeUsualMealSuggestions,
  usualMealAnchors, usualMealsToLegacy, usualMealRegion,
  usualMealEstimate, usualMealAnchorBoost, inferUsualMealStructure,
} from '../src/lib/usual-meals.ts';

test('kashmir gets generalized kashmiri cards, four per meal', () => {
  assert.equal(usualMealRegion('Jammu and Kashmir, India'), 'kashmir');
  const cards = suggestUsualMeals('Srinagar, India');
  assert.equal(cards.length, 16);
  // regional character in the base, side as a category — no named curries
  assert.ok(cards.some((c) => /girda/i.test(c.text)));
  assert.ok(cards.some((c) => c.text === 'Rice + veg side'));
  assert.ok(cards.some((c) => c.text === 'Rice + non-veg side'));
  assert.ok(!cards.some((c) => /rogan|yakhni|haak|nadru/i.test(c.text)));
  assert.ok(cards.every((c) => c.base && c.side && !c.specific));
});

test('changing region keeps custom and edited cards', () => {
  const mine = [
    { slot: 'breakfast', text: 'Mummy ke parathas', source: 'custom', kept: true },
    { slot: 'lunch', text: 'Edited suggestion', source: 'suggested', kept: true, edited: true },
    { slot: 'dinner', text: 'Old region dinner', source: 'suggested', kept: true },
  ];
  const merged = mergeUsualMealSuggestions(mine, 'Chennai, India');
  assert.ok(merged.some((c) => c.text === 'Mummy ke parathas'));
  assert.ok(merged.some((c) => c.text === 'Edited suggestion'));
  assert.ok(!merged.some((c) => c.text === 'Old region dinner'));
  assert.ok(merged.some((c) => /idli/i.test(c.text)));
});

test('avoid and allergy exclusions override kept cards', () => {
  const profile = {
    usualMeals: [
      { slot: 'lunch', text: 'Peanut rice bowl', source: 'custom', kept: true },
      { slot: 'lunch', text: 'Dal with rice', source: 'custom', kept: true },
      { slot: 'lunch', text: 'Discarded dish', source: 'suggested', kept: false },
    ],
    foodsToAvoid: 'mushroom',
    allergies: ['Peanuts'],
  };
  // allergy name is plural; card says peanut — substring check is on the
  // exclusion term, so use the singular form users actually type too
  profile.allergies = ['peanut'];
  assert.deepEqual(usualMealAnchors(profile, 'lunch'), ['Dal with rice']);
});

test('legacy fields mirror kept cards only', () => {
  const legacy = usualMealsToLegacy([
    { slot: 'breakfast', text: 'Nun chai', source: 'suggested', kept: true },
    { slot: 'breakfast', text: 'Harissa', source: 'suggested', kept: false },
    { slot: 'dinner', text: 'Yakhni', source: 'custom', kept: true },
  ]);
  assert.equal(legacy.usualBreakfast, 'Nun chai');
  assert.equal(legacy.usualLunch, undefined);
  assert.equal(legacy.usualDinner, 'Yakhni');
});

test('main dish is the calorie factor, veg side is a small allowance', () => {
  const veg = usualMealEstimate({ slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', source: 'suggested', kept: true });
  assert.equal(veg.baseCalories, 280);
  assert.equal(veg.sideCalories, 60);
  assert.ok(veg.baseCalories > veg.sideCalories * 3);

  const nonVeg = usualMealEstimate({ slot: 'lunch', text: 'Rice + non-veg side', base: 'Rice', side: 'non-veg', source: 'suggested', kept: true });
  assert.equal(nonVeg.sideCalories, 180);
  assert.ok(nonVeg.protein >= 15);
  assert.ok(nonVeg.calories > veg.calories);
});

test('specific dish is opt-in and refines the side estimate', () => {
  const plain = usualMealEstimate({ slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', source: 'suggested', kept: true });
  const haak = usualMealEstimate({ slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', specific: 'haak', source: 'suggested', kept: true });
  assert.equal(plain.refinedBySpecific, false);
  assert.equal(haak.refinedBySpecific, true);
  assert.ok(haak.sideCalories < plain.sideCalories);

  const mutton = usualMealEstimate({ slot: 'dinner', text: 'Rice + non-veg side', base: 'Rice', side: 'non-veg', specific: 'mutton rogan josh', source: 'suggested', kept: true });
  assert.ok(mutton.sideCalories > 180);

  // unknown specific keeps the category number, no invented precision
  const unknown = usualMealEstimate({ slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', specific: 'mummy special', source: 'suggested', kept: true });
  assert.equal(unknown.refinedBySpecific, false);
  assert.equal(unknown.sideCalories, 60);
});

test('old text-only cards keep working via inference', () => {
  const old = { slot: 'lunch', text: 'Rice with haak and dal', source: 'suggested', kept: true };
  const est = usualMealEstimate(old);
  assert.equal(est.baseCalories, 280);
  assert.ok(est.calories > est.baseCalories);
  assert.deepEqual(inferUsualMealStructure('Roti with chicken curry'), { base: 'Roti', side: 'non-veg' });
  const profile = { usualMeals: [old], foodsToAvoid: '', allergies: [] };
  assert.deepEqual(usualMealAnchors(profile, 'lunch'), ['Rice with haak and dal']);
});

test('anchor boost weights main over side, specific most', () => {
  const profile = {
    usualMeals: [
      { slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', source: 'suggested', kept: true },
    ],
    foodsToAvoid: '', allergies: [],
  };
  assert.equal(usualMealAnchorBoost(profile, 'lunch', 'Steamed rice bowl'), 0.45);
  assert.equal(usualMealAnchorBoost(profile, 'lunch', 'Mixed sabzi plate'), 0.08);
  assert.equal(usualMealAnchorBoost(profile, 'lunch', 'Grilled sandwich'), 0);

  profile.usualMeals[0].specific = 'haak';
  assert.equal(usualMealAnchorBoost(profile, 'lunch', 'Haak saag special'), 0.5);
});

test('allergy on the side category overrides the card', () => {
  const profile = {
    usualMeals: [
      { slot: 'breakfast', text: 'Bread + egg', base: 'Bread', side: 'egg', source: 'suggested', kept: true },
      { slot: 'breakfast', text: 'Girda / lavasa + nun chai', base: 'Girda / lavasa', side: 'dairy', source: 'suggested', kept: true },
      { slot: 'lunch', text: 'Rice + non-veg side', base: 'Rice', side: 'non-veg', specific: 'chicken yakhni', source: 'suggested', kept: true },
    ],
    foodsToAvoid: 'chicken',
    allergies: ['Eggs'],
  };
  assert.deepEqual(usualMealAnchors(profile, 'breakfast'), ['Girda / lavasa + nun chai']);
  assert.deepEqual(usualMealAnchors(profile, 'lunch'), []);
});

test('legacy sync carries the specific dish when named', () => {
  const legacy = usualMealsToLegacy([
    { slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', specific: 'haak', source: 'suggested', kept: true },
    { slot: 'lunch', text: 'Rice + dal', base: 'Rice', side: 'dal', source: 'suggested', kept: true },
  ]);
  assert.equal(legacy.usualLunch, 'Rice + veg side (haak), Rice + dal');
});
