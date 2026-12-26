import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMobileResponseView } from '../incidents/mobile.js';

test('mobile response uses an explicit phone viewport and delegates actions', () => {
  const rendered = [];
  const details = [];
  const view = createMobileResponseView({
    viewportWidth: 390,
    overlayHost: {
      setEntries(_source, entries) { rendered.push(entries); },
      setVisible() {},
      setRouteDetails(value) { details.push(value); },
    },
    now: () => '2026-12-26T19:00:00.000Z',
  });
  const opened = view.open({ id: 'incident-mobile-1', responseState: 'not_dispatched', position: { x: 1, y: 1 } });
  assert.equal(view.isNarrow, true);
  assert.equal(view.viewportWidth, 390);
  assert.match(view.boundary.viewport, /chosen breakpoint policy/);
  assert.deepEqual(opened.entry.controls, { hover: false, drag: false, multiSelect: false, keyboardShortcut: false, secondPanel: false });
  assert.equal(opened.entry.mobile, true);
  assert.equal(rendered.at(-1)[0].id, 'pipeline-watch-incident-response-incident-mobile-1');
  assert.match(details.at(-1).lines.join('\n'), /Viewport: 390px/);
  assert.match(details.at(-1).lines.join('\n'), /Approval: none recorded/);
});

test('mobile response forwards approval and closure to the existing response boundary', () => {
  let details;
  const evidence = { schemaVersion: 1, id: 'mobile-evidence-1', kind: 'field_photo', locator: 'fixture://mobile/1.jpg', sourceId: 'field-1', capturedAt: '2026-12-26T19:00:00.000Z', provenance: { sourceId: 'field-1', sourceTimestamp: '2026-12-26T19:00:00.000Z' } };
  const view = createMobileResponseView({
    viewportWidth: 390,
    evidenceRegistry: new Map([[evidence.id, evidence]]),
    overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails(value) { details = value; } },
    now: () => '2026-12-26T19:00:00.000Z',
  });
  const incident = { id: 'incident-mobile-2', responseState: 'dispatched', position: { x: 1, y: 1 } };
  const opened = view.open(incident, { jobs: [{ id: 'job-mobile-2', incidentId: incident.id, state: 'queued' }] });
  assert.equal(opened.entry.form.submit({ approver: 'operator-1', reason: 'Approved on phone' }), true);
  const closed = view.recordFieldUpdate({ incidentId: incident.id, jobId: 'job-mobile-2', actor: 'field-1', updatedAt: '2026-12-26T19:01:00.000Z', evidenceId: evidence.id });
  assert.equal(closed.closed, true);
  assert.match(details.lines.join('\n'), /closed with field evidence mobile-evidence-1/);
  assert.match(view.boundary.delegation, /W6-007/);
});
