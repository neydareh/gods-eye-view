import assert from 'node:assert/strict';
import { test } from 'node:test';
import fixture from '../../../data/pipeline-fixtures/drones/mission-replay.json' with { type: 'json' };
import { createDroneAdapter } from '../../../server/pipelineWatch/adapters/drone.js';

test('supports mission request, callbacks, telemetry, media, and repeated callbacks', () => {
  const output = []; const adapter = createDroneAdapter(fixture); adapter.subscribe((event) => output.push(event));
  adapter.request(); fixture.events.slice(1, 3).forEach((event) => adapter.update(event));
  const telemetry = adapter.update({ state: 'telemetry', telemetry: { lat: 30.45, lon: -96.7, altitude: 120 }, occurredAt: '2026-11-23T18:00:20.000Z' });
  fixture.events.slice(3).forEach((event) => adapter.update(event));
  assert.equal(adapter.state, 'completed'); assert.equal(output.length, fixture.events.length + 1);
  assert.equal(output.find((event) => event.state === 'accepted').missionId, fixture.missionId);
  assert.equal(output.find((event) => event.state === 'accepted').incidentId, fixture.incidentId);
  assert.equal(output.find((event) => event.state === 'failed').segmentId, fixture.segmentId);
  assert.deepEqual(telemetry.telemetry, { lat: 30.45, lon: -96.7, altitude: 120 });
  assert.equal(output.at(-1).callbackId, output.at(-2).callbackId); assert.equal(output.at(-1).duplicateOf, output.at(-2).id);
  assert.equal(output.at(-1).media.locator, fixture.media.locator);
});
