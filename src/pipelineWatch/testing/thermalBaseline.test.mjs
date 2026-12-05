import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createThermalBaseline } from '../../../server/pipelineWatch/analytics/thermalBaseline.js';

const clear = { capturedAt: '2026-11-23T08:00:00.000Z', weather: 'clear', matrix: [[20, 20.2], [20.1, 20.3]] };
const rain = { capturedAt: '2026-11-23T20:00:00.000Z', weather: 'rain', matrix: [[20, 20.2], [20.1, 20.3]] };

test('thermal baseline varies by time and weather context', () => {
  const baseline = createThermalBaseline();
  const clearBaseline = baseline.estimate([clear]);
  const rainBaseline = baseline.estimate([rain]);
  assert.notEqual(clearBaseline.baseline, rainBaseline.baseline);
  assert.deepEqual(clearBaseline.context, { hour: 8, weather: 'clear' });
  assert.deepEqual(rainBaseline.context, { hour: 20, weather: 'rain' });
});

test('thermal assessment flags meaningful deviation but not a normal shift', () => {
  const baseline = createThermalBaseline({ threshold: 5 }).estimate([clear, rain]);
  const assessor = createThermalBaseline({ threshold: 5 });
  assert.equal(assessor.assess({ ...clear, matrix: [[20.4, 20.5], [20.3, 20.6]] }, baseline).flagged, false);
  assert.equal(assessor.assess({ ...rain, matrix: [[20.4, 20.5], [20.3, 20.6]] }, baseline).flagged, false);
  const spill = assessor.assess({ ...clear, matrix: [[26, 26.2], [26.1, 26.3]] }, baseline);
  assert.equal(spill.flagged, true);
  assert.equal(spill.reason, 'meaningful_thermal_deviation');
});
