import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureClock } from './clock.js';

test('freezes and advances a fixture instant without wall-clock reads', () => {
  const clock = createFixtureClock('2026-11-23T18:00:00.000Z');
  assert.equal(clock.timestamp(), '2026-11-23T18:00:00.000Z');
  const first = clock.now();
  clock.advance(90_000);
  assert.equal(clock.timestamp(), '2026-11-23T18:01:30.000Z');
  assert.equal(first.toISOString(), '2026-11-23T18:00:00.000Z');
  assert.notEqual(clock.now(), clock.now());
});

test('rejects invalid and backward movement', () => {
  const clock = createFixtureClock('2026-11-23T18:00:00.000Z');
  assert.throws(() => clock.advance(-1), /non-negative integer/);
  assert.throws(() => clock.set('2026-11-22T18:00:00.000Z'), /cannot move backwards/);
});
