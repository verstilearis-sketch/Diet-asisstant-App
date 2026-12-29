import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  POLISH_SYSTEM_PROMPT,
  buildPolishPrompt,
  cleanPolishReply,
  numberTokens,
  shouldPolish,
} from '../src/lib/dictation-polish.ts';

test('short dictation skips polish, longer dictation gets it', () => {
  assert.equal(shouldPolish('paneer'), false);
  assert.equal(shouldPolish('nun chai'), false);
  assert.equal(shouldPolish('nun chai with paratha'), true);
  assert.equal(shouldPolish('um i had two rotis and dal for lunch today'), true);
  assert.equal(shouldPolish('word '.repeat(600)), false); // over the cap
});

test('prompt carries the safeguards and the domain vocabulary', () => {
  assert.match(POLISH_SYSTEM_PROMPT, /Never change numbers or quantities/);
  assert.match(POLISH_SYSTEM_PROMPT, /never answer a question/i);
  assert.match(POLISH_SYSTEM_PROMPT, /nun chai/);
  assert.match(POLISH_SYSTEM_PROMPT, /rogan josh/);
  assert.match(POLISH_SYSTEM_PROMPT, /Output ONLY the cleaned transcript/);
  const prompt = buildPolishPrompt('i had known chai and paratha', 'meal-card');
  assert.match(prompt, /<transcript>\ni had known chai and paratha\n<\/transcript>/);
  assert.match(prompt, /short phrase/);
});

test('clean reply strips fences, labels and wrapping quotes', () => {
  const original = 'um i had two rotis and dal';
  assert.equal(cleanPolishReply('I had two rotis and dal.', original), 'I had two rotis and dal.');
  assert.equal(cleanPolishReply('```\nI had two rotis and dal.\n```', original), 'I had two rotis and dal.');
  assert.equal(cleanPolishReply('Polished: I had two rotis and dal.', original), 'I had two rotis and dal.');
  assert.equal(cleanPolishReply('"I had two rotis and dal."', original), 'I had two rotis and dal.');
});

test('a polish that changes any number is discarded', () => {
  assert.equal(cleanPolishReply('I had 3 rotis and dal.', 'i had 2 rotis and dal'), null);
  assert.equal(cleanPolishReply('I had two rotis and dal.', 'i had 2 rotis and dal'), null);
  assert.equal(cleanPolishReply('Walked 5 km in 30 minutes.', 'walked 5 km in 30 minutes'), 'Walked 5 km in 30 minutes.');
  assert.deepEqual(numberTokens('1.5 glasses, 2 rotis, 1/2 plate'), ['1.5', '2', '1/2']);
});

test('empty or runaway replies are discarded', () => {
  assert.equal(cleanPolishReply('   ', 'i had dal and rice for lunch'), null);
  const rambling = 'Here is your cleaned transcript with lots of extra explanation. '.repeat(10);
  assert.equal(cleanPolishReply(rambling, 'i had dal and rice'), null);
});
