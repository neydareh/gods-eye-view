import {
  PIPELINE_WATCH_SCHEMA_VERSION,
  PIPELINE_WATCH_SOURCE_KINDS,
} from './version.js';
import { clone, deepFreeze, fail, requireConfidence, requireEnum, requireId, requireRecord, validateTimestamp } from './validation.js';

export const PIPELINE_WATCH_OBSERVATION_TYPES = Object.freeze([
  'person',
  'vehicle',
  'liquid',
  'scada_alarm',
  'drone_mission',
  'health',
]);

function validateSource(source) {
  requireRecord(source, 'source');
  requireEnum(source.kind, 'source.kind', PIPELINE_WATCH_SOURCE_KINDS);
  requireId(source.sourceId, 'source.sourceId');
  if (source.edgeSiteId !== undefined)
    requireId(source.edgeSiteId, 'source.edgeSiteId');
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

function validateMetadata(value, field) { requireRecord(value, field); }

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
  requireConfidence(observation.confidence);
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
