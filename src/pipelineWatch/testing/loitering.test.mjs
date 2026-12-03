import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectLoitering } from '../../../server/pipelineWatch/analytics/loitering.js';

const obs = (id, at, lon = 1, lat = 1) => ({ id, trackId: 'track-1', capturedAt: at, location: { lon, lat }, evidence: [`e-${id}`] });

test('emits at duration threshold for a stationary track and excludes movement/departure', () => {
  const tracks = new Map();
  assert.deepEqual(detectLoitering([obs('1', '2026-11-23T18:00:00.000Z'), obs('2', '2026-11-23T18:01:00.000Z')], { durationMs: 60_000 }, tracks).map((event) => event.type), ['loitering']);
  assert.deepEqual(detectLoitering([obs('3', '2026-11-23T18:02:00.000Z', 2, 2)], { durationMs: 60_000 }, tracks), []);
});
