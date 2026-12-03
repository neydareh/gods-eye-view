import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectLoitering } from '../../../server/pipelineWatch/analytics/loitering.js';

const obs = (id, at, lon = 1, lat = 1) => ({ id, trackId: 'track-1', capturedAt: at, location: { lon, lat }, evidence: [`e-${id}`] });

test('emits at duration threshold for a stationary track and excludes movement/departure', () => {
  const tracks = new Map();
  const events = detectLoitering([obs('1', '2026-11-23T18:00:00.000Z'), obs('2', '2026-11-23T18:01:00.000Z')], { durationMs: 60_000, maxDisplacement: 0.01 }, tracks);
  assert.equal(events[0].type, 'loitering'); assert.equal(events[0].durationMs, 60_000);
  assert.equal(events[0].displacement, 0); assert.deepEqual(events[0].evidence, ['e-1', 'e-2']);
  assert.deepEqual(detectLoitering([obs('3', '2026-11-23T18:02:00.000Z', 2, 2)], { durationMs: 60_000, maxDisplacement: 0.01 }, tracks), []);
  const departed = new Map();
  detectLoitering([obs('4', '2026-11-23T18:00:00.000Z')], { durationMs: 60_000, maxDisplacement: 0.01 }, departed);
  assert.deepEqual(detectLoitering([obs('5', '2026-11-23T18:00:30.000Z', 2, 2)], { durationMs: 60_000, maxDisplacement: 0.01 }, departed), []);
});
