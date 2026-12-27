import assert from 'node:assert/strict';
import test from 'node:test';
import { FAILURE_SWITCHES, runFailureScenario } from './failures.js';

test('named source faults expose observable codes, states, and retryability', () => {
  const expected = {
    disconnect: 'source_disconnected',
    'stale-source': 'source_stale',
    'unavailable-source': 'source_unavailable',
  };
  for (const [failure, code] of Object.entries(expected)) {
    const result = runFailureScenario(failure);
    assert.equal(result.code, code);
    assert.equal(result.observed, true);
    assert.equal(result.retryable, failure !== 'unavailable-source');
  }
  let now = 1000;
  const observedLatency = runFailureScenario('latency', { clock: () => now, wait: (ms) => { now += ms; } });
  assert.equal(observedLatency.code, 'source_latency');
  assert.equal(observedLatency.observed, true);
  assert.equal(observedLatency.elapsedMs, 250);
  const unobservedLatency = runFailureScenario('latency', { clock: () => 1000, wait: () => {} });
  assert.equal(unobservedLatency.code, 'latency_not_observed');
  assert.equal(unobservedLatency.observed, false);
});

test('duplicate callback reuses the existing idempotent status path', () => {
  const result = runFailureScenario('duplicate-callback');
  assert.equal(result.code, 'duplicate_callback_ignored');
  assert.equal(result.callbackCount, 1);
  assert.equal(result.idempotent, true);
});

test('dispatch outcomes and retryable transport failure are observable', () => {
  const outcomes = runFailureScenario('dispatch-outcomes');
  assert.deepEqual(outcomes.states, ['sent', 'acknowledged', 'completed']);
  assert.equal(outcomes.sends, 1);
  const retry = runFailureScenario('retryable-failure');
  assert.equal(retry.retryable, true);
  assert.equal(retry.firstState, 'failed');
  assert.equal(retry.retryState, 'sent');
  assert.equal(retry.attempts, 2);
});

test('unknown fault switches fail closed', () => {
  assert.deepEqual(FAILURE_SWITCHES.length, 7);
  assert.throws(() => runFailureScenario('instant-success'), /unknown failure switch/);
});
