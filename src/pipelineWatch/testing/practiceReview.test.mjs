import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmPracticeReview, escalatePracticeReview, resolvePracticeReview } from '../../../server/pipelineWatch/incidents/practiceReview.js';
import { createPipelineWatchRuntime } from '../../../server/pipelineWatch/runtime.js';
import { createResponseLeadNotifier } from '../../../server/pipelineWatch/integrations/notifications.js';

const observation = { id: 'obs-practice-spill-001', pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a', label: 'possible_spill', severity: 'high', confidence: 0.91, evidenceIds: ['evidence-practice-spill-frame-001'], observedAt: '2026-11-23T18:00:10.000Z' };

test('resolves repeated observations to one reviewed incident and confirms once', () => {
  const initial = { incidents: [], dispatches: [] };
  const runtime = createPipelineWatchRuntime();
  const first = resolvePracticeReview(initial, observation, { operator: 'operator-1', reason: 'Review evidence', reviewedAt: '2026-11-23T18:01:00.000Z', runtime });
  const repeated = resolvePracticeReview(first, observation, { operator: 'operator-1', reason: 'Review evidence', reviewedAt: '2026-11-23T18:01:00.000Z', runtime });
  const confirmed = confirmPracticeReview(repeated, first.incidents[0].id, { operator: 'operator-1', reason: 'Evidence confirmed', reviewedAt: '2026-11-23T18:02:00.000Z', runtime });
  const replayed = confirmPracticeReview(confirmed, first.incidents[0].id, { operator: 'operator-1', reason: 'Evidence confirmed', reviewedAt: '2026-11-23T18:02:00.000Z', runtime });
  assert.equal(repeated.incidents.length, 1); assert.equal(confirmed.incidents.length, 1);
  assert.deepEqual(confirmed.incidents[0].reviews.map((review) => review.id), ['review-obs-practice-spill-001', 'review-confirm-incident-obs-practice-spill-001']);
  const confirmation = confirmed.incidents[0].reviews[1];
  assert.equal(confirmation.reviewer, 'operator-1'); assert.equal(confirmation.reason, 'Evidence confirmed');
  assert.equal(confirmation.reviewedAt, '2026-11-23T18:02:00.000Z');
  assert.deepEqual(repeated.incidents[0].evidenceIds, observation.evidenceIds);
  assert.deepEqual(replayed, confirmed); assert.deepEqual(confirmed.dispatches, []);
  assert.deepEqual(runtime.auditStore.list().map((event) => event.action), ['review_applied', 'review_applied']);
});

test('practice review notifies a recorded lead once for confirmation and escalation only', () => {
  const calls = [];
  const notifier = createResponseLeadNotifier({ send(value) { calls.push(value); } });
  const runtime = createPipelineWatchRuntime();
  const withLead = { ...observation, responseLead: { id: 'lead-practice-1', name: 'Lead One' } };
  const first = resolvePracticeReview({ incidents: [], dispatches: [] }, withLead, { operator: 'operator-1', reason: 'Review evidence', reviewedAt: '2026-11-23T18:01:00.000Z', runtime, notifier });
  const confirmed = confirmPracticeReview(first, first.incidents[0].id, { operator: 'operator-1', reason: 'Confirmed', reviewedAt: '2026-11-23T18:02:00.000Z', runtime, notifier });
  const replayed = confirmPracticeReview(confirmed, first.incidents[0].id, { operator: 'operator-1', reason: 'Confirmed', reviewedAt: '2026-11-23T18:02:00.000Z', runtime, notifier });
  assert.deepEqual(calls.map((call) => call.decision), ['confirm']);
  assert.equal(replayed.incidents[0].state, 'confirmed');

  const escalationReview = resolvePracticeReview({ incidents: [], dispatches: [] }, { ...withLead, id: 'obs-practice-spill-002' }, { operator: 'operator-1', reason: 'Review evidence', reviewedAt: '2026-11-23T18:01:00.000Z', runtime, notifier });
  const escalation = escalatePracticeReview(escalationReview, escalationReview.incidents[0].id, { operator: 'operator-1', reason: 'Escalated', reviewedAt: '2026-11-23T18:02:00.000Z', runtime, notifier });
  assert.deepEqual(calls.map((call) => call.decision), ['confirm', 'escalate']);
  assert.equal(escalation.incidents[0].state, 'escalated');
});

test('a throwing confirmation sender returns the applied review and refusal receipt', () => {
  const runtime = createPipelineWatchRuntime();
  const withLead = { ...observation, responseLead: { id: 'lead-throwing-1', name: 'Lead One' } };
  const notifier = createResponseLeadNotifier({ send() { throw new Error('sender unavailable'); } });
  const initial = resolvePracticeReview({ incidents: [], dispatches: [] }, withLead, { operator: 'operator-1', reason: 'Review', reviewedAt: '2026-11-23T18:01:00.000Z', runtime, notifier });
  const result = confirmPracticeReview(initial, initial.incidents[0].id, { operator: 'operator-1', reason: 'Confirm', reviewedAt: '2026-11-23T18:02:00.000Z', runtime, notifier });
  assert.equal(result.incidents[0].state, 'confirmed');
  assert.equal(result.notificationReceipts.at(-1).sent, false);
  assert.equal(result.notificationReceipts.at(-1).reason, 'sender unavailable');
  assert.equal(runtime.auditStore.list().filter((event) => event.action === 'review_applied').length, 2);
});

test('a throwing escalation sender returns the applied review and refusal receipt', () => {
  const runtime = createPipelineWatchRuntime();
  const withLead = { ...observation, id: 'obs-throwing-escalation', responseLead: { id: 'lead-throwing-2', name: 'Lead Two' } };
  const notifier = { notify() { throw 'escalation unavailable'; } };
  const initial = resolvePracticeReview({ incidents: [], dispatches: [] }, withLead, { operator: 'operator-1', reason: 'Review', reviewedAt: '2026-11-23T18:01:00.000Z', runtime, notifier });
  const result = escalatePracticeReview(initial, initial.incidents[0].id, { operator: 'operator-1', reason: 'Escalate', reviewedAt: '2026-11-23T18:02:00.000Z', runtime, notifier });
  assert.equal(result.incidents[0].state, 'escalated');
  assert.equal(result.notificationReceipts.at(-1).sent, false);
  assert.equal(result.notificationReceipts.at(-1).reason, 'escalation unavailable');
  assert.equal(runtime.auditStore.list().filter((event) => event.action === 'review_applied').length, 2);
});
