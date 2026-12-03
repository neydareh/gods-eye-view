import assert from 'node:assert/strict';
import { test } from 'node:test';
import fixture from '../../../data/pipeline-fixtures/drones/mission-replay.json' with { type: 'json' };
import { createDroneAdapter } from '../../../server/pipelineWatch/adapters/drone.js';

test('supports mission request, callbacks, telemetry, media, and repeated callbacks', () => {
  const output = []; const adapter = createDroneAdapter(fixture); adapter.subscribe((event) => output.push(event));
  adapter.request(); fixture.events.slice(1).forEach((event) => adapter.update(event));
  assert.equal(adapter.state, 'completed'); assert.equal(output.length, fixture.events.length);
  assert.equal(output.at(-1).callbackId, output.at(-2).callbackId); assert.equal(output.at(-1).duplicateOf, output.at(-2).id);
  assert.equal(output.at(-1).media.locator, fixture.media.locator);
});
