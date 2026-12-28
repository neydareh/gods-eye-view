import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ZONE_DRAW_MIN_SPAN_DEGREES,
  ZONE_DRAW_STATUS,
  boundsFromCorners,
  createZoneDrawSession,
  describeBounds,
  describeZoneDraw,
  polygonFromBounds,
  spanDegrees,
  zoneNameForExisting,
} from './drawing.js';

test('two corners make a box whatever order they were clicked in', () => {
  const forward = boundsFromCorners([-96.7, 30.45], [-96.69, 30.46]);
  const backward = boundsFromCorners([-96.69, 30.46], [-96.7, 30.45]);
  assert.deepEqual({ ...forward }, { west: -96.7, south: 30.45, east: -96.69, north: 30.46 });
  assert.deepEqual({ ...backward }, { ...forward });
  assert.deepEqual(spanDegrees(forward).longitude, 0.010000000000005116);
  assert.ok(spanDegrees(forward).latitude > 0);
});

test('a box becomes the same closed ring the typed form builds', () => {
  const polygon = polygonFromBounds(boundsFromCorners([-96.7, 30.45], [-96.69, 30.46]));
  assert.equal(polygon.type, 'Polygon');
  assert.equal(polygon.coordinates[0].length, 5, 'a ring closes on its first point');
  assert.deepEqual(polygon.coordinates[0][0], [-96.7, 30.45]);
  assert.deepEqual(polygon.coordinates[0][4], polygon.coordinates[0][0]);
});

test('a draw session takes two clicks and hands back the rectangle', () => {
  const session = createZoneDrawSession();
  assert.equal(session.snapshot().status, ZONE_DRAW_STATUS.IDLE);

  session.arm();
  assert.equal(session.snapshot().status, ZONE_DRAW_STATUS.ARMED);

  const first = session.click([-96.705, 30.445]);
  assert.equal(first.accepted, true);
  assert.equal(first.step, 'first-corner');
  assert.equal(session.snapshot().status, ZONE_DRAW_STATUS.DRAWING);

  const moved = session.move([-96.695, 30.455]);
  assert.deepEqual({ ...moved.bounds }, { west: -96.705, south: 30.445, east: -96.695, north: 30.455 });

  const second = session.click([-96.695, 30.455]);
  assert.equal(second.accepted, true);
  assert.equal(second.step, 'rectangle');
  assert.equal(second.geometry.coordinates[0].length, 5);
  assert.equal(session.snapshot().status, ZONE_DRAW_STATUS.IDLE, 'the session ends itself');
});

test('a click that lands on nothing is refused with a reason, not swallowed', () => {
  const session = createZoneDrawSession();
  session.arm();
  const missed = session.click(null);
  assert.equal(missed.accepted, false);
  assert.match(missed.reason, /did not land on the globe/);
  assert.equal(session.snapshot().status, ZONE_DRAW_STATUS.ARMED, 'the session is still armed');

  const notArmed = createZoneDrawSession().click([-96.7, 30.4]);
  assert.equal(notArmed.accepted, false);
  assert.match(notArmed.reason, /not armed/);
});

test('two clicks in nearly the same spot refuse instead of covering nothing', () => {
  const session = createZoneDrawSession();
  session.arm();
  session.click([-96.705, 30.445]);
  const tiny = session.click([-96.705 + ZONE_DRAW_MIN_SPAN_DEGREES / 4, 30.445]);
  assert.equal(tiny.accepted, false);
  assert.match(tiny.reason, /cover nothing/);
  assert.equal(session.snapshot().status, ZONE_DRAW_STATUS.DRAWING, 'a refused corner keeps the session going');

  const wider = session.click([-96.695, 30.455]);
  assert.equal(wider.accepted, true, 'the next corner still completes the rectangle');
});

test('cancelling leaves no half-drawn rectangle behind', () => {
  const session = createZoneDrawSession();
  session.arm();
  session.click([-96.705, 30.445]);
  session.cancel();
  const snapshot = session.snapshot();
  assert.equal(snapshot.status, ZONE_DRAW_STATUS.IDLE);
  assert.equal(snapshot.first, null);
  assert.equal(snapshot.bounds, null);
  assert.equal(session.click([-96.7, 30.4]).accepted, false, 'a click after cancel cannot finish the old rectangle');
});

test('drawn zones take the first free name and bounds read back plainly', () => {
  assert.equal(zoneNameForExisting([]), 'Zone 1');
  assert.equal(zoneNameForExisting(['Zone 1', 'Zone 3']), 'Zone 2');
  assert.equal(zoneNameForExisting(['north valve']), 'Zone 1');
  const bounds = boundsFromCorners([-96.7051234, 30.4454321], [-96.6954321, 30.4551234]);
  assert.equal(describeBounds(bounds), '-96.70512, 30.44543 to -96.69543, 30.45512');
  assert.match(describeZoneDraw(null), /Click two opposite corners/);
  assert.match(describeZoneDraw({ status: ZONE_DRAW_STATUS.ARMED }), /first corner/);
  assert.match(describeZoneDraw({ status: ZONE_DRAW_STATUS.DRAWING, bounds }), /opposite corner/);
});
