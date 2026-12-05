import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAuditEventStore, createAuditEventWriter } from './events.js';
import { applyReview, createIncident, createReview } from '../../../src/pipelineWatch/contracts/incident.js';
import { createDispatchApproval, createDispatchJob } from '../../../src/pipelineWatch/contracts/dispatch.js';
import { createPipelineWatchRuntime } from '../runtime.js';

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

test('separate writers and stores isolate independent review operations', () => {
  const writerA = createAuditEventWriter({ store: createAuditEventStore() });
  const writerB = createAuditEventWriter({ store: createAuditEventStore() });
  const reviewA = createReview({ schemaVersion: 1, id: 'review-a', incidentId: incident.id, reviewer: 'a', decision: 'acknowledge', reason: 'A', reviewedAt: '2026-11-23T18:01:00.000Z' });
  const reviewB = createReview({ schemaVersion: 1, id: 'review-b', incidentId: incident.id, reviewer: 'b', decision: 'acknowledge', reason: 'B', reviewedAt: '2026-11-23T18:02:00.000Z' });
  applyReview(incident, reviewA, { auditWriter: writerA });
  applyReview(incident, reviewB, { auditWriter: writerB });
  assert.equal(writerA.events()[0].actor, 'a');
  assert.equal(writerB.events()[0].actor, 'b');
  assert.equal(writerA.events()[0].sequence, 1);
  assert.equal(writerB.events()[0].sequence, 1);
});

test('a store owns sequence and freezes direct appends across writers', () => {
  const store = createAuditEventStore();
  const writerA = createAuditEventWriter({ store, actor: 'a' });
  const writerB = createAuditEventWriter({ store, actor: 'b' });
  const first = writerA.append({ action: 'first', entityType: 'incident', entityId: 'i-1' });
  const second = writerB.append({ action: 'second', entityType: 'dispatch', entityId: 'd-1' });
  assert.deepEqual([first.sequence, second.sequence], [1, 2]);
  const raw = { action: 'direct', nested: { value: 1 } };
  const direct = store.append(raw);
  assert.equal(direct.sequence, 3);
  assert.equal(Object.isFrozen(direct), true);
  assert.equal(Object.isFrozen(direct.nested), true);
  assert.throws(() => { direct.nested.value = 2; }, TypeError);
  assert.equal(direct.nested.value, 1);
});

test('contract calls reject a missing writer instead of discarding events', () => {
  const review = createReview({ schemaVersion: 1, id: 'review-default', incidentId: incident.id, reviewer: 'operator-3', decision: 'acknowledge', reason: 'Default', reviewedAt: '2026-11-23T18:03:00.000Z' });
  assert.throws(() => applyReview(incident, review), /requires an auditWriter/);
});

test('runtime wiring retains review and dispatch events in order', () => {
  const runtime = createPipelineWatchRuntime();
  const review = createReview({ schemaVersion: 1, id: 'review-runtime', incidentId: incident.id, reviewer: 'operator-runtime', decision: 'acknowledge', reason: 'Runtime review', reviewedAt: '2026-11-23T18:04:00.000Z' });
  runtime.applyReview(incident, review);
  const approval = createDispatchApproval({ schemaVersion: 1, id: 'approval-runtime', incidentId: incident.id, operator: 'operator-runtime', approvedAt: '2026-11-23T18:05:00.000Z', reason: 'Runtime dispatch' });
  runtime.createDispatchJob({ schemaVersion: 1, id: 'job-runtime', incidentId: incident.id, approvalId: approval.id, idempotencyKey: 'runtime-dispatch', state: 'queued', createdAt: '2026-11-23T18:05:01.000Z' }, approval);
  const events = runtime.auditStore.list();
  assert.deepEqual(events.map((event) => event.action), ['review_applied', 'dispatch_created']);
  assert.deepEqual(events.map((event) => event.sequence), [1, 2]);
  assert.ok(events.every((event) => Object.isFrozen(event)));
});
