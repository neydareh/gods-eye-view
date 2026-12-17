import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRouteLayer } from './routes.js';

const pipeline = { schemaVersion: 1, id: 'pipe-1', name: 'Oil Route', operator: 'Fixture', product: 'crude_oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { kind: 'fixture', id: 'route-1' }, updatedAt: '2026-11-23T18:00:00.000Z' };
const segment = { id: 'seg-1', pipelineId: 'pipe-1', name: 'Segment', geometry: pipeline.route, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active' };

test('renders public route geometry and supports stable layer toggling', () => {
  const layer = createRouteLayer({ pipelines: [pipeline], segments: [segment] });
  assert.deepEqual(layer.entities(), [{ id: 'seg-1', pipelineId: 'pipe-1', geometry: segment.geometry, source: pipeline.source }]);
  assert.deepEqual(layer.setEnabled(false), []); assert.deepEqual(layer.setEnabled(true), layer.entities());
  assert.equal(layer.entities().length, 1); layer.destroy(); assert.deepEqual(layer.entities(), []);
});

test('hides protected routes when caller context is absent', () => {
  assert.deepEqual(createRouteLayer({ pipelines: [{ ...pipeline, visibilityPolicy: 'private' }], segments: [segment] }).entities(), []);
});

test('applies protected-route authorization and ownership without a second visibility rule', () => {
  const ownerless = { ...pipeline, visibilityPolicy: 'private' };
  const owned = { ...pipeline, id: 'pipe-owned', visibilityPolicy: 'private', owner: 'owner-alpha' };
  const ownedSegment = { ...segment, pipelineId: owned.id, id: 'seg-owned' };
  assert.equal(createRouteLayer({ pipelines: [ownerless], segments: [segment], callerContext: { authorization: true } }).entities().length, 1, 'authorized caller sees ownerless protected route');
  assert.equal(createRouteLayer({ pipelines: [owned], segments: [ownedSegment], callerContext: { authorization: true, ownerId: 'owner-alpha' } }).entities().length, 1, 'owner match sees owned route');
  assert.deepEqual(createRouteLayer({ pipelines: [owned], segments: [ownedSegment], callerContext: { authorization: true, ownerId: 'owner-beta' } }).entities(), [], 'owner mismatch stays hidden');
  assert.equal(createRouteLayer({ pipelines: [pipeline], segments: [segment] }).entities().length, 1, 'public route renders without context');
});
