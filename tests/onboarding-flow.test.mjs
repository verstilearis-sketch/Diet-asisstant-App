import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFoodList, suggestFood } from '../src/lib/food-library.ts';
import { profileCompletion, canPersonalize, withProfileCompletion } from '../src/lib/profile-completion.ts';

test('food list: commas and spaces separate, multiword foods stay one', () => {
  const { foods } = parseFoodList('paneer butter masala, cucumber rajma');
  assert.deepEqual(foods, ['paneer butter masala', 'cucumber', 'rajma']);
});

test('food list: space-only list with multiword food', () => {
  const { foods } = parseFoodList('masala chai cucumber');
  assert.deepEqual(foods, ['masala chai', 'cucumber']);
});

test('food list: near-miss spelling suggests library food', () => {
  const { foods, suggestions } = parseFoodList('cucumbr');
  assert.deepEqual(foods, ['cucumbr']);
  assert.deepEqual(suggestions, [{ typed: 'cucumbr', suggestion: 'cucumber' }]);
  assert.equal(suggestFood('paneer'), undefined);
});

const fullProfile = {
  name: 'Test', gender: 'female', dateOfBirth: '2000-01-01', age: 26,
  heightCm: 165, weightKg: 60, goal: 'maintain', activityLevel: 'light',
  location: 'Srinagar, Kashmir',
  usualMeals: [{ slot: 'breakfast', text: 'Roti + egg', source: 'suggested', kept: true }],
  favoriteFoods: 'rajma', dietAnswered: true, allergyAnswered: true,
  religionSkipped: true, healthyAdditions: ['dal'], waterGlassesPerDay: 6,
  healthSkipped: true,
};

test('completion: skipped optional steps count as answered, 100% personalizes', () => {
  const c = profileCompletion(fullProfile);
  assert.equal(c.percent, 100);
  assert.deepEqual(c.missing, []);
  assert.deepEqual(c.skippedSteps, ['Religion', 'Health']);
  assert.equal(canPersonalize(fullProfile), true);
});

test('completion: missing pieces recorded, personalize blocked', () => {
  const partial = { ...fullProfile, location: '', favoriteFoods: '', favoriteCuisine: '' };
  const c = profileCompletion(partial);
  assert.ok(c.percent < 100);
  assert.ok(c.missing.includes('Location'));
  assert.ok(c.missing.includes('Foods you love'));
  assert.equal(canPersonalize(partial), false);
  const stamped = withProfileCompletion(partial);
  assert.equal(stamped.profileCompletion.percent, c.percent);
  assert.deepEqual(stamped.profileCompletion.missing, c.missing);
});
