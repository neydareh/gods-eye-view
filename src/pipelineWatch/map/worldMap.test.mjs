import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPipelineWatchWorldMap } from './worldMap.js';

const pipeline = { schemaVersion: 1, id: 'pipe-map-1', name: 'Map Route', operator: 'Fixture', product: 'crude_oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { kind: 'fixture', id: 'map-route' }, updatedAt: '2026-11-23T18:00:00.000Z' };
const segment = { id: 'seg-map-1', pipelineId: pipeline.id, name: 'Map Segment', geometry: pipeline.route, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active' };

test('registers the route layer with the map lifecycle and exposes authorized features', () => {
  const layers = new Map(); const map = createPipelineWatchWorldMap({ pipelines: [pipeline], segments: [segment], registerLayer: (id, layer) => layers.set(id, layer), unregisterLayer: (id) => layers.delete(id) });
  assert.equal(layers.get('pipeline-watch-routes'), map.routeLayer);
  assert.deepEqual(map.routeLayer.entities().map((entity) => entity.id), ['seg-map-1']);
  map.destroy(); assert.equal(layers.has('pipeline-watch-routes'), false);
});
