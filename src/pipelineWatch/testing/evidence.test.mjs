import assert from 'node:assert/strict';
import test from 'node:test';
import { createEvidencePanel, evidenceLines, identify } from '../incidents/evidence.js';

test('evidence panel preserves provenance and reports unresolved references', () => {
  let details;
  const panel = createEvidencePanel({ overlayHost: { setRouteDetails(value) { details = value; } } });
  panel.open({ id: 'incident-1', segmentId: 'segment-1', evidenceIds: ['camera-1', 'missing'] }, [
    { id: 'camera-1', cameraId: 'cam-1', source: 'camera', capturedAt: '2026-12-01T00:00:00Z', incidentId: 'incident-1', segmentId: 'segment-1', authorized: false },
  ]);
  assert.match(details.lines.join('\n'), /Source: camera/);
  assert.match(details.lines.join('\n'), /Captured: 2026-12-01/);
  assert.match(details.lines.join('\n'), /Incident: incident-1/);
  assert.match(details.lines.join('\n'), /Segment: segment-1/);
  assert.match(details.lines.join('\n'), /media unavailable: source is unauthorized/);
  assert.match(details.lines.join('\n'), /Evidence unresolved: missing/);
});

test('evidence without availability metadata is not presented as available', () => {
  assert.match(evidenceLines({ id: 'x1', source: 'camera-1' }, { id: 'i1' }).join('\n'), /Availability not reported/);
});

test('specific evidence identifiers take precedence over paired identifiers', () => {
  assert.equal(identify({ id: 't1', cameraId: 'cam-1', thermalSensorId: 'th-1' }), 'thermal');
  assert.equal(identify({ id: 's1', alarmId: 'alarm-1', operatorId: 'op-1' }), 'SCADA');
});
