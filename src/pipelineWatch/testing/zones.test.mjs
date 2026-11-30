import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchObservationToZone, matchZone } from '../../../server/pipelineWatch/analytics/zones.js';

const zones = [{
  id: 'zone-practice-001',
  segmentId: 'seg-practice-001-a',
  geometry: { type: 'Polygon', coordinates: [[[-96.7, 30.45], [-96.6, 30.45], [-96.6, 30.55], [-96.7, 30.55], [-96.7, 30.45]]] },
}];

test('matches an interior observation to its segment and zone', () => {
  assert.equal(matchObservationToZone({ id: 'obs-1', location: { lon: -96.65, lat: 30.5 } }, zones).zoneId, 'zone-practice-001');
  assert.equal(matchZone([-96.65, 30.5], zones).segmentId, 'seg-practice-001-a');
});

test('returns no match outside and includes points on a boundary', () => {
  assert.equal(matchZone([-96.8, 30.5], zones), null);
  assert.equal(matchZone([-96.7, 30.5], zones).zoneId, 'zone-practice-001');
});
