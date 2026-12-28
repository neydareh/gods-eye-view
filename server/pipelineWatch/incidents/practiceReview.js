import { applyReview, createIncident, createReview } from '../../../src/pipelineWatch/contracts/incident.js';

function notifyReview(notifier, incident, decision) {
  if (typeof notifier?.notify !== 'function') return null;
  try {
    return notifier.notify(incident, decision);
  } catch (error) {
    const reason = typeof error === 'string' && error.trim()
      ? error.trim()
      : (error?.message || 'notification failed');
    return Object.freeze({ sent: false, reason });
  }
}

function appendNotification(state, receipt) {
  return receipt ? [...(state.notificationReceipts ?? []), receipt] : (state.notificationReceipts ?? []);
}

export function resolvePracticeReview(state, observation, { operator, reason, reviewedAt, runtime, notifier } = {}) {
  const incidents = state.incidents ?? [];
  const existing = incidents.find((incident) => incident.idempotencyKey === observation.id);
  if (existing) return { ...state, incidents, notificationReceipts: state.notificationReceipts ?? [] };
  const incident = createIncident({
    schemaVersion: 1, id: `incident-${observation.id}`, idempotencyKey: observation.id,
    pipelineId: observation.pipelineId, segmentId: observation.segmentId, type: observation.label,
    severity: observation.severity ?? 'high', confidence: observation.confidence,
    observationIds: [observation.id], evidenceIds: observation.evidenceIds ?? [], state: 'new',
    responseState: 'not_dispatched', createdAt: observation.observedAt,
    ...(observation.responseLead ? { responseLead: observation.responseLead } : {}),
    recommendedAction: 'Review visual evidence', audit: { createdBy: operator, createdAt: observation.observedAt },
  });
  const review = createReview({ schemaVersion: 1, id: `review-${observation.id}`, incidentId: incident.id, reviewer: operator, decision: 'acknowledge', reason, reviewedAt });
  if (!runtime?.applyReview) throw new TypeError('resolvePracticeReview requires a Pipeline Watch runtime');
  const reviewed = runtime.applyReview(incident, review);
  const notification = notifyReview(notifier, reviewed, 'acknowledge');
  return {
    ...state,
    incidents: [...incidents, reviewed],
    dispatches: state.dispatches ?? [],
    notificationReceipts: appendNotification(state, notification),
  };
}

export function applyPracticeReviewDecision(state, incidentId, decision, { operator, reason, reviewedAt, runtime, notifier } = {}) {
  const index = (state.incidents ?? []).findIndex((incident) => incident.id === incidentId);
  if (index < 0) throw new Error(`incident not found: ${incidentId}`);
  const incident = state.incidents[index];
  if (incident.reviews?.some((review) => review.decision === decision)) {
    return { ...state, incidents: state.incidents, notificationReceipts: state.notificationReceipts ?? [] };
  }
  const review = createReview({ schemaVersion: 1, id: `review-${decision}-${incidentId}`, incidentId, reviewer: operator, decision, reason, reviewedAt });
  if (!runtime?.applyReview) throw new TypeError('applyPracticeReviewDecision requires a Pipeline Watch runtime');
  const updated = runtime.applyReview(incident, review);
  const notification = notifyReview(notifier, updated, decision);
  const incidents = state.incidents.slice(); incidents[index] = updated;
  return { ...state, incidents, dispatches: state.dispatches ?? [], notificationReceipts: appendNotification(state, notification) };
}

export function confirmPracticeReview(state, incidentId, options = {}) {
  return applyPracticeReviewDecision(state, incidentId, 'confirm', options);
}

export function escalatePracticeReview(state, incidentId, options = {}) {
  return applyPracticeReviewDecision(state, incidentId, 'escalate', options);
}
