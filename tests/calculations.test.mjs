import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBMI,
  calculateBMR,
  calculateTDEE,
  calculateDailyCalorieGoal,
  calculateMacros,
  calorieFloor,
  computeAll,
  validateProfileRanges,
  isAdultAge,
  MINIMUM_AGE,
} from '../src/lib/calculations.ts';

const base = {
  name: 'Test',
  gender: 'female',
  age: 30,
  heightCm: 165,
  weightKg: 65,
  goal: 'lose_weight',
  activityLevel: 'sedentary',
};

test('BMI rounds to one decimal', () => {
  assert.equal(calculateBMI(65, 165), 23.9);
  assert.equal(calculateBMI(70, 170), 24.2);
});

test('BMR uses Mifflin-St Jeor for both equations', () => {
  assert.equal(calculateBMR(base), 1370); // 650 + 1031.25 - 150 - 161
  assert.equal(calculateBMR({ ...base, gender: 'male' }), 1536);
});

test('TDEE applies the activity multiplier', () => {
  assert.equal(calculateTDEE(1500, 'sedentary'), 1800);
  assert.equal(calculateTDEE(1500, 'moderate'), 2325);
});

test('calorie floor: the old ~650 kcal case is floored', () => {
  // Small sedentary user, aggressive timeline: TDEE 1400 - 750 = 650
  // before the floor existed.
  const target = calculateDailyCalorieGoal(1400, 'lose_weight', {
    weightKg: 50,
    targetWeightKg: 40,
    timeline: 4,
    gender: 'female',
  });
  assert.equal(target, 1200);
  assert.equal(calorieFloor('male'), 1500);
  assert.equal(calorieFloor('female'), 1200);
  assert.equal(calorieFloor('other'), 1200);
  assert.equal(calorieFloor(undefined), 1200);
});

test('floor applies to every goal, normal targets untouched', () => {
  assert.equal(calculateDailyCalorieGoal(1600, 'lose_weight', { weightKg: 60, gender: 'male' }), 1500);
  assert.equal(calculateDailyCalorieGoal(2400, 'lose_weight', { weightKg: 80, gender: 'male' }), 1900);
  assert.equal(calculateDailyCalorieGoal(2000, 'maintain', { weightKg: 70, gender: 'female' }), 2000);
  assert.equal(calculateDailyCalorieGoal(2000, 'gain_weight', { weightKg: 70, gender: 'female' }), 2400);
});

test('computeAll never targets below the floor', () => {
  const small = computeAll({ ...base, age: 55, heightCm: 150, weightKg: 45 });
  assert.ok(small.dailyCalorieGoal >= 1200, `got ${small.dailyCalorieGoal}`);
  const normal = computeAll({ ...base, gender: 'male', weightKg: 85, heightCm: 178, activityLevel: 'moderate' });
  assert.ok(normal.dailyCalorieGoal >= 1500);
  assert.ok(normal.dailyCalorieGoal < normal.tdee);
});

test('macros respect the protein ceiling and roughly sum to target', () => {
  const { proteinG, carbsG, fatG } = calculateMacros(2000, 'lose_weight', 70);
  assert.ok(proteinG <= Math.round(2.2 * 70));
  const kcal = proteinG * 4 + carbsG * 4 + fatG * 9;
  assert.ok(Math.abs(kcal - 2000) < 60, `macros sum to ${kcal}`);
});

test('profile ranges reject typed out-of-range values', () => {
  assert.deepEqual(validateProfileRanges(base), []);
  assert.ok(validateProfileRanges({ ...base, age: 5 }).length > 0);
  assert.ok(validateProfileRanges({ ...base, heightCm: 90 }).length > 0);
  assert.ok(validateProfileRanges({ ...base, weightKg: 500 }).length > 0);
  assert.ok(validateProfileRanges({ ...base, targetWeightKg: 10 }).length > 0);
  assert.ok(validateProfileRanges({}).length >= 3);
});

test('adults only: 17 blocked, 18 exactly allowed', () => {
  assert.equal(MINIMUM_AGE, 18);
  assert.equal(isAdultAge(17), false);
  assert.equal(isAdultAge(17.9), false);
  assert.equal(isAdultAge(18), true);
  assert.equal(isAdultAge(undefined), false);
  assert.ok(validateProfileRanges({ ...base, age: 17 })
    .some((e) => e.includes('18 and over')));
  assert.deepEqual(validateProfileRanges({ ...base, age: 18 }), []);
});

test('timeline months and legacy weeks give the same goal', () => {
  const man = { ...base, gender: 'male', age: 30, heightCm: 178, weightKg: 90, activityLevel: 'moderate' };
  const byMonths = calculateDailyCalorieGoal(2900, 'lose_weight', { ...man, targetWeightKg: 80, timelineMonths: 3 });
  const byWeeks = calculateDailyCalorieGoal(2900, 'lose_weight', { ...man, targetWeightKg: 80, timeline: 3 * 4.345 });
  assert.equal(byMonths, byWeeks);
  // No timeline at all: standard pace, still floored and clamped.
  const none = calculateDailyCalorieGoal(2900, 'lose_weight', { ...man, targetWeightKg: 80 });
  assert.ok(none >= 1500);
});

test('secondary goals combine with primary, legacy sole goal still works', async () => {
  const { effectiveGoals, hasGoal } = await import('../src/lib/calculations.ts');
  assert.deepEqual(effectiveGoals({ goal: 'lose_weight', secondaryGoals: ['improve_health', 'athletic'] }),
    ['lose_weight', 'improve_health', 'athletic']);
  assert.deepEqual(effectiveGoals({ goal: 'athletic' }), ['athletic']);
  assert.equal(hasGoal({ goal: 'maintain', secondaryGoals: ['athletic'] }, 'athletic'), true);
  // Primary owns calorie direction; athletic raises protein share.
  const plain = computeAll({ ...base, goal: 'maintain' });
  const athletic = computeAll({ ...base, goal: 'maintain', secondaryGoals: ['athletic', 'improve_health'] });
  assert.equal(athletic.dailyCalorieGoal, plain.dailyCalorieGoal);
  assert.ok(athletic.proteinG > plain.proteinG);
  const loseAthletic = computeAll({ ...base, secondaryGoals: ['athletic'] });
  assert.equal(loseAthletic.dailyCalorieGoal, computeAll(base).dailyCalorieGoal);
});
