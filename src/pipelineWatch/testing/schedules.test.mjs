import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureClock } from './clock.js';
import { evaluateZoneSchedule } from '../../../server/pipelineWatch/analytics/schedules.js';

const scheduledZone = { id: 'zone-practice-001', schedule: { timezone: 'UTC', days: ['Mon'], start: '18:00', end: '19:00' } };

test('evaluates just before, at, and after schedule boundaries deterministically', () => {
  assert.equal(evaluateZoneSchedule(scheduledZone, createFixtureClock('2026-11-23T17:59:59.000Z')).active, false);
  assert.equal(evaluateZoneSchedule(scheduledZone, createFixtureClock('2026-11-23T18:00:00.000Z')).active, true);
  assert.equal(evaluateZoneSchedule(scheduledZone, createFixtureClock('2026-11-23T19:00:00.000Z')).active, false);
});

test('treats midnight as the start of a full-day window', () => {
  const zone = { schedule: { timezone: 'UTC', days: ['Mon'], start: '00:00', end: '23:59' } };
  assert.equal(evaluateZoneSchedule(zone, new Date('2026-11-23T00:00:00.000Z')).active, true);
  assert.equal(evaluateZoneSchedule(zone, new Date('2026-11-23T23:59:00.000Z')).active, false);
});

test('keeps a zone inactive during snooze and resumes at expiry', () => {
  const zone = { ...scheduledZone, maintenanceSnoozeUntil: '2026-11-23T18:30:00.000Z' };
  assert.deepEqual(evaluateZoneSchedule(zone, createFixtureClock('2026-11-23T18:29:59.000Z')), { active: false, reason: 'maintenance_snooze', evaluatedAt: '2026-11-23T18:29:59.000Z' });
  assert.equal(evaluateZoneSchedule(zone, createFixtureClock('2026-11-23T18:30:00.000Z')).active, true);
});
