import test from 'node:test';
import assert from 'node:assert/strict';
import { balanceDayPortions } from '../src/lib/plan-balance.ts';

test('portions cover calories and protein without changing foods', () => {
  const meals = [
    { name: 'Girda + nun chai', calories: 350, protein: 8, carbs: 55, fat: 10 },
    { name: 'Apple', calories: 100, protein: 1, carbs: 25, fat: 0 },
    { name: 'Rice + fish', calories: 520, protein: 34, carbs: 65, fat: 12 },
    { name: 'Yogurt', calories: 110, protein: 6, carbs: 12, fat: 4 },
    { name: 'Rice + dal', calories: 520, protein: 18, carbs: 80, fat: 12 },
  ];
  const out = balanceDayPortions(meals, 2200, 110);
  assert.deepEqual(out.map((m) => m.name), meals.map((m) => m.name));
  assert.ok(Math.abs(out.reduce((n, m) => n + m.calories, 0) - 2200) <= 5);
  assert.ok(out.reduce((n, m) => n + m.protein, 0) >= 107.8);
});
