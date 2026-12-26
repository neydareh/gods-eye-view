import assert from 'node:assert/strict';
import test from 'node:test';
import { createIncidentQueue } from '../incidents/queue.js';

const incident = (id, severity, createdAt, extra = {}) => ({ id, severity, createdAt, sources: ['thermal'], ...extra });

test('queue sorts severity descending, oldest first, and stable id ties', () => {
  const queue = createIncidentQueue();
  const sorted = queue.sort([
    incident('z', 'high', '2026-11-23T18:00:00Z'), incident('a', 'high', '2026-11-23T18:00:00Z'), incident('low', 'low', '2026-11-23T17:00:00Z'), incident('critical', 'critical', '2026-11-23T19:00:00Z'),
  ]);
  assert.deepEqual(sorted.map((item) => item.id), ['critical', 'a', 'z', 'low']);
});

test('queue entry opens a rendered incident detail with severity, sources, and conflict state', () => {
  let details;
  let opened;
  let rendered;
  const queue = createIncidentQueue({ overlayHost: { setRouteDetails(value) { details = value; }, setEntries(_id, entries) { rendered = entries; } }, onOpen(value) { opened = value; }, position: { x: 1, y: 2, z: 3 } });
  const target = incident('partial', 'high', '2026-11-23T18:00:00Z', { context: { crossSourceBasis: 'partial-inferred', conflicts: [{ kind: 'evidence-unresolved' }], sources: ['thermal', 'scada'] } });
  const entry = queue.publish([target])[0];
  assert.match(entry.title, /HIGH/);
  assert.match(entry.details.join('\n'), /Partial cross-source/);
  assert.match(entry.details.join('\n'), /Conflict sources: scada, thermal/);
  assert.equal(entry.selected, false);
  assert.equal(entry.activate(), true);
  assert.equal(opened, target);
  assert.match(details.lines.join('\n'), /Severity: high/);
  assert.match(details.lines.join('\n'), /Sources: scada, thermal/);
  assert.match(details.lines.join('\n'), /Evidence unresolved/);
  assert.equal(rendered[0].selected, true);
});

test('empty queue renders an explicit empty state', () => {
  const entries = [];
  const queue = createIncidentQueue({ overlayHost: { setEntries(_id, next) { entries.push(...next); } }, position: { x: 1, y: 2, z: 3 } });
  queue.publish([]);
  assert.equal(entries[0].title, 'Alert queue · Empty');
  assert.match(entries[0].details.join('\n'), /No incidents are queued/);
});
