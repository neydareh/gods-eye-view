function instantOf(value) {
  const instant = value && typeof value.now === 'function' ? value.now() : value instanceof Date ? value : new Date(value);
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) throw new TypeError('schedule evaluation requires a valid instant');
  return instant;
}

function localParts(instant, timezone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(instant);
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(values.weekday), minutes: Number(values.hour) * 60 + Number(values.minute) };
}

function minuteValue(value) {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1439) return value;
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) throw new TypeError('schedule time must be HH:MM');
  const [hour, minute] = value.split(':').map(Number);
  if (hour > 23 || minute > 59) throw new RangeError('schedule time must be a valid clock time');
  return hour * 60 + minute;
}

function scheduled(schedule, instant) {
  if (!schedule) return true;
  const { day, minutes } = localParts(instant, schedule.timezone ?? 'UTC');
  const days = schedule.days ?? [0, 1, 2, 3, 4, 5, 6];
  const normalizedDays = days.map((entry) => typeof entry === 'string' ? ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(entry.slice(0, 3).toLowerCase()) : entry);
  if (!normalizedDays.includes(day)) return false;
  const start = minuteValue(schedule.start ?? '00:00'); const end = schedule.end === undefined ? 1440 : minuteValue(schedule.end);
  return start <= end ? minutes >= start && minutes < end : minutes >= start || minutes < end;
}

/** Evaluate a map-linked zone at a supplied fixture clock or instant. */
export function evaluateZoneSchedule(zone, clockOrInstant) {
  const instant = instantOf(clockOrInstant);
  const snoozeUntil = zone.maintenanceSnoozeUntil ?? zone.snoozeUntil;
  if (snoozeUntil !== undefined && instant.getTime() < new Date(snoozeUntil).getTime()) return { active: false, reason: 'maintenance_snooze', evaluatedAt: instant.toISOString() };
  if (zone.enabled === false) return { active: false, reason: 'disabled', evaluatedAt: instant.toISOString() };
  if (!scheduled(zone.schedule, instant)) return { active: false, reason: 'outside_schedule', evaluatedAt: instant.toISOString() };
  return { active: true, reason: 'scheduled', evaluatedAt: instant.toISOString() };
}

export const isZoneActive = (zone, clockOrInstant) => evaluateZoneSchedule(zone, clockOrInstant).active;
