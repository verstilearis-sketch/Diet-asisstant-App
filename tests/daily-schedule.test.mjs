import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailySchedule } from '../src/lib/daily-schedule.ts';

const meals = [
  { label: 'Breakfast', name: 'Girda + nun chai', calories: 420, protein: 11 },
  { label: 'Morning snack', name: 'Apple', calories: 100, protein: 1 },
  { label: 'Lunch', name: 'Rice + rajma', calories: 640, protein: 24 },
  { label: 'Afternoon snack', name: 'Curd', calories: 110, protein: 6 },
  { label: 'Dinner', name: 'Rice + fish', calories: 620, protein: 38 },
];

test('schedule reads early morning to before bed with lunch options', () => {
  const rows = buildDailySchedule(meals, { healthyAdditions: ['seeds', 'herbal-tea'] },
    ['Rice + dal', 'Roti + paneer', 'Rice + rajma']);
  assert.deepEqual(rows.map((r) => r.label), [
    'Early morning', 'Movement', 'Breakfast', 'Brunch', 'Lunch',
    'Evening snack', 'Dinner', 'Before bed',
  ]);
  assert.match(rows[0].lines[0], /Seed water/);
  assert.match(rows[4].lines.join(' '), /Option 1: Rice \+ dal/);
  assert.doesNotMatch(rows[4].lines.join(' '), /Option 3/);
  assert.match(rows.at(-1).lines[0], /herbal tea/);
});

test('allergies and avoids remove schedule lines and options', () => {
  const rows = buildDailySchedule(meals,
    { healthyAdditions: ['seeds', 'milk'], allergies: ['seed'], foodsToAvoid: 'paneer, milk' },
    ['Roti + paneer', 'Rice + dal']);
  const text = rows.flatMap((r) => r.lines).join(' ');
  assert.doesNotMatch(text, /Seed water|warm milk|paneer/);
  assert.match(text, /Option 1: Rice \+ dal/);
});

test('schedule adapts to the goal', () => {
  const lose = buildDailySchedule(meals, { goal: 'lose_weight' });
  const gain = buildDailySchedule(meals, { goal: 'gain_weight', healthyAdditions: ['milk', 'herbal-tea'] });
  assert.match(lose[1].lines[0], /20 to 30 minutes/);
  assert.match(lose.at(-2).lines.join(' '), /Keep dinner light/);
  assert.match(gain[1].lines[0], /Strength training/);
  assert.match(gain.at(-1).lines[0], /warm milk/);
});
