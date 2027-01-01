import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portionComponents, adjustPortion, portionRange, portionGuide } from '../src/lib/portions.ts';
import { coachMorningLine } from '../src/lib/coach-presence.ts';

test('portion components split a meal with grams and home units', () => {
  const comps = portionComponents('Rajma & Rice', 600);
  assert.equal(comps.length, 2);
  assert.ok(comps.every((c) => c.grams >= 20 && c.unit.length > 0));
  assert.match(portionGuide('Rajma & Rice', 600), /^Eat ~/);
});

test('adjustPortion snaps to 10g and scales kcal/protein linearly', () => {
  const { base } = portionRange('Chicken + Roti', 550);
  const bigger = adjustPortion('Chicken + Roti', 550, 40, base * 1.5);
  assert.equal(bigger.grams % 10, 0);
  assert.ok(Math.abs(bigger.factor - 1.5) < 0.05);
  assert.ok(bigger.calories > 550 && bigger.proteinG > 40);
  const clamped = adjustPortion('Chicken + Roti', 550, 40, 99999);
  assert.equal(clamped.grams, portionRange('Chicken + Roti', 550).max);
  const tiny = adjustPortion('Chicken + Roti', 550, 40, 1);
  assert.equal(tiny.grams, portionRange('Chicken + Roti', 550).min);
});

test('coach line: no data welcomes, never fabricates', () => {
  assert.match(coachMorningLine('Slex', null), /Slex/);
  assert.match(coachMorningLine('Slex', {
    hasLog: false, mealsLogged: 0, proteinG: 0, proteinTargetG: 120,
    waterLiters: 0, waterTargetL: 3, streakDays: 0,
  }), /first meal/);
});

test('coach line: missed day, low protein, low water, streak', () => {
  const base = { hasLog: true, mealsLogged: 3, proteinG: 110, proteinTargetG: 120, waterLiters: 2.8, waterTargetL: 3, streakDays: 1 };
  assert.match(coachMorningLine('Slex', { ...base, mealsLogged: 0 }), /unlogged/);
  assert.match(coachMorningLine('Slex', { ...base, proteinG: 60 }), /60g short/);
  assert.match(coachMorningLine('Slex', { ...base, waterLiters: 1.2 }), /water was low/);
  assert.match(coachMorningLine('Slex', { ...base, streakDays: 5 }), /5 days logged/);
  assert.match(coachMorningLine('Slex', { ...base, proteinG: 125 }), /smashed/);
});
