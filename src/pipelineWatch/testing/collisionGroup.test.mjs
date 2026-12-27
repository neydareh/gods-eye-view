import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDroneAdapter } from '../../../server/pipelineWatch/adapters/drone.js';
import { PIPELINE_WATCH_COLLISION_GROUP } from '../map/collisionGroup.js';
import { createDroneMissionLayer } from '../map/droneMissions.js';
import { composeSessionHealth, createSessionHealthEntry } from '../health/session.js';

const segment = { id: 'seg-collision', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95.99, 30.01]] } };

test('pipeline watch cards share one collision domain so the renderer separates them', () => {
  const health = composeSessionHealth({ sources: [{ state: 'stale' }] });
  const healthEntry = createSessionHealthEntry({ health, position: [1, 2, 3] });
  const source = createDroneAdapter({ missionId: 'mission-collision', incidentId: 'incident-collision', segmentId: segment.id });
  const mission = createDroneMissionLayer({ source });
  const [missionEntry] = mission.entries({ visibleSegments: [segment], positionFor: () => [1, 2, 3] });

  assert.equal(PIPELINE_WATCH_COLLISION_GROUP, 'pipeline-watch');
  assert.equal(healthEntry.collisionGroup, PIPELINE_WATCH_COLLISION_GROUP);
  assert.equal(missionEntry.collisionGroup, PIPELINE_WATCH_COLLISION_GROUP);
  assert.equal(
    healthEntry.collisionGroup,
    missionEntry.collisionGroup,
    'two cards pinned to the same segment must land in the same domain, or they overlap',
  );
  mission.destroy();
});

test('the session health card states its action instead of repeating its own sentence', () => {
  const health = composeSessionHealth({ sources: [{ state: 'stale' }] });
  const entry = createSessionHealthEntry({ health, position: [1, 2, 3] });
  assert.equal(entry.title, health.label);
  assert.equal(
    entry.details.includes(health.label),
    false,
    'the painted title already carries the sentence; the body adds information instead',
  );
  assert.equal(entry.details[0], `Action: ${health.actionLabel}`);
  assert.equal(entry.accessibilityLabel, health.label);
});
