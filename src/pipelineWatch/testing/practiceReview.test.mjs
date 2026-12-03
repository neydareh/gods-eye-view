import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmPracticeReview, resolvePracticeReview } from '../../../server/pipelineWatch/incidents/practiceReview.js';

const observation = { id: 'obs-practice-spill-001', pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a', label: 'possible_spill', severity: 'high', confidence: 0.91, evidenceIds: ['evidence-practice-spill-frame-001'], observedAt: '2026-11-23T18:00:10.000Z' };

test('resolves repeated observations to one reviewed incident and confirms once', () => {
  const initial = { incidents: [], dispatches: [] };
  const first = resolvePracticeReview(initial, observation, { operator: 'operator-1', reason: 'Review evidence', reviewedAt: '2026-11-23T18:01:00.000Z' });
  const repeated = resolvePracticeReview(first, observation, { operator: 'operator-1', reason: 'Review evidence', reviewedAt: '2026-11-23T18:01:00.000Z' });
  const confirmed = confirmPracticeReview(repeated, first.incidents[0].id, { operator: 'operator-1', reason: 'Evidence confirmed', reviewedAt: '2026-11-23T18:02:00.000Z' });
  const replayed = confirmPracticeReview(confirmed, first.incidents[0].id, { operator: 'operator-1', reason: 'Evidence confirmed', reviewedAt: '2026-11-23T18:02:00.000Z' });
  assert.equal(repeated.incidents.length, 1); assert.equal(confirmed.incidents.length, 1);
  assert.deepEqual(confirmed.incidents[0].reviews.map((review) => review.id), ['review-obs-practice-spill-001', 'review-confirm-incident-obs-practice-spill-001']);
  assert.deepEqual(replayed, confirmed); assert.deepEqual(confirmed.dispatches, []);
});
