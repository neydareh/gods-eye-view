import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPipelineMarkers } from './markers.js';

const pipeline = { schemaVersion: 1, id: 'pipe-1', name: 'Oil Route', operator: 'Fixture', product: 'crude_oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { kind: 'fixture', id: 'route-1' }, updatedAt: '2026-11-23T18:00:00.000Z' };

test('creates one stable marker per authorized pipeline without overlap', () => {
  const markers = createPipelineMarkers({ pipelines: [pipeline, { ...pipeline, id: 'pipe-2', name: 'Second Route' }], segments: [] });
  assert.equal(markers.length, 2);
  assert.notDeepEqual(markers[0].position, markers[1].position);
  assert.deepEqual(markers.map((marker) => marker.label), ['Oil Route', 'Second Route']);
});

test('does not create markers for private pipelines without authorization', () => {
  assert.deepEqual(createPipelineMarkers({ pipelines: [{ ...pipeline, visibilityPolicy: 'private' }], authorized: false }), []);
});
