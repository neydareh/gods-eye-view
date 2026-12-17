import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeSessionHealth } from './session.js';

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
