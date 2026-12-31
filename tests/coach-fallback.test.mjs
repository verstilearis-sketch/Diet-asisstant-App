import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeChatHistory, offlineCoachReply } from '../src/lib/coach-fallback.ts';

test('history: leading coach greeting is dropped (strict providers reject it)', () => {
  const out = normalizeChatHistory([
    { role: 'agent', content: 'Hi — I am your health coach.' },
    { role: 'user', content: 'I want to take creatine' },
  ]);
  assert.deepEqual(out, [{ role: 'user', content: 'I want to take creatine' }]);
});

test('history: assistant/agent both map to assistant, same-role turns merge, ends with user', () => {
  const out = normalizeChatHistory([
    { role: 'agent', content: 'greeting' },
    { role: 'user', content: 'q1' },
    { role: 'assistant', content: 'a1' },
    { role: 'agent', content: 'a1 continued' },
    { role: 'user', content: 'q2' },
    { role: 'agent', content: 'trailing prefill' },
  ]);
  assert.deepEqual(out, [
    { role: 'user', content: 'q1' },
    { role: 'assistant', content: 'a1\na1 continued' },
    { role: 'user', content: 'q2' },
  ]);
});

test('offline: creatine question gets a creatine answer, not the meal plan', () => {
  // Regression: substring "eat" in cr-EAT-ine used to route this to meals.
  const reply = offlineCoachReply('I want to take creatine', {
    kg: 70,
    kcal: 1770,
    today: { breakfast: 'Meat porridge', lunch: 'Rice', dinner: 'Rice + dal', totalCalories: 1770 },
  });
  assert.match(reply, /creatine monohydrate/i);
  assert.match(reply, /3–5g/);
  assert.doesNotMatch(reply, /Meat porridge/);
  assert.match(reply, /not medical advice/i);
});

test('offline: supplements, protein, weight, fasting topics answer on-topic', () => {
  assert.match(offlineCoachReply('should I take whey protein powder?'), /whey/i);
  assert.match(offlineCoachReply('how much protein should I eat?', { kg: 80 }), /160g/);
  assert.match(offlineCoachReply('how do I lose weight?', { kcal: 1600 }), /1600 kcal/);
  assert.match(offlineCoachReply('tips for Ramadan fasting'), /sehri/i);
  assert.match(offlineCoachReply('am I drinking enough water?'), /water/i);
});

test('offline: meal question still names today\'s plan', () => {
  const reply = offlineCoachReply('what should I eat for lunch?', {
    today: { breakfast: 'Eggs', lunch: 'Rajma rice', dinner: 'Dal', totalCalories: 1800 },
  });
  assert.match(reply, /Rajma rice/);
});

test('offline: unknown question still returns a useful reply', () => {
  const reply = offlineCoachReply('tell me something interesting', { kcal: 2000 });
  assert.ok(reply.length > 40);
});
