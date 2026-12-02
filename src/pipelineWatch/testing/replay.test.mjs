import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureClock } from './clock.js';
import { runReplay } from './replay.js';

test('replays timestamps in stable order and preserves ties by input order', () => {
  const input = [
    { id: 'late', sourceTimestamp: '2026-11-23T18:00:10.000Z' },
    { id: 'tie-first', sourceTimestamp: '2026-11-23T18:00:05.000Z' },
    { id: 'tie-second', sourceTimestamp: '2026-11-23T18:00:05.000Z' },
    { id: 'early', sourceTimestamp: '2026-11-23T18:00:01.000Z' },
  ];
  const seen = runReplay(input, (event, clock) => ({ id: event.id, at: clock.timestamp() }), { clock: createFixtureClock('2026-11-23T18:00:00.000Z') });
  assert.deepEqual(seen.events.map((event) => event.id), ['early', 'tie-first', 'tie-second', 'late']);
  assert.deepEqual(seen.events.map((event) => event.at), ['2026-11-23T18:00:01.000Z', '2026-11-23T18:00:05.000Z', '2026-11-23T18:00:05.000Z', '2026-11-23T18:00:10.000Z']);
});

test('produces identical output for differently shuffled inputs with the same tie order', () => {
  const firstInput = [
    { id: 'late', sourceTimestamp: '2026-11-23T18:00:10.000Z' },
    { id: 'tie-first', sourceTimestamp: '2026-11-23T18:00:05.000Z' },
    { id: 'tie-second', sourceTimestamp: '2026-11-23T18:00:05.000Z' },
    { id: 'early', sourceTimestamp: '2026-11-23T18:00:01.000Z' },
  ];
  const shuffledInput = [firstInput[1], firstInput[3], firstInput[0], firstInput[2]];
  const run = (input) => runReplay(input, (event, clock) => ({ id: event.id, at: clock.timestamp() }), { clock: createFixtureClock('2026-11-23T18:00:00.000Z') });
  assert.deepEqual(run(firstInput), run(shuffledInput));
});

test('accepts a partial source set and an empty input without wall-clock dependence', () => {
  const clock = createFixtureClock('2026-11-23T18:00:00.000Z');
  assert.deepEqual(runReplay([], () => { throw new Error('must not run'); }, { clock }), { events: [], timestamp: '2026-11-23T18:00:00.000Z' });
  const result = runReplay([{ id: 'camera-only', capturedAt: '2026-11-23T18:00:02.000Z' }], (event) => event.id, { clock });
  assert.deepEqual(result.events, ['camera-only']);
});
