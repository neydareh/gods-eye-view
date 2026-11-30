import { PIPELINE_WATCH_SCHEMA_VERSION } from './version.js';
import { PipelineWatchContractError } from './pipeline.js';

export const PIPELINE_WATCH_EVIDENCE_KINDS = Object.freeze([
  'frame',
  'clip',
  'thermal_matrix',
  'scada_payload',
  'drone_media',
  'field_photo',
]);

function fail(code, field, message) {
  throw new PipelineWatchContractError(code, field, message);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map((entry) => clone(entry));
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
  }
  return value;
}

function deepFreeze(value) {
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  for (const entry of Object.values(value)) deepFreeze(entry);
  return Object.freeze(value);
}

function requireId(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail('id_required', field, `${field} must be a non-empty string`);
  }
}

function requireLocator(value) {
  if (typeof value === 'string' && value.trim() !== '') return;
  if (isPlainObject(value) && Object.keys(value).length > 0) return;
  fail('locator_required', 'locator', 'locator must be a non-empty string or object');
}

function requireTimestamp(value) {
  if (
    (value instanceof Date && Number.isFinite(value.getTime())) ||
    (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Date.parse(value)))
  ) return;
  fail('timestamp_invalid', 'capturedAt', 'capturedAt must be a valid timestamp');
}

function requireProvenance(value) {
  if (!isPlainObject(value) || Object.keys(value).length === 0) {
    fail('provenance_required', 'provenance', 'provenance must be a non-empty object');
  }
}

export function validateEvidence(evidence) {
  if (!isPlainObject(evidence)) fail('record_required', 'evidence', 'evidence must be an object');
  if (evidence.schemaVersion !== PIPELINE_WATCH_SCHEMA_VERSION) {
    fail('schema_version_invalid', 'schemaVersion', `schemaVersion must be ${PIPELINE_WATCH_SCHEMA_VERSION}`);
  }
  requireId(evidence.id, 'id');
  if (!PIPELINE_WATCH_EVIDENCE_KINDS.includes(evidence.kind)) {
    fail('enum_invalid', 'kind', `kind must be one of ${PIPELINE_WATCH_EVIDENCE_KINDS.join(', ')}`);
  }
  requireLocator(evidence.locator);
  requireId(evidence.sourceId, 'sourceId');
  requireTimestamp(evidence.capturedAt);
  requireProvenance(evidence.provenance);
  return evidence;
}

export function createEvidence(input) {
  const evidence = clone(input);
  validateEvidence(evidence);
  return deepFreeze(evidence);
}

export const createEvidenceRecord = createEvidence;
export const validateEvidenceRecord = validateEvidence;
