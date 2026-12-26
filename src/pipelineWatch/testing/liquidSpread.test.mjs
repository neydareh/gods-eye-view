import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createLiquidSpreadAnalyzer } from '../../../server/pipelineWatch/analytics/liquidSpread.js';
import { createThermalBaseline } from '../../../server/pipelineWatch/analytics/thermalBaseline.js';

const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/thermal/thermal-replay.json', import.meta.url)));
const spill = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/cameras/practice-spill.json', import.meta.url)));

test('thermal replay establishes a baseline and explicit observation-footprint liquid geometry', () => {
  const result = createLiquidSpreadAnalyzer({ baseline: createThermalBaseline({ threshold: 2 }) }).analyze({ thermalSamples: fixture.scenarios, baselineSamples: [fixture.scenarios[0]], liquidObservations: [spill.observation] });
  assert.equal(result.status, 'Possible liquid area');
  assert.equal(result.geometry.type, 'Point');
  assert.equal(result.geometryKind, 'point-observation');
  assert.equal(result.areaSqMeters, null);
  assert.match(result.reason, /point observation, not a footprint polygon/);
  assert.match(result.baseline.source, /earliest sample in this batch/);
  assert.equal(result.assumptions[0].appliesTo, 'this result');
  assert.equal(result.baseline.sampleCount, 1);
  assert.equal(result.baseline.temperatureCelsius, 20.7);
  assert.equal(result.assumptions[0].assumed, true);
});

test('two measured polygon footprints produce spread in square metres and percent', () => {
  const polygon = (size) => ({ type: 'Polygon', coordinates: [[[0, 0], [size, 0], [size, size], [0, size], [0, 0]]] });
  const result = createLiquidSpreadAnalyzer().analyze({ thermalSamples: [fixture.scenarios[0]], liquidObservations: [{ geometry: polygon(0.001) }], previous: { geometry: polygon(0.0005) } });
  assert.equal(result.spread.units, 'square meters and percent');
  assert.ok(result.spread.currentAreaSqMeters > result.spread.previousAreaSqMeters);
  assert.ok(result.spread.growthPercent > 0);
});

test('absence of thermal samples is explicit and never synthesizes a spill', () => {
  const result = createLiquidSpreadAnalyzer().analyze();
  assert.equal(result.status, 'Unavailable');
  assert.equal(result.geometry, null);
  assert.match(result.reason, /no thermal data/);
});
