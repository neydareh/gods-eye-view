import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDroneAdapter } from '../../../server/pipelineWatch/adapters/drone.js';
import { createDroneMissionLayer } from '../map/droneMissions.js';

const segment = { id: 'seg-drone', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95.99, 30.01]] } };

test('drone mission layer renders requested, active, completed and failed states from callbacks', () => {
  const source = createDroneAdapter({ missionId: 'mission-1', incidentId: 'incident-1', segmentId: segment.id, media: { locator: 'fixture://drone/replay.mp4' } });
  const layer = createDroneMissionLayer({ source });
  const labels = [];
  for (const state of ['requested', 'launched', 'completed', 'failed']) {
    source.update({ state });
    labels.push(layer.entries({ visibleSegments: [segment], positionFor: () => [1, 2] })[0].title);
  }
  assert.deepEqual(labels, ['Drone mission · Requested', 'Drone mission · Active', 'Drone mission · Completed', 'Drone mission · Failed']);
  layer.destroy();
});

test('hidden mission is not published', () => {
  const source = createDroneAdapter({ missionId: 'mission-hidden', incidentId: 'incident-hidden', segmentId: segment.id });
  const layer = createDroneMissionLayer({ source });
  assert.deepEqual(layer.entries({ visibleSegments: [] }), []);
  layer.destroy();
});
