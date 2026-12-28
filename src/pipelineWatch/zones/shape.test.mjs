import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZONE_SHAPE_DASH_LENGTH,
  ZONE_SHAPE_DISABLED_EDGE,
  ZONE_SHAPE_DISABLED_FILL,
  ZONE_SHAPE_EDGE,
  ZONE_SHAPE_FILL,
  boundsOfRing,
  zoneOutlineRing,
  zoneShapeDescriptor,
} from './shape.js';

const ring = [
  [-96.705, 30.445],
  [-96.695, 30.445],
  [-96.695, 30.455],
  [-96.705, 30.455],
  [-96.705, 30.445],
];

test('a zone is painted with a faint yellow wash and a dotted edge', () => {
  const descriptor = zoneShapeDescriptor(ring);
  assert.equal(descriptor.fillColor, ZONE_SHAPE_FILL);
  assert.equal(descriptor.edgeColor, ZONE_SHAPE_EDGE);
  assert.equal(descriptor.dashLength, ZONE_SHAPE_DASH_LENGTH);
  assert.match(ZONE_SHAPE_FILL, /rgba\(255, 214, 10, 0\.14\)/, 'the wash is yellow and faint');
  assert.match(ZONE_SHAPE_EDGE, /rgba\(255, 214, 10, 0\.95\)/, 'the dots are the same yellow, nearly opaque');
  assert.ok(descriptor.dashLength > 0, 'a dash length of zero would draw a solid line');
});

test('the dotted edge closes back on its first corner', () => {
  const descriptor = zoneShapeDescriptor(ring);
  assert.equal(descriptor.outline.length, 5);
  assert.deepEqual(descriptor.outline[0], descriptor.outline[4]);
  assert.deepEqual({ ...descriptor.bounds }, { west: -96.705, south: 30.445, east: -96.695, north: 30.455 });
});

test('an open or unordered ring is closed rather than left with a gap', () => {
  const open = [
    [-96.7, 30.44],
    [-96.69, 30.44],
    [-96.69, 30.45],
  ];
  const descriptor = zoneShapeDescriptor(open);
  assert.equal(descriptor.outline.length, 4, 'the missing closing point is added');
  assert.deepEqual(descriptor.outline[3], open[0]);
});

test('a disabled zone keeps its shape but drops the yellow for grey', () => {
  const descriptor = zoneShapeDescriptor(ring, { enabled: false });
  assert.equal(descriptor.fillColor, ZONE_SHAPE_DISABLED_FILL);
  assert.equal(descriptor.edgeColor, ZONE_SHAPE_DISABLED_EDGE);
  assert.notEqual(descriptor.fillColor, ZONE_SHAPE_FILL);
  assert.equal(descriptor.outline.length, 5, 'a disabled zone is still where it is');
});

test('a stored GeoJSON polygon paints the same as its bare ring', () => {
  const geometry = { type: 'Polygon', coordinates: [ring] };
  assert.deepEqual(zoneShapeDescriptor(geometry), zoneShapeDescriptor(ring));
});

test('a ring too small to enclose anything paints nothing', () => {
  assert.equal(zoneShapeDescriptor([[-96.7, 30.45], [-96.69, 30.45]]), null);
  assert.equal(zoneShapeDescriptor([]), null);
  assert.equal(zoneShapeDescriptor(null), null);
  assert.equal(zoneOutlineRing([[-96.7, 30.45], [Number.NaN, 30.45], [null, 1]]), null);
  assert.equal(boundsOfRing([[0, 0], [1, 1]]), null);
});
