import { applyReview, createIncident, createReview } from '../../../src/pipelineWatch/contracts/incident.js';

export function resolvePracticeReview(state, observation, { operator, reason, reviewedAt, runtime }) {
  const incidents = state.incidents ?? [];
  const existing = incidents.find((incident) => incident.idempotencyKey === observation.id);
  if (existing) return { ...state, incidents };
  const incident = createIncident({
    schemaVersion: 1, id: `incident-${observation.id}`, idempotencyKey: observation.id,
    pipelineId: observation.pipelineId, segmentId: observation.segmentId, type: observation.label,
    severity: observation.severity ?? 'high', confidence: observation.confidence,
    observationIds: [observation.id], evidenceIds: observation.evidenceIds ?? [], state: 'new',
    responseState: 'not_dispatched', createdAt: observation.observedAt,
    recommendedAction: 'Review visual evidence', audit: { createdBy: operator, createdAt: observation.observedAt },
  });
  const review = createReview({ schemaVersion: 1, id: `review-${observation.id}`, incidentId: incident.id, reviewer: operator, decision: 'acknowledge', reason, reviewedAt });
  if (!runtime?.applyReview) throw new TypeError('resolvePracticeReview requires a Pipeline Watch runtime');
  const reviewed = runtime.applyReview(incident, review);
  return { ...state, incidents: [...incidents, reviewed], dispatches: state.dispatches ?? [] };
}

export function confirmPracticeReview(state, incidentId, { operator, reason, reviewedAt, runtime }) {
  const index = (state.incidents ?? []).findIndex((incident) => incident.id === incidentId);
  if (index < 0) throw new Error(`incident not found: ${incidentId}`);
  const incident = state.incidents[index];
  if (incident.reviews?.some((review) => review.decision === 'confirm')) return { ...state, incidents: state.incidents };
  const review = createReview({ schemaVersion: 1, id: `review-confirm-${incidentId}`, incidentId, reviewer: operator, decision: 'confirm', reason, reviewedAt });
  if (!runtime?.applyReview) throw new TypeError('confirmPracticeReview requires a Pipeline Watch runtime');
  const updated = runtime.applyReview(incident, review);
  const incidents = state.incidents.slice(); incidents[index] = updated;
  return { ...state, incidents, dispatches: state.dispatches ?? [] };
}
