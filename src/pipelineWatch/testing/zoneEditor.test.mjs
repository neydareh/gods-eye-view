import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createZoneEditor } from '../zones/editor.js';

const segment = { id: 'segment-visible', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] } };
const geometry = { type: 'Polygon', coordinates: [[[-96, 30], [-95.99, 30], [-95.99, 30.01], [-96, 30.01], [-96, 30]]] };

function editor() {
  const instance = createZoneEditor({ now: () => '2026-11-23T18:30:00.000Z' });
  instance.sync([], [segment]);
  return instance;
}

test('zone editor supports create and edit on a visible segment', () => {
  const instance = editor();
  const created = instance.create({ id: 'zone-1', name: 'Initial zone', segmentId: segment.id, geometry });
  assert.match(created.message, /created/);
  const edited = instance.edit('zone-1', { name: 'Edited zone' });
  assert.equal(edited.zone.name, 'Edited zone');
});

test('zone editor supports disable, schedule, and snooze through the shared schedule evaluator', () => {
  const instance = editor();
  instance.create({ id: 'zone-1', name: 'Initial zone', segmentId: segment.id, geometry });
  assert.equal(instance.disable('zone-1').zone.enabled, false);
  assert.equal(instance.schedule('zone-1', { timezone: 'UTC', days: ['Mon'], start: '18:00', end: '19:00' }).zone.schedule.start, '18:00');
  instance.snooze('zone-1', '2026-11-23T19:00:00.000Z');
  assert.equal(instance.evaluate('zone-1').reason, 'maintenance_snooze');
});

test('zone editor filters hidden segments and keeps edits memory-only', () => {
  const instance = createZoneEditor({ zones: [{ id: 'hidden-zone', segmentId: 'hidden', geometry }] });
  instance.sync([{ id: 'hidden-zone', segmentId: 'hidden', geometry }], [segment]);
  assert.deepEqual(instance.list(), []);
  assert.equal(instance.storage, 'memory-only');
  assert.throws(() => instance.create({ id: 'hidden-zone', segmentId: 'hidden', geometry }), /not visible/);
});
