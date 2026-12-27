import assert from 'node:assert/strict';
import test from 'node:test';
import { runPracticeResponse } from '../../../server/pipelineWatch/incidents/practiceResponse.js';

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
