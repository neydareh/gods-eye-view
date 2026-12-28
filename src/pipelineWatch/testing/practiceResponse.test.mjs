import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runPracticeResponse } from '../../../server/pipelineWatch/incidents/practiceResponse.js';

const observation = {
  id: 'obs-practice-response-001',
  pipelineId: 'pipe-practice-001',
  segmentId: 'seg-practice-001-a',
  label: 'possible_spill',
  severity: 'high',
  confidence: 0.91,
  evidenceIds: ['evidence-practice-response-001'],
  observedAt: '2026-12-26T18:00:10.000Z',
};
const evidence = {
  schemaVersion: 1,
  id: 'evidence-practice-response-001',
  kind: 'field_photo',
  locator: 'fixture://field/practice-response-001.jpg',
  sourceId: 'field-practice-001',
  capturedAt: '2026-12-26T18:05:00.000Z',
  provenance: { sourceId: 'field-practice-001', sourceTimestamp: '2026-12-26T18:05:00.000Z' },
};

function run({ responseLead, notificationSender, state } = {}) {
  return runPracticeResponse({
    observation: responseLead ? { ...observation, responseLead } : observation,
    operator: 'operator-practice-1',
    reviewReason: 'Confirmed fixture evidence',
    approvalReason: 'Approved practice dispatch',
    fieldActor: 'field-practice-1',
    evidence,
    reviewedAt: '2026-12-26T18:01:00.000Z',
    approvedAt: '2026-12-26T18:02:00.000Z',
    updatedAt: '2026-12-26T18:06:00.000Z',
    notificationSender,
    state,
  });
}

test('confirmation alone creates no approval, job, or mock adapter call', () => {
  const result = run();
  assert.equal(result.afterConfirmation.incident.id, 'incident-obs-practice-response-001');
  assert.equal(result.afterConfirmation.incident.state, 'confirmed');
  assert.deepEqual(result.afterConfirmation.jobs, []);
  assert.equal(result.afterConfirmation.approval, null);
  assert.equal(result.afterConfirmation.adapterCalls, 0);
});

test('separate approval creates one job and one reachable mock call, with duplicate refusal', () => {
  const result = run();
  assert.equal(result.afterApproval.approval.approver, 'operator-practice-1');
  assert.equal(result.afterApproval.approval.reason, 'Approved practice dispatch');
  assert.equal(result.afterApproval.jobs.length, 1);
  assert.equal(result.afterApproval.jobs[0].incidentId, result.afterApproval.incident.id);
  assert.equal(result.afterApproval.adapterCalls, 1);
  assert.equal(result.afterApproval.secondApproval, false);
  assert.match(result.response.current().lines.join('\n'), /Approval: approval-/);
});

test('field closure uses the same incident, stays open without evidence, then closes with evidence', () => {
  const result = run();
  assert.equal(result.withoutEvidence.closed, false);
  assert.match(result.withoutEvidence.lines.join('\n'), /closure evidence reference is missing/);
  assert.equal(result.withEvidence.closed, true);
  assert.equal(result.withEvidence.evidenceId, evidence.id);
  assert.equal(result.incident.id, result.afterApproval.incident.id);
  assert.equal(result.incident.responseState, 'closed');
  assert.match(result.withEvidence.lines.join('\n'), /closed with field evidence evidence-practice-response-001/);
});

test('practice response is headless and the W1-006 adapter makes no external call', () => {
  const result = run();
  assert.equal(result.boundary.mode, 'headless');
  assert.match(result.boundary.fixture, /College Station/);
  assert.match(result.boundary.transport, /no external dispatch/);
});

test('full practice response reports one lead notification and no duplicate on replay', () => {
  const calls = [];
  const responseLead = { id: 'lead-practice-response-1', name: 'Lead One' };
  const inputs = { responseLead, notificationSender: (notification) => calls.push(notification) };
  const first = run(inputs);
  const replay = run({ ...inputs, state: first.state });
  assert.deepEqual(calls.map((call) => call.decision), ['confirm']);
  assert.deepEqual(first.notificationReceipts.map((receipt) => receipt.sent), [false, true]);
  assert.equal(replay.notificationReceipts.length, first.notificationReceipts.length);
  assert.equal(replay.afterApproval.reusedDispatch, true);
});

test('full practice response reports why no lead was notified', () => {
  const result = run({ notificationSender() { throw new Error('no notification should be sent'); } });
  assert.equal(result.notificationReceipts.length, 2);
  assert.equal(result.notificationReceipts.at(-1).reason, 'no assigned response lead is recorded');
  assert.equal(result.notifier.audit().length, 0);
});
