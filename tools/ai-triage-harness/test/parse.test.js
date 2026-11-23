import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModelResponse } from '../analysis.js';

const base = {
  contains_identifiable_person: false,
  flagged_photo_indices: [],
  privacy_rejection_reason: '',
  severity_label: 'Berat',
  recommended_k: 5,
  recommended_b: 5,
  confidence_score: 0.9,
  hazard_summary: 'Rangka atap melendut dan penutup atap hilang.',
  damage_detections: [
    {
      photo_index: 0,
      label: 'Rangka atap melendut',
      box_2d: [100, 200, 800, 900],
      point_2d: [450, 550],
      severity_point: 4,
      hazard_note: 'Risiko atap runtuh saat hujan.'
    }
  ],
  inspection_checklist: [
    'Periksa kuda-kuda dan sambungan rangka atap.',
    'Ukur area atap yang hilang.',
    'Periksa apakah ruang di bawah atap aman.'
  ]
};

test('accepts a complete high-confidence triage', () => {
  const result = parseModelResponse(JSON.stringify(base), { photoCount: 1 });

  assert.equal(result.severity_label, 'Berat');
  assert.equal(result.recommended_k, 5);
  assert.equal(result.recommended_b, 5);
  assert.equal(result.confidence_score, 0.9);
  assert.equal(result.damage_detections.length, 1);
  assert.equal(result.privacy_check, 'ok');
  assert.equal(result.needs_manual_review, false);
});

test('flags low confidence for manual review', () => {
  const result = parseModelResponse(
    JSON.stringify({ ...base, confidence_score: 0.5 }),
    { photoCount: 1 }
  );

  assert.equal(result.needs_manual_review, true);
});

test('flags a privacy rejection and keeps valid photo indices', () => {
  const result = parseModelResponse(
    JSON.stringify({
      ...base,
      contains_identifiable_person: true,
      flagged_photo_indices: [0, 1, 9],
      privacy_rejection_reason: 'Wajah siswa terlihat jelas pada foto.'
    }),
    { photoCount: 2 }
  );

  assert.equal(result.contains_identifiable_person, true);
  assert.equal(result.privacy_check, 'rejected');
  assert.deepEqual(result.flagged_photo_indices, [0, 1]);
  assert.equal(result.needs_manual_review, true);
});

test('derives K from severity when the model contradicts itself', () => {
  const result = parseModelResponse(
    JSON.stringify({ ...base, severity_label: 'Sedang', recommended_k: 5 }),
    { photoCount: 1 }
  );

  assert.equal(result.recommended_k, 3);
  assert.equal(result.meta.k_corrected, true);
  assert.equal(result.needs_manual_review, true);
});

test('drops detections with an out-of-range photo index', () => {
  const result = parseModelResponse(
    JSON.stringify({
      ...base,
      damage_detections: [{ ...base.damage_detections[0], photo_index: 4 }]
    }),
    { photoCount: 2 }
  );

  assert.equal(result.damage_detections.length, 0);
  assert.equal(result.meta.dropped_detections, 1);
  assert.equal(result.needs_manual_review, true);
});

test('accepts detections at the maximum photo index', () => {
  const result = parseModelResponse(
    JSON.stringify({
      ...base,
      damage_detections: [{ ...base.damage_detections[0], photo_index: 4 }]
    }),
    { photoCount: 5 }
  );

  assert.equal(result.damage_detections.length, 1);
  assert.equal(result.damage_detections[0].photo_index, 4);
  assert.equal(result.meta.dropped_detections, 0);
  assert.equal(result.needs_manual_review, false);
});

test('treats unreadable JSON as a 502 error', () => {
  assert.throws(
    () => parseModelResponse('not json', { photoCount: 1 }),
    (err) => err.status === 502
  );
});
