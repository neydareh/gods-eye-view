import {
  PIPELINE_WATCH_INCIDENT_STATES,
  PIPELINE_WATCH_RESPONSE_STATES,
  PIPELINE_WATCH_REVIEW_DECISIONS,
  PIPELINE_WATCH_SCHEMA_VERSION,
} from './version.js';
import { PipelineWatchContractError } from './pipeline.js';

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

function fail(code, field, message) { throw new PipelineWatchContractError(code, field, message); }
function object(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function clone(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  if (object(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
  return value;
}
function freeze(value) {
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  for (const entry of Object.values(value)) freeze(entry);
  return Object.freeze(value);
}
function id(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail('id_required', field, `${field} must be a non-empty string`);
}
function text(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail('text_required', field, `${field} must be a non-empty string`);
}
function list(value, field, required = true) {
  if (!Array.isArray(value) || (required && value.length === 0) || value.some((entry) => typeof entry !== 'string' || entry.trim() === '')) {
    fail('list_invalid', field, `${field} must contain non-empty string references`);
  }
}
function timestamp(value, field) {
  if (!((value instanceof Date && Number.isFinite(value.getTime())) || (typeof value === 'string' && Number.isFinite(Date.parse(value))))) {
    fail('timestamp_invalid', field, `${field} must be a valid timestamp`);
  }
}
function enumValue(value, field, values) {
  if (!values.includes(value)) fail('enum_invalid', field, `${field} must be one of ${values.join(', ')}`);
}
function confidence(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) fail('confidence_invalid', 'confidence', 'confidence must be a number in [0, 1]');
}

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
export function applyReview(incidentInput, reviewInput) {
  const incident = clone(incidentInput); const review = clone(reviewInput);
  validateIncident(incident); validateReview(review);
  if (review.incidentId !== incident.id) fail('incident_mismatch', 'incidentId', 'review incidentId must match incident id');
  const nextState = REVIEW_TRANSITIONS[incident.state]?.[review.decision];
  if (!nextState) fail('transition_invalid', 'decision', `cannot apply ${review.decision} while incident is ${incident.state}`);
  incident.state = nextState;
  incident.reviews = [...(incident.reviews ?? []), review];
  incident.audit = { ...incident.audit, updatedAt: review.reviewedAt, lastReviewer: review.reviewer };
  return freeze(incident);
}

export const createIncidentRecord = createIncident;
export const createReviewRecord = createReview;
export const validateIncidentRecord = validateIncident;
export const validateReviewRecord = validateReview;
