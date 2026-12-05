import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAuditEventWriter } from './events.js';
import { applyReview, createIncident, createReview } from '../../../src/pipelineWatch/contracts/incident.js';
import { createDispatchApproval, createDispatchJob } from '../../../src/pipelineWatch/contracts/dispatch.js';

const incident = createIncident({ schemaVersion: 1, id: 'incident-audit', idempotencyKey: 'obs-audit', pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a', type: 'possible_spill', severity: 'high', confidence: 0.9, observationIds: ['obs-audit'], evidenceIds: ['evidence-audit'], state: 'new', responseState: 'not_dispatched', createdAt: '2026-11-23T18:00:00.000Z', recommendedAction: 'Review evidence', audit: { createdBy: 'fixture', createdAt: '2026-11-23T18:00:00.000Z' } });

test('applyReview appends a frozen review event', () => {
  const writer = createAuditEventWriter();
  const review = createReview({ schemaVersion: 1, id: 'review-audit', incidentId: incident.id, reviewer: 'operator-1', decision: 'acknowledge', reason: 'Investigate', reviewedAt: '2026-11-23T18:01:00.000Z' });
  applyReview(incident, review, { auditWriter: writer });
  const [event] = writer.events();
  assert.equal(event.action, 'review_applied'); assert.equal(event.entityId, incident.id); assert.equal(event.actor, 'operator-1');
  assert.equal(event.sequence, 1); assert.equal(Object.isFrozen(event), true);
});

test('createDispatchJob appends a monotonic dispatch event', () => {
  const writer = createAuditEventWriter();
  const approval = createDispatchApproval({ schemaVersion: 1, id: 'approval-audit', incidentId: incident.id, operator: 'operator-2', approvedAt: '2026-11-23T18:05:00.000Z', reason: 'Dispatch' });
  createDispatchJob({ schemaVersion: 1, id: 'job-audit', incidentId: incident.id, approvalId: approval.id, idempotencyKey: 'dispatch-audit', state: 'queued', createdAt: '2026-11-23T18:05:01.000Z' }, approval, { auditWriter: writer });
  const [event] = writer.events();
  assert.deepEqual({ action: event.action, entityId: event.entityId, actor: event.actor, sequence: event.sequence }, { action: 'dispatch_created', entityId: 'job-audit', actor: 'operator-2', sequence: 1 });
});
