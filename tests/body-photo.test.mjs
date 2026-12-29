import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isBodyTypeEstimate, parseBodyTypeEstimate, bodyPhotoPayload,
} from '../src/lib/body-photo.ts';

test('body type estimate accepts only the five figures', () => {
  for (const t of ['lean', 'athletic', 'average', 'soft', 'plus']) {
    assert.equal(isBodyTypeEstimate(t), true);
    assert.equal(parseBodyTypeEstimate({ bodyType: t }), t);
  }
  assert.equal(parseBodyTypeEstimate({ bodyType: 'huge' }), null);
  assert.equal(parseBodyTypeEstimate({}), null);
  assert.equal(parseBodyTypeEstimate(null), null);
  assert.equal(parseBodyTypeEstimate('average'), null);
});

test('payload from an uploaded body photo data URL', () => {
  assert.deepEqual(
    bodyPhotoPayload('data:image/jpeg;base64,QUJD'),
    { imageBase64: 'QUJD', mimeType: 'image/jpeg' },
  );
  assert.deepEqual(
    bodyPhotoPayload('data:image/png;base64,QUJD'),
    { imageBase64: 'QUJD', mimeType: 'image/png' },
  );
});

test('profile photo URLs can never become an estimate payload', () => {
  // Google profile photo — https URL, never analysed.
  assert.equal(bodyPhotoPayload('https://lh3.googleusercontent.com/a/photo'), null);
  assert.equal(bodyPhotoPayload(undefined), null);
  assert.equal(bodyPhotoPayload(''), null);
  assert.equal(bodyPhotoPayload('data:image/gif;base64,QUJD'), null);
  assert.equal(bodyPhotoPayload('data:image/jpeg;base64,'), null);
});
