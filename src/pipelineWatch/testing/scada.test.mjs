import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureClock } from './clock.js';
import { createScadaAdapter } from '../../../server/pipelineWatch/adapters/scada.js';

test('exposes read-only SCADA values, quality, alarms, and source timestamps', () => {
  const readings = []; const adapter = createScadaAdapter({ clock: createFixtureClock('2026-11-23T18:00:00.000Z') });
  const unsubscribe = adapter.subscribe((reading) => readings.push(reading));
  const output = adapter.replay();
  assert.deepEqual(output.map((reading) => reading.state), ['normal', 'alarm', 'stale', 'bad_quality']);
  assert.deepEqual(output.map((reading) => reading.value), [620, 910, 2, null]);
  assert.deepEqual(output.map((reading) => reading.unit), ['kPa', 'kPa', 'm3_h', 'm3_h']);
  assert.equal(output[1].quality, 'good'); assert.equal(output[2].quality, 'stale');
  assert.equal(output[0].sourceTimestamp, '2026-11-23T18:00:00.000Z'); assert.equal(readings.length, 4);
  unsubscribe(); adapter.disconnect();
  assert.equal('write' in adapter, false); assert.equal('send' in adapter, false);
});
