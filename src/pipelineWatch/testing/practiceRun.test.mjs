import assert from 'node:assert/strict';
import test from 'node:test';
import { runPracticeResponse } from '../../../server/pipelineWatch/incidents/practiceResponse.js';
import { createPipelineWatchRuntime } from '../../../server/pipelineWatch/runtime.js';

const observation = {
  id: 'obs-stage1-001',
  pipelineId: 'pipe-college-station',
  segmentId: 'seg-college-station-001',
  label: 'possible_spill',
  severity: 'high',
  confidence: 0.91,
  evidenceIds: ['evidence-stage1-001'],
  observedAt: '2026-12-26T18:00:10.000Z',
};

const evidence = {
  schemaVersion: 1,
  id: 'evidence-stage1-001',
  kind: 'field_photo',
  locator: 'fixture://college-station/field-stage1-001.jpg',
  sourceId: 'field-college-station-001',
  capturedAt: '2026-12-26T18:05:00.000Z',
  provenance: { sourceId: 'field-college-station-001', sourceTimestamp: '2026-12-26T18:05:00.000Z' },
};

test('Stage 1 practice run confirms, dispatches once, and closes only with evidence', () => {
  const result = runPracticeResponse({
    observation,
    operator: 'operator-stage1',
    reviewReason: 'Confirmed College Station fixture evidence',
    approvalReason: 'Approved Stage 1 practice dispatch',
    fieldActor: 'field-stage1',
    evidence,
    reviewedAt: '2026-12-26T18:01:00.000Z',
    approvedAt: '2026-12-26T18:02:00.000Z',
    updatedAt: '2026-12-26T18:06:00.000Z',
  });

  assert.equal(result.afterConfirmation.incident.state, 'confirmed', 'review then confirmation must reach confirmed state');
  assert.equal(result.afterConfirmation.jobs.length, 0, 'confirmation alone must have zero dispatch jobs');
  assert.equal(result.afterConfirmation.approval, null, 'confirmation alone must have no recorded approval');
  assert.equal(result.afterConfirmation.adapterCalls, 0, 'confirmation alone must call the reachable mock adapter zero times');

  assert.equal(result.afterApproval.jobs.length, 1, 'separate approval must create exactly one dispatch job');
  assert.equal(result.afterApproval.adapterCalls, 1, 'separate approval must call the mock adapter exactly once');
  assert.equal(result.afterApproval.secondApproval, false, 'a repeated approval must be refused');
  assert.equal(result.withoutEvidence.closed, false, 'the incident must remain open without closure evidence');
  assert.match(result.withoutEvidence.lines.join('\n'), /closure evidence reference is missing/, 'open refusal must name missing closure evidence');

  assert.equal(result.withEvidence.closed, true, 'matching field closure evidence must close the incident');
  assert.equal(result.withEvidence.evidenceId, evidence.id, 'closure must retain the supplied evidence id');
  assert.equal(result.incident.id, result.afterApproval.incident.id, 'closure must update the reviewed incident, not create a copy');
  assert.equal(result.incident.responseState, 'closed', 'the reviewed incident must end closed');
  assert.equal(result.adapterCalls, 1, 'the full run must contain exactly one mock adapter call');
  assert.equal(result.boundary.mode, 'headless', 'Stage 1 is a headless rehearsal');
  assert.match(result.boundary.transport, /no external dispatch/, 'the rehearsal must not claim a real transport');
});

test('the practice run records confirmation and approval as separate audit events', () => {
  const runtime = createPipelineWatchRuntime();
  const result = runPracticeResponse({
    observation,
    operator: 'operator-stage1',
    reviewReason: 'Confirmed College Station fixture evidence',
    approvalReason: 'Approved Stage 1 practice dispatch',
    fieldActor: 'field-stage1',
    evidence,
    reviewedAt: '2026-12-26T18:01:00.000Z',
    approvedAt: '2026-12-26T18:02:00.000Z',
    updatedAt: '2026-12-26T18:06:00.000Z',
    runtime,
  });

  const events = runtime.auditStore.list();
  const incidentId = result.incident.id;
  const confirmations = events.filter((event) => event.action === 'review_applied' && event.incidentId === incidentId);
  const approvals = events.filter((event) => event.action === 'dispatch_created' && event.incidentId === incidentId);

  assert.equal(confirmations.length, 2, 'acknowledge and confirm must both be audited');
  assert.deepEqual(confirmations.map((event) => event.sequence), [1, 2], 'review events must be written in review order');
  assert.equal(approvals.length, 1, 'the single approved dispatch must be audited once');
  assert.notEqual(confirmations[0].entityType, approvals[0].entityType, 'confirmation and approval are different records, not one relabelled');
  assert.notEqual(confirmations[0].entityId, approvals[0].entityId, 'confirmation is audited against the incident and approval against the dispatch job');
  assert.equal(confirmations[0].actor, 'operator-stage1', 'review events name the reviewing operator');
  assert.equal(approvals[0].actor, 'operator-stage1', 'the approval event names the operator who approved, not the adapter default');
  assert.notEqual(approvals[0].entityId, confirmations[0].entityId, 'approval is audited against the job it created');
  assert.equal(approvals[0].occurredAt, '2026-12-26T18:02:00.000Z', 'the approval event keeps the approval time');
  assert.equal(events.length, 3, 'the practice run must write exactly three audit events');
});

test('replaying the same inputs against the same state adds no duplicate records', () => {
  const runtime = createPipelineWatchRuntime();
  const state = { incidents: [], dispatches: [] };
  const inputs = {
    observation,
    operator: 'operator-stage1',
    reviewReason: 'Confirmed College Station fixture evidence',
    approvalReason: 'Approved Stage 1 practice dispatch',
    fieldActor: 'field-stage1',
    evidence,
    reviewedAt: '2026-12-26T18:01:00.000Z',
    approvedAt: '2026-12-26T18:02:00.000Z',
    updatedAt: '2026-12-26T18:06:00.000Z',
    runtime,
    state,
  };

  const first = runPracticeResponse(inputs);
  const eventsAfterFirst = runtime.auditStore.list().length;
  const second = runPracticeResponse({ ...inputs, state: first.state });

  assert.equal(second.state.incidents.length, 1, 'a replay must not open a second incident');
  assert.equal(second.state.dispatches.length, 1, 'a replay must not create a second dispatch job');
  assert.equal(second.afterApproval.reusedDispatch, true, 'the replay must reuse the recorded dispatch instead of dispatching again');
  assert.equal(second.afterApproval.jobs[0].id, first.afterApproval.jobs[0].id, 'the replayed dispatch must be the same job');
  assert.equal(second.adapterCalls, 0, 'a replay must not reach the adapter again');
  assert.equal(runtime.auditStore.list().length, eventsAfterFirst, 'a replay must add no audit events');
  assert.equal(second.incident.state !== undefined, true, 'the replayed run must still resolve an incident');
  assert.equal(second.incident.id, first.incident.id, 'the replay must resolve the incident already on record');
  assert.deepEqual(second.state.incidents[0].reviews.map((review) => review.decision), ['acknowledge', 'confirm'], 'a replay must not repeat review decisions');
});
