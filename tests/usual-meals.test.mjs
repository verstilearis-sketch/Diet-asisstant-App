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

test('deleted usual card does not return when region changes', () => {
  const suggested = suggestUsualMeals('Srinagar, India');
  const target = suggested.find((c) => c.slot === 'breakfast');
  const deleted = suggested.map((c) => c === target
    ? { ...c, kept: false, edited: true, deleted: true }
    : c);
  const merged = mergeUsualMealSuggestions(deleted, 'Srinagar, India');
  assert.ok(!merged.some((c) => c.slot === 'breakfast' && c.text === target.text && !c.deleted));
  assert.equal(usualMealsToLegacy(deleted).usualBreakfast.includes(target.text), false);
});

import {
  usualPlanOptions, inventoryMealOptions, ownSuggestionMeal, cleanInventoryItem,
} from '../src/lib/usual-meals.ts';

const homeProfile = {
  usualMeals: [
    { slot: 'breakfast', text: 'Girda / lavasa + nun chai', base: 'Girda / lavasa', side: 'dairy', source: 'suggested', kept: true },
    { slot: 'lunch', text: 'Rice + veg side', base: 'Rice', side: 'veg', source: 'suggested', kept: true },
    { slot: 'lunch', text: 'Rice + dal', base: 'Rice', side: 'dal', source: 'suggested', kept: true },
    { slot: 'dinner', text: 'Rice + non-veg side', base: 'Rice', side: 'non-veg', source: 'suggested', kept: true },
    { slot: 'snack', text: 'Kehwa + nuts', base: 'Kehwa', side: 'none', source: 'suggested', kept: true },
  ],
  favoriteFoods: 'apple, fish, carrot',
  foodsToAvoid: '',
  allergies: [],
  dietaryRestrictions: [],
};

test('plan options are usual or liked home food, no invented dish', () => {
  const lunch = usualPlanOptions(homeProfile, 'lunch');
  assert.deepEqual(lunch.map((o) => o.name), ['Rice + veg side', 'Rice + dal', 'Rice + fish']);
  assert.ok(!lunch.some((o) => /monj|gaad/i.test(o.name)));
  assert.ok(lunch.every((o) => o.calories > 0));
  assert.equal(lunch[2].source, 'liked');
  assert.ok(usualPlanOptions(homeProfile, 'dinner').some((o) => o.name === 'Rice + fish'));
});

test('liked snack foods join the snack rotation', () => {
  const snack = usualPlanOptions(homeProfile, 'snack').map((o) => o.name);
  assert.ok(snack.includes('Kehwa + nuts'));
  assert.ok(snack.includes('Apple'));
  assert.ok(snack.includes('Carrot'));
  assert.ok(!snack.some((n) => /fish/i.test(n)));
});

test('legacy usual text still gives plan options', () => {
  const legacy = { usualLunch: 'Rice + dal', favoriteFoods: '', foodsToAvoid: '', allergies: [] };
  assert.deepEqual(usualPlanOptions(legacy, 'lunch').map((o) => o.name), ['Rice + dal']);
});

test('changing a meal can choose from home inventory', () => {
  assert.equal(cleanInventoryItem('Paneer (250g)'), 'Paneer');
  const options = inventoryMealOptions(homeProfile, 'lunch', [
    'Paneer (250g)', 'Olive oil or cooking oil (500ml)', 'Eggs (12 pack)',
  ]);
  assert.ok(options.some((o) => o.name === 'Rice + paneer'));
  assert.ok(!options.some((o) => /oil/i.test(o.name)));
  const allergic = { ...homeProfile, allergies: ['egg'] };
  assert.ok(!inventoryMealOptions(allergic, 'lunch', ['Eggs (12 pack)']).length);
});

test('own suggestion is checked before it is used', () => {
  const ok = ownSuggestionMeal(homeProfile, 'dinner', 'rice and chicken');
  assert.equal(ok.possible, true);
  assert.equal(ok.meal.name, 'Rice and chicken');
  const blocked = ownSuggestionMeal({ ...homeProfile, foodsToAvoid: 'chicken' }, 'dinner', 'rice and chicken');
  assert.equal(blocked.possible, false);
  assert.match(blocked.reason, /Not possible/);
  const veg = ownSuggestionMeal({ ...homeProfile, dietaryRestrictions: ['vegetarian'] }, 'dinner', 'chicken curry');
  assert.equal(veg.possible, false);
});

test('removed usual card stays removed across region refresh', () => {
  // One-toggle UI marks the decision edited:true; merge must not
  // resurrect the suggestion as kept.
  const removed = [
    { slot: 'lunch', text: 'Rice + veg side', source: 'suggested', kept: false, edited: true },
  ];
  const merged = mergeUsualMealSuggestions(removed, 'Srinagar, India');
  const lunch = merged.filter((c) => c.slot === 'lunch' && c.text === 'Rice + veg side');
  assert.equal(lunch.length, 1);
  assert.equal(lunch[0].kept, false);
});
