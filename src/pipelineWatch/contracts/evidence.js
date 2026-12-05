import { PIPELINE_WATCH_SCHEMA_VERSION } from './version.js';
import { clone, deepFreeze, fail, isPlainObject, requireId, validateTimestamp } from './validation.js';

export const PIPELINE_WATCH_EVIDENCE_KINDS = Object.freeze([
  'frame',
  'clip',
  'thermal_matrix',
  'scada_payload',
  'drone_media',
  'field_photo',
]);

function requireLocator(value) {
  if (typeof value === 'string' && value.trim() !== '') return;
  if (isPlainObject(value) && Object.keys(value).length > 0) return;
  fail('locator_required', 'locator', 'locator must be a non-empty string or object');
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
  validateTimestamp(evidence.capturedAt, 'capturedAt');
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
