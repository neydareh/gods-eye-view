import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSessionHealth, deriveSessionHealth } from './session.js';

const source = (state) => ({ sourceId: `source-${state}`, state });

test('composes the five supervised session states from source health', () => {
  assert.equal(composeSessionHealth({ sources: [source('healthy')] }).state, 'active');
  assert.equal(composeSessionHealth({ sources: [source('healthy')], paused: true }).state, 'paused');
  assert.equal(composeSessionHealth({ sources: [source('stale')] }).state, 'stale');
  assert.equal(composeSessionHealth({ sources: [source('offline')] }).state, 'offline');
  assert.equal(composeSessionHealth({ sources: [] }).state, 'unavailable');
});

test('source failure outranks an active session claim', () => {
  assert.equal(composeSessionHealth({ sources: [source('offline')], paused: false }).state, 'offline');
});

test('derives lifecycle and freshness states without inventing telemetry', () => {
  const fresh = [{ updatedAt: '2026-11-23T18:30:00.000Z' }];
  const old = [{ updatedAt: '2026-11-23T16:00:00.000Z' }];
  assert.equal(deriveSessionHealth({ pipelines: fresh, now: '2026-11-23T18:30:00.000Z' }).state, 'active');
  assert.equal(deriveSessionHealth({ pipelines: fresh, enabled: false, now: '2026-11-23T18:30:00.000Z' }).state, 'paused');
  assert.equal(deriveSessionHealth({ pipelines: old, now: '2026-11-23T18:30:00.000Z' }).state, 'stale');
  assert.equal(deriveSessionHealth({ pipelines: [] }).state, 'unavailable');
});
