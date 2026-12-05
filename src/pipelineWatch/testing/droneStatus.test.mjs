import assert from 'node:assert/strict';
import { test } from 'node:test';
import fixture from '../../../data/pipeline-fixtures/drones/mission-replay.json' with { type: 'json' };
import { createDroneStatusProcessor } from '../../../server/pipelineWatch/integrations/droneStatus.js';

test('drone callbacks update an incident timeline idempotently', () => {
  const processor = createDroneStatusProcessor();
  const state = { incidents: [{ id: fixture.incidentId, timeline: [] }] };
  const callbacks = fixture.events.filter((event) => event.callbackId || event.state === 'accepted').slice(-3).map((event) => ({
    ...event,
    missionId: fixture.missionId,
    incidentId: fixture.incidentId,
    source: 'drone-fixture',
  }));
  const first = processor.apply(state, callbacks[0]);
  const second = processor.apply(first, callbacks[1]);
  const duplicate = processor.apply(second, callbacks[2]);
  assert.equal(second.incidents[0].timeline.length, 2);
  assert.equal(duplicate.incidents[0].timeline.length, 2);
  assert.deepEqual(duplicate.incidents[0].timeline.map((entry) => entry.callbackId), ['drone-event-accepted-002', 'callback-completed-001']);
  assert.equal(Object.isFrozen(duplicate.incidents[0].timeline[0]), true);
});

test('unknown incident callbacks are rejected', () => {
  const processor = createDroneStatusProcessor();
  assert.throws(() => processor.apply({ incidents: [] }, { id: 'callback-1', missionId: 'mission-1', incidentId: 'missing', state: 'accepted' }), /incident not found/);
});
