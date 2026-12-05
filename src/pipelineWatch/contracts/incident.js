import {
  PIPELINE_WATCH_INCIDENT_STATES,
  PIPELINE_WATCH_RESPONSE_STATES,
  PIPELINE_WATCH_REVIEW_DECISIONS,
  PIPELINE_WATCH_SCHEMA_VERSION,
} from './version.js';
import { clone, deepFreeze, fail, isPlainObject, requireConfidence, requireEnum, requireId, requireStringList, requireText, validateTimestamp } from './validation.js';
import { defaultAuditEventWriter } from '../../../server/pipelineWatch/audit/events.js';

export const PIPELINE_WATCH_SEVERITIES = Object.freeze(['low', 'medium', 'high', 'critical']);

const REVIEW_TRANSITIONS = Object.freeze({
  new: Object.freeze({ acknowledge: 'acknowledged' }),
  acknowledged: Object.freeze({
    confirm: 'confirmed', dismiss: 'dismissed', escalate: 'escalated', more_review: 'more_review',
  }),
  more_review: Object.freeze({
    confirm: 'confirmed', dismiss: 'dismissed', escalate: 'escalated', more_review: 'more_review',
  }),
  confirmed: Object.freeze({ more_review: 'more_review' }),
  escalated: Object.freeze({ more_review: 'more_review' }),
  dismissed: Object.freeze({ more_review: 'more_review' }),
});
const REVIEW_DECISIONS = Object.freeze(['acknowledge', ...PIPELINE_WATCH_REVIEW_DECISIONS]);

const freeze = deepFreeze;
const id = requireId;
const text = requireText;
const list = requireStringList;
const timestamp = validateTimestamp;
const enumValue = requireEnum;
const confidence = requireConfidence;
const object = isPlainObject;

export function validateIncident(incident) {
  if (!object(incident)) fail('record_required', 'incident', 'incident must be an object');
  if (incident.schemaVersion !== PIPELINE_WATCH_SCHEMA_VERSION) fail('schema_version_invalid', 'schemaVersion', `schemaVersion must be ${PIPELINE_WATCH_SCHEMA_VERSION}`);
  id(incident.id, 'id'); id(incident.idempotencyKey, 'idempotencyKey'); id(incident.pipelineId, 'pipelineId'); id(incident.segmentId, 'segmentId');
  text(incident.type, 'type'); enumValue(incident.severity, 'severity', PIPELINE_WATCH_SEVERITIES); confidence(incident.confidence);
  list(incident.observationIds ?? incident.sourceObservationIds, 'observationIds');
  list(incident.evidenceIds ?? incident.sourceEvidenceIds, 'evidenceIds', false);
  enumValue(incident.state, 'state', PIPELINE_WATCH_INCIDENT_STATES);
  enumValue(incident.responseState, 'responseState', PIPELINE_WATCH_RESPONSE_STATES);
  timestamp(incident.createdAt, 'createdAt');
  text(incident.recommendedAction, 'recommendedAction');
  if (!object(incident.audit)) fail('record_required', 'audit', 'audit must be an object');
  id(incident.audit.createdBy, 'audit.createdBy');
  timestamp(incident.audit.createdAt, 'audit.createdAt');
  return incident;
}

export function validateReview(review) {
  if (!object(review)) fail('record_required', 'review', 'review must be an object');
  if (review.schemaVersion !== PIPELINE_WATCH_SCHEMA_VERSION) fail('schema_version_invalid', 'schemaVersion', `schemaVersion must be ${PIPELINE_WATCH_SCHEMA_VERSION}`);
  id(review.id, 'id'); id(review.incidentId, 'incidentId'); id(review.reviewer, 'reviewer');
  enumValue(review.decision, 'decision', REVIEW_DECISIONS); text(review.reason, 'reason'); timestamp(review.reviewedAt, 'reviewedAt');
  return review;
}

export function createIncident(input) {
  const incident = clone(input); validateIncident(incident); return freeze(incident);
}
export function createReview(input) {
  const review = clone(input); validateReview(review); return freeze(review);
}
export function applyReview(incidentInput, reviewInput, { auditWriter = defaultAuditEventWriter } = {}) {
  const incident = clone(incidentInput); const review = clone(reviewInput);
  validateIncident(incident); validateReview(review);
  if (review.incidentId !== incident.id) fail('incident_mismatch', 'incidentId', 'review incidentId must match incident id');
  const nextState = REVIEW_TRANSITIONS[incident.state]?.[review.decision];
  if (!nextState) fail('transition_invalid', 'decision', `cannot apply ${review.decision} while incident is ${incident.state}`);
  incident.state = nextState;
  incident.reviews = [...(incident.reviews ?? []), review];
  incident.audit = { ...incident.audit, updatedAt: review.reviewedAt, lastReviewer: review.reviewer };
  auditWriter.append({ action: 'review_applied', entityType: 'incident', entityId: incident.id, incidentId: incident.id, actor: review.reviewer, occurredAt: review.reviewedAt });
  return freeze(incident);
}

export const createIncidentRecord = createIncident;
export const createReviewRecord = createReview;
export const validateIncidentRecord = validateIncident;
export const validateReviewRecord = validateReview;
