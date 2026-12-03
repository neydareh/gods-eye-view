import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRouteLayer } from './routes.js';

const pipeline = { schemaVersion: 1, id: 'pipe-1', name: 'Oil Route', operator: 'Fixture', product: 'crude_oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { kind: 'fixture', id: 'route-1' }, updatedAt: '2026-11-23T18:00:00.000Z' };
const segment = { id: 'seg-1', pipelineId: 'pipe-1', name: 'Segment', geometry: pipeline.route, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active' };

test('renders authorized route geometry and supports stable layer toggling', () => {
  const layer = createRouteLayer({ pipelines: [pipeline], segments: [segment] });
  assert.deepEqual(layer.entities(), [{ id: 'seg-1', pipelineId: 'pipe-1', geometry: segment.geometry, source: pipeline.source }]);
  assert.deepEqual(layer.setEnabled(false), []); assert.deepEqual(layer.setEnabled(true), layer.entities());
  assert.equal(layer.entities().length, 1); layer.destroy(); assert.deepEqual(layer.entities(), []);
});

test('hides protected routes without authorization', () => {
  assert.deepEqual(createRouteLayer({ pipelines: [{ ...pipeline, visibilityPolicy: 'private' }], segments: [segment], authorized: false }).entities(), []);
});
