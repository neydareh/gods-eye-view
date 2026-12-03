import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normalizeSourceHealth, SOURCE_HEALTH_STATES } from '../../../server/pipelineWatch/adapters/health.js';

test('normalizes healthy, stale, offline, unavailable, and unsupported sources', () => {
  const now = '2026-11-23T18:01:00.000Z';
  assert.deepEqual(SOURCE_HEALTH_STATES, ['healthy', 'stale', 'offline', 'unavailable', 'unsupported']);
  assert.equal(normalizeSourceHealth({ sourceId: 'camera-1', lastValidAt: now, now }).state, 'healthy');
  assert.equal(normalizeSourceHealth({ sourceId: 'camera-1', lastValidAt: '2026-11-23T17:59:00.000Z', now }).state, 'stale');
  assert.equal(normalizeSourceHealth({ sourceId: 'camera-1', connected: false, lastValidAt: now, now }).state, 'offline');
  assert.equal(normalizeSourceHealth({ sourceId: 'camera-1', enabled: false, lastValidAt: now, now }).state, 'unavailable');
  assert.equal(normalizeSourceHealth({ sourceId: 'camera-1', supported: false, lastValidAt: now, now }).state, 'unsupported');
  assert.equal(normalizeSourceHealth({ sourceId: 'camera-1', supported: false, enabled: false, connected: false, lastValidAt: now, now }).state, 'unsupported');
});
