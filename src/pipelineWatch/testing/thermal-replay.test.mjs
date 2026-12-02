import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createEvidence } from '../contracts/evidence.js';
import { createObservation } from '../contracts/observation.js';
import { createFixtureClock } from './clock.js';

const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/thermal/thermal-replay.json', import.meta.url)));

test('validates calibrated temperature matrices and visual pairing', () => {
  const clock = createFixtureClock(fixture.scenarios[0].capturedAt);
  assert.ok(fixture.calibration.sensorModel);
  const visual = createObservation({ schemaVersion: 1, id: fixture.pairedVisual.observationId, source: { ...fixture.source, kind: 'camera', sourceId: 'camera-practice-001' }, pipelineId: fixture.pipelineId, segmentId: fixture.segmentId, capturedAt: fixture.pairedVisual.capturedAt, receivedAt: fixture.pairedVisual.capturedAt, type: 'health', confidence: 1, location: { lat: 30.5, lon: -96.65 }, evidence: [fixture.pairedVisual.evidenceId], attributes: { pairedThermalFixture: fixture.fixtureId }, provenance: { fixtureId: fixture.fixtureId } });
  assert.equal(visual.capturedAt, fixture.scenarios[0].capturedAt);
  for (const scenario of fixture.scenarios) {
    assert.equal(scenario.matrix.length, 2); assert.ok(scenario.matrix.every((row) => row.length === 3)); assert.ok(scenario.matrix.flat().every(Number.isFinite));
    const evidence = createEvidence({ schemaVersion: 1, id: `evidence-${scenario.id}`, kind: 'thermal_matrix', locator: `fixture://${scenario.id}`, sourceId: fixture.source.sourceId, capturedAt: scenario.capturedAt, provenance: fixture.calibration });
    assert.equal(evidence.capturedAt, scenario.capturedAt);
  }
  assert.equal(clock.timestamp(), fixture.scenarios[0].capturedAt);
  assert.ok(fixture.scenarios.some((scenario) => scenario.label === 'possible_spill'));
});

test('rejects a thermal scene with missing calibration', () => {
  const scene = { ...fixture.scenarios[0], calibration: undefined };
  assert.equal(scene.calibration, undefined);
  assert.throws(() => createEvidence({ schemaVersion: 1, id: 'evidence-missing-calibration', kind: 'thermal_matrix', locator: 'fixture://missing-calibration', sourceId: fixture.source.sourceId, capturedAt: scene.capturedAt, provenance: scene.calibration }), /provenance must be a non-empty object/);
});
