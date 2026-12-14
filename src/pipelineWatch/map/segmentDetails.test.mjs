import assert from 'node:assert/strict';
import test from 'node:test';
import { createSegmentDetailsPanel, detailsForSegment } from './segmentDetails.js';

const base = { id: 'seg-1', name: 'North segment' };

test('lists cameras, sensors, coverage, incidents, and readiness', () => {
  const details = detailsForSegment({ ...base,
    cameras: [{ id: 'camera-1', name: 'North camera', state: 'online' }],
    sensors: [{ id: 'sensor-1', name: 'Pressure sensor' }],
    coverage: { status: 'Partial', reason: 'one camera has a gap' },
    incidents: [{ id: 'incident-1', name: 'Possible spill' }],
    readiness: { status: 'Limited', reason: 'camera feed is stale' },
  });
  assert.match(details.lines.join('\n'), /North camera \(online\)/);
  assert.match(details.lines.join('\n'), /Pressure sensor/);
  assert.match(details.lines.join('\n'), /Partial: one camera has a gap/);
  assert.match(details.lines.join('\n'), /Possible spill/);
  assert.match(details.lines.join('\n'), /Limited: camera feed is stale/);
});

test('explains empty coverage and unavailable sources', () => {
  const details = detailsForSegment(base);
  assert.equal(details.cameras, 'No linked cameras');
  assert.equal(details.sensors, 'No linked sensors');
  assert.match(details.coverage, /Coverage unavailable/);
  assert.equal(details.incidents, 'No linked incidents');
  assert.match(details.readiness, /Readiness unavailable/);
});

test('shows an offline camera state plainly', () => {
  const details = detailsForSegment({ ...base, cameras: [{ name: 'West camera', health: { state: 'offline' } }] });
  assert.match(details.cameras, /West camera \(offline\)/);
});

test('switching selected segments replaces the visible panel', () => {
  const selected = [];
  const panel = createSegmentDetailsPanel({ onSelect: (details) => selected.push(details) });
  panel.select({ ...base, incidents: [{ id: 'incident-1', name: 'Valve alarm' }] });
  panel.select({ id: 'seg-2', name: 'South segment' });
  assert.equal(panel.getSelected().id, 'seg-2');
  assert.match(selected[0].lines.join('\n'), /Valve alarm/);
  assert.match(selected[1].lines.join('\n'), /No linked incidents/);
});
