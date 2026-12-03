import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectTampering } from '../../../server/pipelineWatch/analytics/tampering.js';

test('produces an explainable candidate from a complete detection pattern', () => {
  const detections = [{ id: 'd-1', kind: 'ground_disturbance', detectedAt: '2026-11-23T18:00:00.000Z', evidence: ['e-1'] }, { id: 'd-2', kind: 'heavy_equipment', detectedAt: '2026-11-23T18:00:05.000Z', evidence: ['e-2'] }];
  assert.deepEqual(detectTampering(detections), { type: 'tampering', pattern: 'digging', detectedAt: '2026-11-23T18:00:00.000Z', evidence: ['e-1', 'e-2'], sourceDetections: ['d-1', 'd-2'] });
  assert.equal(detectTampering([detections[0]]), null);
});
