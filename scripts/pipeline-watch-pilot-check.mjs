import { runPracticeResponse } from '../server/pipelineWatch/incidents/practiceResponse.js';
import { createPipelineWatchRuntime } from '../server/pipelineWatch/runtime.js';
import { resolvePracticeReview, confirmPracticeReview } from '../server/pipelineWatch/incidents/practiceReview.js';
import { createDispatchSender } from '../server/pipelineWatch/integrations/dispatchSend.js';

const observation = {
  id: 'pilot-check-observation',
  pipelineId: 'pipe-college-station',
  segmentId: 'segment-college-station-001',
  label: 'possible_spill',
  severity: 'high',
  confidence: 0.91,
  evidenceIds: ['pilot-check-evidence'],
  responseLead: { id: 'pilot-response-lead', name: 'Pilot Response Lead' },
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
const supportedBreaks = new Set(['', 'missing-fixture', 'wrong-segment', 'unapproved-dispatch']);
const checks = [];
let observedNotificationCount = 0;
const report = (stage, workstream, status, message) => {
  checks.push({ stage, workstream, status, message });
  console.log(`[${status}] ${stage} (${workstream}): ${message}`);
};

function reportBlocked(reason) {
  report('dispatch', 'W6-005', 'NOT CHECKED', reason);
  report('closure', 'W6-007', 'NOT CHECKED', reason);
  report('monitoring', 'W7-006', 'NOT CHECKED', 'this script does not start a browser or server monitor');
  report('recovery', 'W7-006', 'NOT CHECKED', 'restart persistence requires an operator-supervised process restart');
}

function unapprovedReplay() {
  const runtime = createPipelineWatchRuntime();
  let state = { incidents: [], dispatches: [] };
  state = resolvePracticeReview(state, observation, { operator: 'pilot-operator', reason: 'Pilot fixture review', reviewedAt: '2026-12-26T18:01:00.000Z', runtime });
  state = confirmPracticeReview(state, state.incidents[0].id, { operator: 'pilot-operator', reason: 'Pilot fixture review', reviewedAt: '2026-12-26T18:01:00.000Z', runtime });
  let adapterCalls = 0;
  const sender = createDispatchSender({
    approvalRegistry: { get() { return undefined; } },
    adapter: { send() { adapterCalls += 1; return { state: 'queued' }; } },
  });
  const dispatch = sender.send({ incidentId: state.incidents[0].id, approvalId: 'approval-not-recorded', idempotencyKey: 'pilot-unapproved' });
  return {
    afterConfirmation: { incident: state.incidents[0], jobs: [], approval: null, adapterCalls },
    dispatch, jobs: [], adapterCalls,
  };
}

if (!supportedBreaks.has(broken)) {
  console.error(`Unknown PIPELINE_WATCH_PILOT_BREAK=${broken}; supported values: missing-fixture, wrong-segment, unapproved-dispatch`);
  console.log('OVERALL: FAIL (0 pass, 1 fail, 0 not checked; 1 reported)');
  process.exitCode = 1;
}

let result;
if (supportedBreaks.has(broken)) try {
  if (broken === 'unapproved-dispatch') {
    result = unapprovedReplay();
  } else {
    const replayObservation = broken === 'missing-fixture' ? null : { ...observation, segmentId: broken === 'wrong-segment' ? 'segment-not-in-pilot-fixture' : observation.segmentId };
    if (replayObservation && replayObservation.segmentId !== observation.segmentId) throw new Error(`wrong segment ${replayObservation.segmentId}; expected ${observation.segmentId}`);
    const notifications = [];
    observedNotificationCount = 0;
    result = runPracticeResponse({
      observation: replayObservation,
      operator: 'pilot-operator',
      reviewReason: 'Pilot fixture review',
      approvalReason: 'Pilot fixture dispatch approval',
      fieldActor: 'pilot-field-actor',
      evidence,
      reviewedAt: '2026-12-26T18:01:00.000Z',
      approvedAt: '2026-12-26T18:02:00.000Z',
      updatedAt: '2026-12-26T18:06:00.000Z',
      notificationSender: (notification) => { notifications.push(notification); observedNotificationCount += 1; },
    });
  }
} catch (error) {
  report('review', 'W5-010', 'FAIL', `practice fixture could not be replayed: ${error.message}`);
  reportBlocked('blocked because the review fixture did not open');
  console.log('OVERALL: FAIL (0 pass, 1 fail, 4 not checked; 5 reported)');
  process.exitCode = 1;
}

if (result) {
  const successfulReceipts = result.notificationReceipts?.filter((receipt) => receipt.sent).length ?? 0;
  const notificationCountMatches = observedNotificationCount === successfulReceipts;
  const reviewPass = result.afterConfirmation.incident.state === 'confirmed'
    && result.afterConfirmation.jobs.length === 0
    && result.afterConfirmation.approval === null
    && result.afterConfirmation.adapterCalls === 0
    && notificationCountMatches;
  report('review', 'W5-010', reviewPass ? 'PASS' : 'FAIL', reviewPass
    ? `confirmed incident reached review state with 0 jobs, 0 approvals, 0 adapter calls, notifications=${observedNotificationCount}`
    : `unexpected confirmation state=${result.afterConfirmation.incident.state}, jobs=${result.afterConfirmation.jobs.length}, adapterCalls=${result.afterConfirmation.adapterCalls}, notifications=${observedNotificationCount}, successfulReceipts=${successfulReceipts}`);

  const dispatchPass = broken !== 'unapproved-dispatch'
    && result.afterApproval.jobs.length === 1 && result.afterApproval.adapterCalls === 1 && result.afterApproval.secondApproval === false;
  report('dispatch', 'W6-005', dispatchPass ? 'PASS' : 'FAIL', dispatchPass
    ? 'separate approval created 1 job and made 1 reachable mock-adapter call; repeat approval was refused'
    : broken === 'unapproved-dispatch'
    ? `injected unapproved dispatch was refused with ${result.dispatch?.error?.code}; observed jobs=${result.jobs.length}, adapterCalls=${result.adapterCalls}`
    : `observed accepted=${result.dispatch?.accepted ?? 'unknown'}, jobs=${result.afterApproval?.jobs.length ?? result.jobs?.length ?? 'unknown'}, adapterCalls=${result.afterApproval?.adapterCalls ?? result.adapterCalls}`);

  const closurePass = !broken && result.withoutEvidence.closed === false
    && result.withEvidence.closed === true
    && result.incident.responseState === 'closed';
  report('closure', 'W6-007', closurePass ? 'PASS' : 'NOT CHECKED', closurePass
    ? 'missing evidence stayed open, then matching evidence closed the same incident'
    : 'blocked because this replay break did not produce a closure path');
  report('monitoring', 'W7-006', 'NOT CHECKED', 'this script does not start a browser or server monitor');
  report('recovery', 'W7-006', 'NOT CHECKED', 'restart persistence requires an operator-supervised process restart');
  const failures = checks.filter((check) => check.status === 'FAIL');
  const passes = checks.filter((check) => check.status === 'PASS').length;
  const notChecked = checks.filter((check) => check.status === 'NOT CHECKED').length;
  console.log(`OVERALL: ${failures.length ? 'FAIL' : 'PASS'} (${passes} pass, ${failures.length} fail, ${notChecked} not checked; ${checks.length} reported)`);
  if (failures.length) process.exitCode = 1;
}
