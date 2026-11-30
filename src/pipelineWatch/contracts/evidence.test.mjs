import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PIPELINE_WATCH_EVIDENCE_KINDS,
  createEvidence,
  validateEvidence,
} from './evidence.js';
import { PIPELINE_WATCH_SCHEMA_VERSION } from './version.js';
import { PipelineWatchContractError } from './pipeline.js';

const input = {
  schemaVersion: PIPELINE_WATCH_SCHEMA_VERSION,
  id: 'evidence-frame-001',
  kind: 'frame',
  locator: 's3://fixtures/frame-001.jpg',
  sourceId: 'camera-north-001',
  capturedAt: '2026-11-23T18:00:00.000Z',
  provenance: { adapter: 'fixture', checksum: 'sha256:fixture' },
};

test('creates immutable evidence references for every supported kind', () => {
  for (const [index, kind] of PIPELINE_WATCH_EVIDENCE_KINDS.entries()) {
    const evidence = createEvidence({ ...input, id: `evidence-${index}`, kind });
    assert.deepEqual(evidence, { ...input, id: `evidence-${index}`, kind });
    assert.equal(Object.isFrozen(evidence), true);
    assert.equal(Object.isFrozen(evidence.provenance), true);
    assert.deepEqual(validateEvidence(evidence), evidence);
  }
});

test('rejects missing locators, incompatible kinds, and malformed provenance', () => {
  assert.throws(() => createEvidence({ ...input, locator: '' }), (error) =>
    error instanceof PipelineWatchContractError && error.code === 'locator_required');
  assert.throws(() => createEvidence({ ...input, kind: 'payload' }), /kind must be one of/);
  assert.throws(() => createEvidence({ ...input, provenance: {} }), (error) =>
    error instanceof PipelineWatchContractError && error.code === 'provenance_required');
  assert.throws(() => createEvidence({ ...input, capturedAt: 'not-a-date' }), /capturedAt must be a valid timestamp/);
});
