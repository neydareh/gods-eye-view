import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCameraReadinessScorer } from '../../../server/pipelineWatch/analytics/readiness.js';

const metadata = { name: 'North camera', location: 'Station 1', source: 'camera-1' };

test('cameras score Ready, Limited, and Not usable with plain-language gaps', () => {
  const scorer = createCameraReadinessScorer();
  assert.equal(scorer.score({ cameraId: 'c1', metadata, health: { state: 'healthy' }, scoredAt: '2026-11-23T18:00:00.000Z' }).status, 'Ready');
  const limited = scorer.score({ cameraId: 'c1', metadata, health: { state: 'stale' }, scoredAt: '2026-11-23T18:01:00.000Z' });
  assert.equal(limited.status, 'Limited');
  assert.deepEqual(limited.gaps, ['camera feed is stale']);
  const unusable = scorer.score({ cameraId: 'c1', metadata: {}, health: { state: 'offline' }, scoredAt: '2026-11-23T18:02:00.000Z' });
  assert.equal(unusable.status, 'Not usable');
  assert.ok(unusable.gaps.includes('camera source is missing'));
  assert.ok(unusable.gaps.includes('camera is offline'));
});

test('metadata or health changes produce timestamped re-scores', () => {
  const scorer = createCameraReadinessScorer();
  const first = scorer.rescore({ cameraId: 'c2', metadata, health: { state: 'healthy' }, scoredAt: '2026-11-23T18:00:00.000Z' });
  const second = scorer.rescore({ cameraId: 'c2', metadata: { ...metadata, source: undefined }, health: { state: 'stale' }, scoredAt: '2026-11-23T18:01:00.000Z' });
  assert.equal(first.status, 'Ready');
  assert.equal(second.status, 'Not usable');
  assert.notEqual(first.scoredAt, second.scoredAt);
});
