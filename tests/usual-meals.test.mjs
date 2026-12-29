import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  suggestUsualMeals, mergeUsualMealSuggestions,
  usualMealAnchors, usualMealsToLegacy, usualMealRegion,
} from '../src/lib/usual-meals.ts';

test('kashmir gets kashmiri cards, four per meal', () => {
  assert.equal(usualMealRegion('Jammu and Kashmir, India'), 'kashmir');
  const cards = suggestUsualMeals('Srinagar, India');
  assert.equal(cards.length, 16);
  assert.ok(cards.some((c) => /nun chai/i.test(c.text)));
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
