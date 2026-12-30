import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ftInFieldsFromCm, heightCmFromFtIn } from '../src/lib/height-input.ts';

test('height ft/in: blank inches counts as zero only in the calculation', () => {
  // Typing 5 in the feet field: inches stays blank, height is 5'0".
  assert.equal(heightCmFromFtIn('5', ''), 152.4);
  // And the fields derived back from that height never show a 0.
  assert.deepEqual(ftInFieldsFromCm(152.4), { feet: '5', inches: '' });
});

test('height ft/in: typing inches after feet just works', () => {
  assert.equal(heightCmFromFtIn('5', '5'), 165.1);
  assert.deepEqual(ftInFieldsFromCm(165.1), { feet: '5', inches: '5' });
  // Clearing inches again returns to the whole foot, field blank.
  assert.equal(heightCmFromFtIn('5', ''), 152.4);
});

test('height ft/in: empty states stay empty', () => {
  assert.equal(heightCmFromFtIn('', ''), undefined);
  assert.deepEqual(ftInFieldsFromCm(undefined), { feet: '', inches: '' });
  // Inches typed first: feet is not filled with a 0 either.
  assert.equal(heightCmFromFtIn('', '5'), 12.7);
  assert.deepEqual(ftInFieldsFromCm(12.7), { feet: '', inches: '5' });
});

test('height ft/in: cm conversion round-trips whole feet and inches', () => {
  for (const [ft, inch] of [[4, 11], [5, 0], [5, 8], [6, 1], [7, 7]]) {
    const cm = heightCmFromFtIn(String(ft), inch === 0 ? '' : String(inch));
    assert.deepEqual(ftInFieldsFromCm(cm), {
      feet: String(ft),
      inches: inch === 0 ? '' : String(inch),
    });
    assert.equal(heightCmFromFtIn(String(ft), inch === 0 ? '' : String(inch)), cm);
  }
  // A cm height lands on the nearest inch when shown as ft/in.
  assert.deepEqual(ftInFieldsFromCm(172), { feet: '5', inches: '8' });
});
