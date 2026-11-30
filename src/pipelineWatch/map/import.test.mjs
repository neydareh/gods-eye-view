import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createFixtureClock } from '../testing/clock.js';
import { importRouteGeometry, PipelineWatchGeometryImportError } from './import.js';

const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/routes/practice-route.json', import.meta.url)));
const base = {
  approved: true,
  sourceId: 'survey-2026-001',
  routeId: fixture.pipeline.id,
  segmentId: fixture.segments[0].id,
  coordinateReference: 'EPSG:4326',
  pipeline: fixture.pipeline,
  segment: fixture.segments[0],
};

test('imports an approved GeoJSON LineString into validated records', () => {
  const clock = createFixtureClock('2026-11-23T18:00:00.000Z');
  const result = importRouteGeometry({ ...base, format: 'geojson', data: {
    type: 'Feature',
    properties: { routeId: fixture.pipeline.id, segmentId: fixture.segments[0].id },
    geometry: fixture.pipeline.route,
  }});
  assert.equal(result.format, 'geojson');
  assert.equal(result.pipeline.id, fixture.pipeline.id);
  assert.equal(result.segment.id, fixture.segments[0].id);
  assert.equal(result.pipeline.coordinateReference, 'EPSG:4326');
  assert.equal(result.segment.coordinateReference, 'EPSG:4326');
  assert.deepEqual(result.segment.geometry, fixture.segments[0].geometry);
  assert.equal(clock.timestamp(), '2026-11-23T18:00:00.000Z');
});

test('imports GeoJSON MultiLineString and KML LineString coordinates', () => {
  const multi = importRouteGeometry({ ...base, format: 'geojson', data: {
    type: 'Feature',
    geometry: { type: 'MultiLineString', coordinates: [fixture.pipeline.route.coordinates, [[-96.6, 30.55], [-96.5, 30.6]]] },
    properties: {},
  }});
  assert.equal(multi.pipeline.route.type, 'MultiLineString');
  assert.equal(multi.pipeline.route.coordinates.length, 2);

  const kml = importRouteGeometry({ ...base, format: 'kml', data: '<kml><Placemark><LineString><coordinates>-96.7,30.45,0 -96.6,30.55,0</coordinates></LineString></Placemark></kml>' });
  assert.equal(kml.format, 'kml');
  assert.deepEqual(kml.segment.geometry.coordinates, [[-96.7, 30.45, 0], [-96.6, 30.55, 0]]);
  assert.equal(kml.pipeline.id, base.routeId);
  assert.equal(kml.segment.coordinateReference, 'EPSG:4326');
});

test('rejects unapproved, malformed, and unsupported sources clearly', () => {
  assert.throws(() => importRouteGeometry({ ...base, approved: false, format: 'geojson', data: {} }), (error) =>
    error instanceof PipelineWatchGeometryImportError && error.code === 'source_not_approved');
  assert.throws(() => importRouteGeometry({ ...base, format: 'geojson', data: { type: 'Point', coordinates: [1, 2] } }), /LineString or MultiLineString/);
  assert.throws(() => importRouteGeometry({ ...base, format: 'gpx', data: '' }), /format must be GeoJSON or KML/);
  assert.throws(() => importRouteGeometry({ ...base, format: 'kml', data: '<kml><coordinates>bad</coordinates></kml>' }), /lon,lat/);
});
