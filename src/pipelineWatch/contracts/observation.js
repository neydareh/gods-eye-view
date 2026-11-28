import {
  PIPELINE_WATCH_SCHEMA_VERSION,
  PIPELINE_WATCH_SOURCE_KINDS,
} from './version.js';
import { PipelineWatchContractError } from './pipeline.js';

export const PIPELINE_WATCH_OBSERVATION_TYPES = Object.freeze([
  'person',
  'vehicle',
  'liquid',
  'scada_alarm',
  'drone_mission',
  'health',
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
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, clone(entry)]),
    );
  }
  return value;
}

function deepFreeze(value) {
  if (value instanceof Date || value === null || typeof value !== 'object') {
    return value;
  }
  for (const entry of Object.values(value)) deepFreeze(entry);
  return Object.freeze(value);
}

function requireRecord(value, field) {
  if (!isPlainObject(value)) {
    fail('record_required', field, `${field} must be an object`);
  }
}

function requireId(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    fail('id_required', field, `${field} must be a non-empty string`);
  }
}

function requireEnum(value, field, values) {
  if (typeof value !== 'string' || !values.includes(value)) {
    fail('enum_invalid', field, `${field} must be one of ${values.join(', ')}`);
  }
}

function validateTimestamp(value, field) {
  if (
    (value instanceof Date && !Number.isFinite(value.getTime())) ||
    (!(value instanceof Date) &&
      (typeof value !== 'string' ||
        value.trim() === '' ||
        !Number.isFinite(Date.parse(value))))
  ) {
    fail('timestamp_invalid', field, `${field} must be a valid timestamp`);
  }
}

function validateSource(source) {
  requireRecord(source, 'source');
  requireEnum(source.kind, 'source.kind', PIPELINE_WATCH_SOURCE_KINDS);
  requireId(source.sourceId, 'source.sourceId');
  if (source.edgeSiteId !== undefined)
    requireId(source.edgeSiteId, 'source.edgeSiteId');
}

function validateConfidence(value) {
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 1
  ) {
    fail(
      'confidence_invalid',
      'confidence',
      'confidence must be a number in [0, 1]',
    );
  }
}

function validateLocation(location) {
  requireRecord(location, 'location');
  if (
    typeof location.lat !== 'number' ||
    !Number.isFinite(location.lat) ||
    location.lat < -90 ||
    location.lat > 90
  ) {
    fail(
      'latitude_invalid',
      'location.lat',
      'location.lat must be within [-90, 90]',
    );
  }
  if (
    typeof location.lon !== 'number' ||
    !Number.isFinite(location.lon) ||
    location.lon < -180 ||
    location.lon > 180
  ) {
    fail(
      'longitude_invalid',
      'location.lon',
      'location.lon must be within [-180, 180]',
    );
  }
}

function validateEvidence(evidence) {
  if (!Array.isArray(evidence)) {
    fail('evidence_required', 'evidence', 'evidence must be an array');
  }
  evidence.forEach((reference, index) => {
    requireId(reference, `evidence[${index}]`);
  });
}

function validateMetadata(value, field) {
  requireRecord(value, field);
}

export function validateObservation(observation) {
  requireRecord(observation, 'observation');
  if (observation.schemaVersion !== PIPELINE_WATCH_SCHEMA_VERSION) {
    fail(
      'schema_version_invalid',
      'schemaVersion',
      `schemaVersion must be ${PIPELINE_WATCH_SCHEMA_VERSION}`,
    );
  }
  requireId(observation.id, 'id');
  validateSource(observation.source);
  requireId(observation.pipelineId, 'pipelineId');
  requireId(observation.segmentId, 'segmentId');
  validateTimestamp(observation.capturedAt, 'capturedAt');
  validateTimestamp(observation.receivedAt, 'receivedAt');
  requireEnum(observation.type, 'type', PIPELINE_WATCH_OBSERVATION_TYPES);
  validateConfidence(observation.confidence);
  validateLocation(observation.location);
  validateEvidence(observation.evidence);
  validateMetadata(observation.attributes, 'attributes');
  validateMetadata(observation.provenance, 'provenance');
  return observation;
}

export function createObservation(input) {
  const observation = clone(input);
  validateObservation(observation);
  return deepFreeze(observation);
}

export const createObservationRecord = createObservation;
export const validateObservationRecord = validateObservation;
