import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PIPELINE_WATCH_OBSERVATION_TYPES,
  createObservation,
  validateObservation,
} from './observation.js';
import {
  PIPELINE_WATCH_SCHEMA_VERSION,
  PIPELINE_WATCH_SOURCE_KINDS,
} from './version.js';
import { PipelineWatchContractError } from './pipeline.js';

const observationInput = {
  schemaVersion: PIPELINE_WATCH_SCHEMA_VERSION,
  id: 'obs-north-001',
  source: {
    kind: 'camera',
    sourceId: 'camera-north-001',
    edgeSiteId: 'edge-north-001',
  },
  pipelineId: 'pipe-north-001',
  segmentId: 'seg-north-001-a',
  capturedAt: '2026-11-23T18:00:00.000Z',
  receivedAt: '2026-11-23T18:00:02.000Z',
  type: 'liquid',
  confidence: 0.86,
  location: { lat: 30.45, lon: -96.7 },
  evidence: ['evidence-frame-001'],
  attributes: { units: 'pixels', surface: 'right_of_way' },
  provenance: { modelVersion: 'spill-1', policyVersion: 'policy-1' },
};

test('creates immutable observations while preserving source metadata', () => {
  const observation = createObservation(observationInput);

  assert.deepEqual(observation, observationInput);
  assert.equal(Object.isFrozen(observation), true);
  assert.equal(Object.isFrozen(observation.source), true);
  assert.equal(Object.isFrozen(observation.attributes), true);
  assert.equal(Object.isFrozen(observation.provenance), true);
  assert.deepEqual(validateObservation(observation), observation);
});

test('accepts every adapter source kind and health observations', () => {
  for (const [index, kind] of PIPELINE_WATCH_SOURCE_KINDS.entries()) {
    const observation = createObservation({
      ...observationInput,
      id: `obs-${kind}`,
      source: { ...observationInput.source, kind },
      type:
        kind === 'drone'
          ? 'drone_mission'
          : kind === 'scada'
            ? 'scada_alarm'
            : 'health',
      evidence: [],
      confidence: index / PIPELINE_WATCH_SOURCE_KINDS.length,
    });

    assert.equal(observation.source.kind, kind);
  }
  assert.deepEqual(PIPELINE_WATCH_OBSERVATION_TYPES, [
    'person',
    'vehicle',
    'liquid',
    'scada_alarm',
    'drone_mission',
    'health',
  ]);
});

test('rejects malformed timestamps and unknown source kinds', () => {
  assert.throws(
    () =>
      createObservation({ ...observationInput, capturedAt: 'not-a-timestamp' }),
    (error) =>
      error instanceof PipelineWatchContractError &&
      error.code === 'timestamp_invalid' &&
      error.field === 'capturedAt',
  );
  assert.throws(
    () =>
      createObservation({
        ...observationInput,
        receivedAt: new Date('invalid'),
      }),
    (error) =>
      error instanceof PipelineWatchContractError &&
      error.code === 'timestamp_invalid' &&
      error.field === 'receivedAt',
  );
  assert.throws(
    () =>
      createObservation({
        ...observationInput,
        source: { ...observationInput.source, kind: 'unknown' },
      }),
    (error) =>
      error instanceof PipelineWatchContractError &&
      error.code === 'enum_invalid' &&
      error.field === 'source.kind',
  );
});

test('rejects invalid confidence, location, and evidence references', () => {
  assert.throws(
    () => createObservation({ ...observationInput, confidence: 1.1 }),
    /confidence must be a number in \[0, 1\]/,
  );
  assert.throws(
    () =>
      createObservation({
        ...observationInput,
        location: { lat: 91, lon: -96.7 },
      }),
    /location.lat must be within \[-90, 90\]/,
  );
  assert.throws(
    () => createObservation({ ...observationInput, evidence: [''] }),
    /evidence\[0\] must be a non-empty string/,
  );
});
