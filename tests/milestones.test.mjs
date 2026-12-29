import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMilestones, buildWrapped, streaks, adherenceSeries } from '../src/lib/milestones.ts';

const log = (date, over = {}) => ({
  date,
  waterLiters: 0,
  mealsCompleted: [false, false, false, false, false],
  exerciseDone: false,
  extraMeals: [],
  exercises: [],
  ...over,
});
const meal = (name) => ({ id: name, name, text: name, calories: 300, proteinG: 10, carbsG: 30, fatG: 10 });

test('empty history earns nothing and wraps honestly', () => {
  const ms = buildMilestones([], '2026-12-29', 2.5);
  assert.ok(ms.every((m) => !m.earned));
  const w = buildWrapped([], '2026-12-29', 2.5);
  assert.equal(w.daysLogged, 0);
  assert.equal(w.avgIntakeKcal, null);
  assert.equal(w.weightChangeKg, null);
  assert.equal(w.mostLoggedFood, null);
});

test('a 2-day user already earns first-log and came-back', () => {
  const logs = [
    log('2026-12-28', { mealsCompleted: [true, false, true, false, false] }),
    log('2026-12-29', { waterLiters: 2.6 }),
  ];
  const earned = buildMilestones(logs, '2026-12-29', 2.5).filter((m) => m.earned).map((m) => m.id);
  assert.deepEqual(earned, ['first-log', 'day-two']);
  assert.deepEqual(streaks(logs, '2026-12-29'), { current: 2, best: 2 });
});

test('streak survives until end of today, then resets', () => {
  const logs = [log('2026-12-26', { waterLiters: 1 }), log('2026-12-27', { waterLiters: 1 }), log('2026-12-28', { waterLiters: 1 })];
  assert.equal(streaks(logs, '2026-12-29').current, 3);
  assert.equal(streaks(logs, '2026-12-30').current, 0);
  assert.equal(streaks(logs, '2026-12-30').best, 3);
});

test('wrapped derives only from stored data', () => {
  const logs = [
    log('2026-12-20', { intakeKcal: 1900, weight: 80, extraMeals: [meal('Rajma chawal')] }),
    log('2026-12-27', { intakeKcal: 2100, weight: 79.2, waterLiters: 3, extraMeals: [meal('Rajma chawal')] }),
    log('2026-11-01', { intakeKcal: 1500 }), // outside the 30-day window
  ];
  const w = buildWrapped(logs, '2026-12-29', 2.5);
  assert.equal(w.daysLogged, 2);
  assert.equal(w.avgIntakeKcal, 2000);
  assert.equal(w.weightChangeKg, -0.8);
  assert.equal(w.mostLoggedFood, 'Rajma chawal');
  assert.equal(w.waterGoalDays, 1);
});

test('adherence series marks unlogged days as gaps, not zeroes', () => {
  const s = adherenceSeries([log('2026-12-29', { intakeKcal: 1000 })], '2026-12-29', 2000, 3);
  assert.equal(s.length, 3);
  assert.equal(s[0].pct, null);
  assert.equal(s[2].pct, 0.5);
});
