import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectIntrusions } from '../../../server/pipelineWatch/analytics/intrusion.js';

const zone = { id: 'zone-1', segmentId: 'seg-1', polygon: [[0, 0], [10, 0], [10, 10], [0, 10]] };
const observation = (id, type, lon, lat) => ({ id, type, trackId: 'track-1', location: { lon, lat }, capturedAt: `2026-11-23T18:00:${id.slice(-2)}.000Z`, evidence: [`evidence-${id}`] });

test('emits typed evidence-linked events on zone entry, not repeated inside frames', () => {
  const tracks = new Map();
  assert.deepEqual(detectIntrusions([observation('obs-01', 'person', 5, 5)], [zone], tracks)[0], { type: 'intrusion', objectType: 'person', trackId: 'track-1', zoneId: 'zone-1', segmentId: 'seg-1', observedAt: '2026-11-23T18:00:01.000Z', evidence: ['evidence-obs-01'] });
  assert.deepEqual(detectIntrusions([observation('obs-02', 'person', 6, 6)], [zone], tracks), []);
  assert.deepEqual(detectIntrusions([observation('obs-03', 'person', 20, 20)], [zone], tracks), []);
  assert.equal(detectIntrusions([observation('obs-04', 'vehicle', 5, 5)], [zone], tracks).length, 1);
  const motorcycle = detectIntrusions([observation('obs-05', 'motorcycle', 5, 5)], [zone], new Map());
  const boat = detectIntrusions([observation('obs-06', 'boat', 5, 5)], [zone], new Map());
  assert.equal(motorcycle[0].objectType, 'motorcycle'); assert.equal(motorcycle[0].zoneId, 'zone-1');
  assert.equal(motorcycle[0].segmentId, 'seg-1'); assert.deepEqual(motorcycle[0].evidence, ['evidence-obs-05']);
  assert.equal(boat[0].objectType, 'boat'); assert.equal(boat[0].zoneId, 'zone-1');
  assert.equal(boat[0].segmentId, 'seg-1'); assert.deepEqual(boat[0].evidence, ['evidence-obs-06']);
});
