import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyReview, createIncident, createReview, PIPELINE_WATCH_SEVERITIES } from './incident.js';
import { PIPELINE_WATCH_SCHEMA_VERSION } from './version.js';
import { PipelineWatchContractError } from './pipeline.js';
import { createAuditEventWriter } from '../../../server/pipelineWatch/audit/events.js';

const reviewIncident = (incident, review) => applyReview(incident, review, { auditWriter: createAuditEventWriter() });

const incidentInput = {
  schemaVersion: PIPELINE_WATCH_SCHEMA_VERSION, id: 'incident-001', idempotencyKey: 'obs-001', pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a',
  type: 'possible_spill', severity: 'high', confidence: 0.91, observationIds: ['obs-001'], evidenceIds: ['evidence-001'], state: 'new', responseState: 'not_dispatched',
  createdAt: '2026-11-23T18:00:00.000Z', recommendedAction: 'Review visual and thermal evidence', audit: { createdBy: 'fixture', createdAt: '2026-11-23T18:00:00.000Z' },
};

test('creates incidents with source references and audit fields', () => {
  const incident = createIncident(incidentInput);
  assert.deepEqual(incident, incidentInput); assert.equal(Object.isFrozen(incident), true); assert.equal(Object.isFrozen(incident.audit), true);
  assert.deepEqual(PIPELINE_WATCH_SEVERITIES, ['low', 'medium', 'high', 'critical']);
});

test('applies valid reviews without changing response state', () => {
  const review = createReview({ schemaVersion: 1, id: 'review-001', incidentId: incidentInput.id, reviewer: 'operator-1', decision: 'acknowledge', reason: 'Investigating source evidence', reviewedAt: '2026-11-23T18:01:00.000Z' });
  const acknowledged = reviewIncident(incidentInput, review);
  assert.equal(acknowledged.state, 'acknowledged'); assert.equal(acknowledged.responseState, 'not_dispatched'); assert.equal(acknowledged.reviews.length, 1);
});

test('preserves review history through confirmation', () => {
  const first = createReview({ schemaVersion: 1, id: 'review-ack-001', incidentId: incidentInput.id, reviewer: 'operator-1', decision: 'acknowledge', reason: 'Investigating source evidence', reviewedAt: '2026-11-23T18:01:00.000Z' });
  const second = createReview({ schemaVersion: 1, id: 'review-confirm-001', incidentId: incidentInput.id, reviewer: 'operator-2', decision: 'confirm', reason: 'Evidence confirmed', reviewedAt: '2026-11-23T18:02:00.000Z' });
  const acknowledged = reviewIncident(incidentInput, first);
  const confirmed = reviewIncident(acknowledged, second);
  assert.deepEqual(confirmed.reviews.map((review) => review.id), ['review-ack-001', 'review-confirm-001']);
  assert.equal(confirmed.responseState, 'not_dispatched');
});

test('reopens a confirmed incident while preserving every review', () => {
  const reviews = [
    createReview({ schemaVersion: 1, id: 'review-reopen-ack-001', incidentId: incidentInput.id, reviewer: 'operator-1', decision: 'acknowledge', reason: 'Investigating source evidence', reviewedAt: '2026-11-23T18:01:00.000Z' }),
    createReview({ schemaVersion: 1, id: 'review-reopen-confirm-001', incidentId: incidentInput.id, reviewer: 'operator-2', decision: 'confirm', reason: 'Evidence confirmed', reviewedAt: '2026-11-23T18:02:00.000Z' }),
    createReview({ schemaVersion: 1, id: 'review-reopen-more-001', incidentId: incidentInput.id, reviewer: 'operator-3', decision: 'more_review', reason: 'Requesting additional evidence', reviewedAt: '2026-11-23T18:03:00.000Z' }),
  ];
  const acknowledged = reviewIncident(incidentInput, reviews[0]);
  const confirmed = reviewIncident(acknowledged, reviews[1]);
  const reopened = reviewIncident(confirmed, reviews[2]);

  assert.equal(reopened.state, 'more_review');
  assert.deepEqual(reopened.reviews.map((review) => review.id), reviews.map((review) => review.id));
  assert.equal(reopened.responseState, 'not_dispatched');
});

test('reopens an escalated incident while preserving review history', () => {
  const acknowledge = createReview({ schemaVersion: 1, id: 'review-escalated-ack-001', incidentId: incidentInput.id, reviewer: 'operator-1', decision: 'acknowledge', reason: 'Investigating source evidence', reviewedAt: '2026-11-23T18:01:00.000Z' });
  const escalate = createReview({ schemaVersion: 1, id: 'review-escalated-escalate-001', incidentId: incidentInput.id, reviewer: 'operator-2', decision: 'escalate', reason: 'Requires supervisor review', reviewedAt: '2026-11-23T18:02:00.000Z' });
  const reopen = createReview({ schemaVersion: 1, id: 'review-escalated-more-001', incidentId: incidentInput.id, reviewer: 'operator-3', decision: 'more_review', reason: 'Requesting additional evidence', reviewedAt: '2026-11-23T18:03:00.000Z' });
  const escalated = reviewIncident(reviewIncident(incidentInput, acknowledge), escalate);
  const reopened = reviewIncident(escalated, reopen);

  assert.equal(reopened.state, 'more_review');
  assert.deepEqual(reopened.reviews.map((review) => review.id), [acknowledge.id, escalate.id, reopen.id]);
  assert.equal(reopened.responseState, 'not_dispatched');
});

test('rejects invalid state transitions and malformed review fields', () => {
  const review = { schemaVersion: 1, id: 'review-002', incidentId: incidentInput.id, reviewer: 'operator-1', decision: 'confirm', reason: 'Confirmed', reviewedAt: '2026-11-23T18:02:00.000Z' };
  assert.throws(() => reviewIncident(incidentInput, review), (error) => error instanceof PipelineWatchContractError && error.code === 'transition_invalid');
  assert.throws(() => createReview({ ...review, reviewer: '' }), /reviewer must be a non-empty string/);
  assert.throws(() => createIncident({ ...incidentInput, severity: 'unknown' }), /severity must be one of/);
  assert.throws(() => createIncident({ ...incidentInput, audit: {} }), /audit\.createdBy must be a non-empty string/);
  assert.throws(() => createIncident({ ...incidentInput, audit: { createdBy: 'fixture' } }), /audit\.createdAt must be a valid timestamp/);
});
