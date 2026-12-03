import assert from 'node:assert/strict';
import { test } from 'node:test';
import fixture from '../../../data/pipeline-fixtures/thermal/thermal-replay.json' with { type: 'json' };
import { createThermalReplayAdapter } from '../../../server/pipelineWatch/adapters/thermalReplay.js';

test('preserves thermal matrix, calibration, pairing, and timestamps', () => {
  const adapter = createThermalReplayAdapter(fixture);
  const scenarios = adapter.read();
  assert.deepEqual(scenarios.map((scenario) => scenario.matrix), fixture.scenarios.map((scenario) => scenario.matrix));
  assert.deepEqual(scenarios[0].calibration, fixture.calibration);
  assert.deepEqual(adapter.findPair(fixture.pairedVisual.observationId), fixture.pairedVisual);
  assert.equal(adapter.findPair('missing-visual'), null);
  assert.deepEqual(scenarios.map((scenario) => scenario.capturedAt), fixture.scenarios.map((scenario) => scenario.capturedAt));
});
