import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MEDICAL_CONDITIONS, sanitizeConditions, sanitizeMarkers,
  classifyMarker, markerNeedsDoctorNote, medicalAdjustments,
  medicalBoost, parseExtractedMarkers, medicalCoachContext,
} from '../src/lib/medical.ts';

test('checklist is trimmed: acne + nasal only from skin/nasal', () => {
  const ids = MEDICAL_CONDITIONS.map((c) => c.id);
  assert.ok(ids.includes('acne_prone'));
  assert.ok(ids.includes('sinus_congestion'));
  for (const dropped of ['hyperpigmentation', 'hypopigmentation', 'freckles', 'eczema_sensitive_skin', 'hair_fall', 'allergic_rhinitis']) {
    assert.ok(!ids.includes(dropped), dropped);
  }
});

test('sanitizeConditions keeps known ids only, deduped', () => {
  assert.deepEqual(
    sanitizeConditions(['hypertension', 'hypertension', 'nope', 42, 'acne_prone']),
    ['hypertension', 'acne_prone'],
  );
  assert.deepEqual(sanitizeConditions(undefined), []);
  assert.deepEqual(sanitizeConditions('hypertension'), []);
});

test('sanitizeMarkers drops unknown and out-of-range values', () => {
  assert.deepEqual(
    sanitizeMarkers({ ldl: 160, hba1c: '6.1', systolicBp: 9999, bogus: 5, testDate: '2026-12-01' }),
    { ldl: 160, hba1c: 6.1, testDate: '2026-12-01' },
  );
  assert.deepEqual(sanitizeMarkers(null), {});
  assert.deepEqual(sanitizeMarkers({ testDate: '01/12/2026' }), {});
});

test('classification boundaries', () => {
  assert.equal(classifyMarker('ldl', 99), 'in_range');
  assert.equal(classifyMarker('ldl', 100), 'raised');
  assert.equal(classifyMarker('ldl', 190), 'very_high');
  assert.equal(classifyMarker('hba1c', 5.6), 'in_range');
  assert.equal(classifyMarker('hba1c', 5.7), 'raised');
  assert.equal(classifyMarker('hba1c', 6.5), 'high');
  assert.equal(classifyMarker('systolicBp', 119), 'in_range');
  assert.equal(classifyMarker('systolicBp', 130), 'high');
  assert.equal(classifyMarker('vitaminD', 19), 'low');
  assert.equal(classifyMarker('vitaminD', 30), 'in_range');
});

test('far-out values get a doctor note', () => {
  assert.equal(markerNeedsDoctorNote('ldl', 200), true);
  assert.equal(markerNeedsDoctorNote('ldl', 140), false);
  assert.equal(markerNeedsDoctorNote('systolicBp', 165), true);
  assert.equal(markerNeedsDoctorNote('hba1c', 9.2), true);
});

test('conditions drive encourage/avoid adjustments with reasons', () => {
  const adj = medicalAdjustments({ medicalConditions: ['hypertension', 'lactose_intolerance'] });
  assert.equal(adj.length, 2);
  assert.match(adj[0].reason, /Blood pressure/);
  assert.ok(adj[0].limit.some((x) => x.includes('salty')));
  assert.match(adj[1].reason, /Lactose/);
  assert.ok(adj[1].encourage.some((x) => x.includes('ragi')));
});

test('markers alone trigger adjustments; in-range markers do not', () => {
  assert.equal(medicalAdjustments({ medicalMarkers: { ldl: 90, hba1c: 5.2 } }).length, 0);
  const adj = medicalAdjustments({ medicalMarkers: { ldl: 170, triglycerides: 260 } });
  assert.ok(adj.some((a) => /Cholesterol/.test(a.reason)));
  assert.ok(adj.some((a) => /Triglycerides/.test(a.reason)));
});

test('acne and nasal congestion guidance stays general, no treatment claims', () => {
  const adj = medicalAdjustments({ medicalConditions: ['acne_prone', 'sinus_congestion'] });
  assert.equal(adj.length, 2);
  const text = JSON.stringify(adj).toLowerCase();
  assert.ok(!text.includes('cure'));
  assert.ok(text.includes('dermatologist'));
});

test('medicalBoost leans close calls, capped', () => {
  const profile = { medicalConditions: ['high_cholesterol'] };
  assert.ok(medicalBoost(profile, 'Oats with nuts and banana') > 0);
  assert.ok(medicalBoost(profile, 'Fried pakora with butter') < 0);
  assert.equal(medicalBoost({}, 'Oats with nuts'), 0);
  const many = { medicalConditions: MEDICAL_CONDITIONS.map((c) => c.id) };
  assert.ok(Math.abs(medicalBoost(many, 'oats dal fish nuts salad vegetable curd egg soup orange')) <= 0.3);
});

test('extraction parsing: aliases, nested, drops junk', () => {
  assert.deepEqual(
    parseExtractedMarkers({ markers: { ldl_cholesterol: 145, fbs: 118, hba1c: 6.0, junk: 1, systolicBp: 5000 } }),
    { ldl: 145, fastingGlucose: 118, hba1c: 6.0 },
  );
  assert.deepEqual(parseExtractedMarkers(null), {});
  assert.deepEqual(parseExtractedMarkers({ markers: 'nope' }), {});
});

test('back-compat: empty profile means no adjustments, no coach context', () => {
  assert.deepEqual(medicalAdjustments({}), []);
  assert.equal(medicalCoachContext({}), '');
  assert.match(
    medicalCoachContext({ medicalConditions: ['hypertension'], medicalMarkers: { systolicBp: 142, testDate: '2026-11-02' } }),
    /never diagnose/,
  );
});
