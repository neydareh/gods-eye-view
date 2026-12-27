import { runPracticeResponse } from '../server/pipelineWatch/incidents/practiceResponse.js';

const observation = {
  id: 'pilot-check-observation',
  pipelineId: 'pipe-college-station',
  segmentId: 'segment-college-station-001',
  label: 'possible_spill',
  severity: 'high',
  confidence: 0.91,
  evidenceIds: ['pilot-check-evidence'],
  observedAt: '2026-12-26T18:00:10.000Z',
};
const evidence = {
  schemaVersion: 1,
  id: 'pilot-check-evidence',
  kind: 'field_photo',
  locator: 'fixture://college-station/pilot-check.jpg',
  sourceId: 'field-college-station-001',
  capturedAt: '2026-12-26T18:05:00.000Z',
  provenance: { sourceId: 'field-college-station-001', sourceTimestamp: '2026-12-26T18:05:00.000Z' },
};

const broken = process.env.PIPELINE_WATCH_PILOT_BREAK ?? '';
const checks = [];
const report = (workstream, status, message) => {
  checks.push({ workstream, status, message });
  console.log(`[${status}] ${workstream}: ${message}`);
};

let result;
try {
  result = runPracticeResponse({
    observation: broken === 'missing-fixture' ? null : observation,
    operator: 'pilot-operator',
    reviewReason: 'Pilot fixture review',
    approvalReason: 'Pilot fixture dispatch approval',
    fieldActor: 'pilot-field-actor',
    evidence,
    reviewedAt: '2026-12-26T18:01:00.000Z',
    approvedAt: '2026-12-26T18:02:00.000Z',
    updatedAt: '2026-12-26T18:06:00.000Z',
  });
} catch (error) {
  report('review', 'FAIL', `practice fixture could not be replayed: ${error.message}`);
  report('dispatch', 'NOT CHECKED', 'blocked because the review fixture did not open');
  report('closure', 'NOT CHECKED', 'blocked because the review fixture did not open');
  report('monitoring', 'NOT CHECKED', 'this script does not start a browser or server monitor');
  report('recovery', 'NOT CHECKED', 'restart persistence requires an operator-supervised process restart');
  console.log('OVERALL: FAIL');
  process.exitCode = 1;
}

if (result) {
  const reviewPass = result.afterConfirmation.incident.state === 'confirmed'
    && result.afterConfirmation.jobs.length === 0
    && result.afterConfirmation.approval === null
    && result.afterConfirmation.adapterCalls === 0;
  report('review', reviewPass ? 'PASS' : 'FAIL', reviewPass
    ? 'confirmed incident reached review state with 0 jobs, 0 approvals, and 0 adapter calls before approval'
    : `unexpected confirmation state=${result.afterConfirmation.incident.state}, jobs=${result.afterConfirmation.jobs.length}, adapterCalls=${result.afterConfirmation.adapterCalls}`);

  const dispatchPass = broken !== 'unapproved-dispatch'
    && result.afterApproval.jobs.length === 1
    && result.afterApproval.adapterCalls === 1
    && result.afterApproval.secondApproval === false;
  report('dispatch', dispatchPass ? 'PASS' : 'FAIL', dispatchPass
    ? 'separate approval created 1 job and made 1 reachable mock-adapter call; repeat approval was refused'
    : `expected 1 job and 1 adapter call, got jobs=${result.afterApproval.jobs.length}, adapterCalls=${result.afterApproval.adapterCalls}`);

  const closurePass = result.withoutEvidence.closed === false
    && result.withEvidence.closed === true
    && result.incident.responseState === 'closed';
  report('closure', closurePass ? 'PASS' : 'FAIL', closurePass
    ? 'missing evidence stayed open, then matching evidence closed the same incident'
    : `unexpected closure states withoutEvidence=${result.withoutEvidence.closed}, withEvidence=${result.withEvidence.closed}, final=${result.incident.responseState}`);
  report('monitoring', 'NOT CHECKED', 'this script does not start a browser or server monitor');
  report('recovery', 'NOT CHECKED', 'restart persistence requires an operator-supervised process restart');
  const failures = checks.filter((check) => check.status === 'FAIL');
  console.log(`OVERALL: ${failures.length ? 'FAIL' : 'PASS'} (${checks.filter((check) => check.status === 'PASS').length} checked, ${checks.filter((check) => check.status === 'NOT CHECKED').length} not checked)`);
  if (failures.length) process.exitCode = 1;
}
