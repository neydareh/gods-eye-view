import { createFixtureClock } from '../../../src/pipelineWatch/testing/clock.js';

export const SCADA_FIXTURE_TAGS = Object.freeze({ pressure: 'scada-practice-pressure-001', flow: 'scada-practice-flow-001' });

/** Generate stable normal, alarm, stale, and bad-quality SCADA points. */
export function generateScadaReplay(clock = createFixtureClock('2026-11-23T18:00:00.000Z')) {
  const point = (id, tagId, value, quality, state, sourceTimestamp, receivedAt) => ({
    id, tagId, value, unit: tagId.includes('pressure') ? 'kPa' : 'm3_h', quality, state,
    sourceTimestamp, receivedAt, pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a', source: 'scada-fixture-001',
  });
  const normalTime = clock.timestamp();
  clock.advance(10_000); const alarmTime = clock.timestamp();
  clock.advance(10_000); const staleReceived = clock.timestamp();
  clock.advance(10_000); const badQualityTime = clock.timestamp();
  return [
    point('scada-normal-001', SCADA_FIXTURE_TAGS.pressure, 620, 'good', 'normal', normalTime, normalTime),
    point('scada-alarm-001', SCADA_FIXTURE_TAGS.pressure, 910, 'good', 'alarm', alarmTime, alarmTime),
    point('scada-stale-001', SCADA_FIXTURE_TAGS.flow, 2, 'stale', 'stale', '2026-11-23T17:40:00.000Z', staleReceived),
    point('scada-bad-quality-001', SCADA_FIXTURE_TAGS.flow, null, 'bad', 'bad_quality', badQualityTime, badQualityTime),
  ];
}

export const createScadaReplay = generateScadaReplay;
