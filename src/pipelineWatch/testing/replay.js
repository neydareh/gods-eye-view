import { createFixtureClock } from './clock.js';

function eventTime(event) {
  const value = event?.sourceTimestamp ?? event?.capturedAt ?? event?.timestamp;
  const time = new Date(value);
  if (!Number.isFinite(time.getTime())) throw new TypeError('replay input must have a valid source timestamp');
  return time;
}

/** Replay any supplied subset of source events in stable timestamp order. */
export function runReplay(inputs = [], handler = (event) => event, options = {}) {
  if (!Array.isArray(inputs)) throw new TypeError('replay inputs must be an array');
  if (typeof handler !== 'function') throw new TypeError('replay handler must be a function');
  const clock = options.clock ?? createFixtureClock(options.startAt ?? '1970-01-01T00:00:00.000Z');
  const ordered = inputs.map((event, index) => ({ event, index, time: eventTime(event) }))
    .sort((left, right) => left.time - right.time || left.index - right.index);
  const emitted = [];
  for (const { event, time } of ordered) {
    const delta = time.getTime() - clock.now().getTime();
    if (delta > 0) clock.advance(delta);
    emitted.push(handler(event, clock));
  }
  return { events: emitted, timestamp: clock.timestamp() };
}

export const replay = runReplay;
