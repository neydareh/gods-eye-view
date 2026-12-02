import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createObservation } from '../contracts/observation.js';

const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/cameras/visual-replay.json', import.meta.url)));

function observations() {
  return fixture.scenes.map((scene) => createObservation({
    schemaVersion: 1, id: scene.id, source: fixture.source, pipelineId: fixture.pipelineId, segmentId: fixture.segmentId,
    capturedAt: scene.capturedAt, receivedAt: scene.capturedAt, type: scene.type, confidence: scene.confidence,
    location: { lat: 30.5, lon: -96.65 }, evidence: [scene.evidenceId], attributes: { scenario: scene.label }, provenance: { fixtureId: fixture.fixtureId },
  }));
}

test('emits normal, intrusion, loitering, and nuisance scenes in timestamp order', () => {
  const first = observations(); const second = observations();
  assert.deepEqual(first.map((entry) => entry.attributes.scenario), ['normal', 'intrusion', 'loitering', 'nuisance']);
  assert.deepEqual(first.map((entry) => entry.capturedAt), second.map((entry) => entry.capturedAt));
  assert.deepEqual(first.map((entry) => entry.id), second.map((entry) => entry.id));
  assert.ok(first.every((entry) => entry.pipelineId === fixture.pipelineId && entry.segmentId === fixture.segmentId));
});
