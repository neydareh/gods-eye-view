import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureClock } from './clock.js';
import { generateScadaReplay } from '../../../data/pipeline-fixtures/scada/scadaReplay.js';

test('emits normal, alarm, stale, and bad-quality points with source timestamps', () => {
  const points = generateScadaReplay(createFixtureClock('2026-11-23T18:00:00.000Z'));
  assert.deepEqual(points.map((point) => point.state), ['normal', 'alarm', 'stale', 'bad_quality']);
  assert.ok(points.every((point) => typeof point.sourceTimestamp === 'string' && typeof point.receivedAt === 'string'));
  assert.equal(points[2].quality, 'stale'); assert.equal(points[3].quality, 'bad');
  assert.ok(points.every((point) => point.segmentId === 'seg-practice-001-a'));
});

test('replays identical values and timestamps for identical fixture clocks', () => {
  const start = '2026-11-23T18:00:00.000Z';
  assert.deepEqual(generateScadaReplay(createFixtureClock(start)), generateScadaReplay(createFixtureClock(start)));
});
