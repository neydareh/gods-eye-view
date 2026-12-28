import { createPipelineWatchRuntime } from '../runtime.js';
import { resolvePracticeReview, confirmPracticeReview } from './practiceReview.js';
import { createResponsePanel } from '../../../src/pipelineWatch/incidents/response.js';
import { createDispatchSender } from '../integrations/dispatchSend.js';
import { createMockDispatchAdapter } from '../../../data/pipeline-fixtures/dispatch/mockDispatch.js';
import { createResponseLeadNotifier } from '../integrations/notifications.js';

/**
 * Headless practice-run composition. It reuses the review, response, outbound
 * sender and W6-007 closure boundaries; the College Station fixture is not a
 * rendered screen here, and the mock adapter makes no external call.
 */
export function runPracticeResponse({
  observation,
  operator,
  reviewReason,
  approvalReason,
  fieldActor,
  evidence,
  reviewedAt,
  approvedAt,
  updatedAt,
  idempotencyKey = `practice-dispatch-${observation?.id}`,
  runtime = createPipelineWatchRuntime(),
  mockAdapter = createMockDispatchAdapter({ runtime, now: () => approvedAt }),
  notificationSender = () => {},
  overlayHost = { setEntries() {}, setVisible() {}, setRouteDetails() {} },
  state = { incidents: [], dispatches: [] },
} = {}) {
  if (!observation?.id) throw new TypeError('practice response requires an observation');
  if (!operator) throw new TypeError('practice response requires an operator');
  if (!evidence?.id) throw new TypeError('practice response requires closure evidence');

  let adapterCalls = 0;
  const adapter = {
    send(payload) {
      adapterCalls += 1;
      const result = mockAdapter.dispatch({ ...payload, operator, reason: approvalReason });
      return { state: 'queued', mockJob: result.job, fieldUpdate: result.fieldUpdate };
    },
  };
  const notifier = createResponseLeadNotifier({ send: notificationSender, now: () => reviewedAt });
  let runState = resolvePracticeReview(state, observation, {
    operator, reason: reviewReason, reviewedAt, runtime, notifier,
  });
  const reviewed = runState;
  const target = reviewed.incidents.find((incident) => incident.idempotencyKey === observation.id) ?? reviewed.incidents[0];
  runState = confirmPracticeReview(reviewed, target.id, {
    operator, reason: reviewReason, reviewedAt, runtime, notifier,
  });
  const reviewedIncident = runState.incidents.find((incident) => incident.id === target.id);

  const response = createResponsePanel({ overlayHost, now: () => approvedAt, evidenceRegistry: new Map([[evidence.id, evidence]]) });
  response.open(reviewedIncident, { reviews: reviewedIncident.reviews, jobs: [] });
  const sender = createDispatchSender({
    approvalRegistry: {
      get(id) {
        const approval = response.approvalStore.get(reviewedIncident.id);
        return approval?.id === id ? approval : undefined;
      },
    },
    adapter,
    now: () => approvedAt,
  });

  const afterConfirmation = Object.freeze({
    incident: reviewedIncident,
    jobs: Object.freeze([]),
    approval: null,
    adapterCalls,
  });

  const priorDispatch = (runState.dispatches ?? []).find((job) => job.idempotencyKey === idempotencyKey);
  let approvalEntry = null;
  let approval = null;
  let secondApproval = false;
  let dispatchJob = priorDispatch ?? null;

  if (!priorDispatch) {
    approvalEntry = response.current().incidentId ? response.open(reviewedIncident, { reviews: reviewedIncident.reviews, jobs: [] }).entry : null;
    const approvalRecorded = approvalEntry?.form?.submit({ approver: operator, reason: approvalReason });
    if (!approvalRecorded) throw new Error('practice approval was not recorded');
    approval = response.approvalStore.get(reviewedIncident.id);
    const dispatched = sender.send({
      incidentId: reviewedIncident.id,
      approvalId: approval.id,
      idempotencyKey,
      requestedAt: approvedAt,
    });
    if (!dispatched.accepted) throw new Error(dispatched.error?.message ?? 'practice dispatch was refused');
    secondApproval = approvalEntry.form.submit({ approver: operator, reason: approvalReason });
    dispatchJob = dispatched.job;
    runState = { ...runState, dispatches: [...(runState.dispatches ?? []), dispatchJob] };
  }

  const dispatchedIncident = Object.freeze({ ...reviewedIncident, responseState: 'dispatched' });
  response.open(dispatchedIncident, { reviews: dispatchedIncident.reviews, jobs: [dispatchJob] });
  const afterApproval = Object.freeze({
    incident: dispatchedIncident,
    approval,
    jobs: Object.freeze([dispatchJob]),
    secondApproval,
    adapterCalls,
    reusedDispatch: Boolean(priorDispatch),
  });

  const withoutEvidence = response.recordFieldUpdate({
    incidentId: dispatchedIncident.id,
    jobId: dispatchJob.id,
    actor: fieldActor,
    updatedAt,
  });
  const withEvidence = response.recordFieldUpdate({
    incidentId: dispatchedIncident.id,
    jobId: dispatchJob.id,
    actor: fieldActor,
    updatedAt,
    evidenceId: evidence.id,
  });
  const closedIncident = Object.freeze({ ...dispatchedIncident, ...withEvidence, responseState: withEvidence.closed ? 'closed' : dispatchedIncident.responseState });
  return Object.freeze({
    boundary: Object.freeze({
      mode: 'headless',
      fixture: 'College Station practice data; route layer starts disabled',
      transport: 'W1-006 mock adapter; no external dispatch occurs',
    }),
    afterConfirmation,
    afterApproval,
    withoutEvidence,
    withEvidence,
    incident: closedIncident,
    adapterCalls,
    notificationReceipts: Object.freeze([...(runState.notificationReceipts ?? [])]),
    state: runState,
    sender,
    response,
    notifier,
  });
}
