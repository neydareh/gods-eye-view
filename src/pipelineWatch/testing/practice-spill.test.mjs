import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createEvidence } from '../contracts/evidence.js';
import { createObservation } from '../contracts/observation.js';

function load() {
  const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/cameras/practice-spill.json', import.meta.url)));
  return { fixture, observation: createObservation(fixture.observation), evidence: createEvidence(fixture.evidence) };
}

test('validates one pre-labeled possible-spill observation and its evidence', () => {
  const { fixture, observation, evidence } = load();
  assert.equal(observation.attributes.label, 'possible_spill');
  assert.equal(observation.segmentId, 'seg-practice-001-a');
  assert.equal(observation.evidence[0], evidence.id);
  assert.equal(evidence.sourceId, observation.source.sourceId);
  assert.equal(evidence.capturedAt, observation.capturedAt);
  assert.equal(fixture.observation.id, 'obs-practice-spill-001');
});

test('keeps observation, evidence, segment, and timestamps stable across reloads', () => {
  const first = load(); const second = load();
  assert.deepEqual(first.fixture, second.fixture);
  assert.deepEqual(first.observation, second.observation);
  assert.deepEqual(first.evidence, second.evidence);
});
