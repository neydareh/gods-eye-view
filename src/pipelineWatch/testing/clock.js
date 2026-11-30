function toDate(value) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new TypeError('fixture clock start must be a valid date');
  return date;
}

/** Create a deterministic, manually advanced clock for fixtures and replays. */
export function createFixtureClock(start = new Date(0)) {
  let instant = toDate(start);
  const read = () => new Date(instant.getTime());
  const advance = (milliseconds) => {
    if (!Number.isInteger(milliseconds) || milliseconds < 0) {
      throw new RangeError('fixture clock advance must be a non-negative integer');
    }
    instant = new Date(instant.getTime() + milliseconds);
    return read();
  };
  const set = (value) => {
    const next = toDate(value);
    if (next < instant) throw new RangeError('fixture clock cannot move backwards');
    instant = next;
    return read();
  };
  return Object.freeze({
    now: read,
    read,
    timestamp: () => read().toISOString(),
    advance,
    set,
  });
}

export const fixtureClock = createFixtureClock;
