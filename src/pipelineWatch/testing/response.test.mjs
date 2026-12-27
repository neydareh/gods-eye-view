import assert from 'node:assert/strict';
import test from 'node:test';
import { createResponsePanel } from '../incidents/response.js';

test('review and approval are separate, and approval is idempotent', () => {
  let details;
  const panel = createResponsePanel({ overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails(value) { details = value; } }, now: () => '2026-12-26T12:00:00.000Z' });
  panel.open({ id: 'incident-1' }, { reviews: [{ decision: 'confirm', reviewer: 'alice', reviewedAt: '2026-12-26T11:00:00.000Z' }] });
  assert.match(details.lines.join('\n'), /Approval: none recorded/);
  const entry = panel.open({ id: 'incident-1' }).entry.form;
  assert.equal(entry.submit({ approver: 'bob', reason: 'dispatch required' }), true);
  assert.match(details.lines.join('\n'), /Approval: approval-incident-1 by bob/);
  assert.equal(entry.submit({ approver: 'carol', reason: 'second approval' }), false);
  assert.match(details.lines.join('\n'), /Approval already exists: approval-incident-1 by bob/);
});

test('approval refuses anonymous identities in rendered details, then stores a named identity', () => {
  let details;
  const panel = createResponsePanel({ overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails(value) { details = value; } } });
  const entry = panel.open({ id: 'incident-identity' }).entry.form;
  assert.equal(entry.submit({ approver: 'anonymous', reason: 'dispatch required' }), false);
  assert.match(details.lines.join('\n'), /operator_identity_required/);
  assert.match(details.lines.join('\n'), /named operator identity is required/);
  assert.match(panel.current().lines.join('\n'), /Approval: none recorded/);
  assert.equal(panel.approvalStore.values().length, 0);
  assert.equal(entry.submit({ approver: 'system', reason: 'dispatch required' }), false);
  assert.match(details.lines.join('\n'), /operator_identity_required/);
  assert.equal(panel.approvalStore.values().length, 0);
  assert.equal(entry.submit({ approver: 'Alice', reason: 'dispatch required' }), true);
  assert.deepEqual(panel.approvalStore.values()[0], {
    id: 'approval-incident-identity', incidentId: 'incident-identity', approver: 'Alice', approverId: 'Alice',
    reason: 'dispatch required', approvedAt: panel.approvalStore.values()[0].approvedAt,
  });
  assert.match(details.lines.join('\n'), /Approval: approval-incident-identity by Alice/);
});

test('timeline reads dispatch status fields and requires field evidence for closure', () => {
  let details;
  const panel = createResponsePanel({ overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails(value) { details = value; } } });
  panel.open({ id: 'incident-2', responseState: 'dispatched' }, { reviews: [{ decision: 'confirm', reviewer: 'alice', reviewedAt: '2026-12-26T11:00:00.000Z' }], jobs: [{ id: 'job-2', incidentId: 'incident-2', state: 'completed', lastExternalStatus: 'closed', statusCallbacks: [{ callbackKey: 'evt-2' }], externalClosure: { callbackKey: 'evt-2' } }] });
  assert.match(details.lines.join('\n'), /state=completed/);
  assert.match(details.lines.join('\n'), /External closure: evt-2/);
  const missing = panel.recordFieldUpdate({ incidentId: 'incident-2', actor: 'field-1' });
  assert.equal(missing.closed, false);
  assert.match(details.lines.join('\n'), /closure evidence reference is missing/);
  const closed = panel.recordFieldUpdate({ incidentId: 'incident-2', jobId: 'job-2', actor: 'field-1', updatedAt: '2026-12-26T12:01:00.000Z', evidence: { schemaVersion: 1, id: 'field-evidence-2', kind: 'field_photo', locator: 'fixture://field/evidence-2.jpg', sourceId: 'field-1', capturedAt: '2026-12-26T12:00:00.000Z', provenance: { sourceId: 'field-1', sourceTimestamp: '2026-12-26T12:00:00.000Z' } } });
  assert.equal(closed.closed, true);
  assert.match(details.lines.join('\n'), /closed with field evidence field-evidence-2/);
});

test('field evidence cannot close an incident without dispatch prerequisites', () => {
  let details;
  const evidence = { schemaVersion: 1, id: 'ev-1', kind: 'field_photo', locator: 'fixture://field/ev-1.jpg', sourceId: 'field-1', capturedAt: '2026-12-26T12:00:00.000Z', provenance: { sourceId: 'field-1', sourceTimestamp: '2026-12-26T12:00:00.000Z' } };
  const panel = createResponsePanel({ overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails(value) { details = value; } }, evidenceRegistry: new Map([[evidence.id, evidence]]) });
  panel.open({ id: 'incident-not-dispatched' });
  const result = panel.recordFieldUpdate({ incidentId: 'incident-not-dispatched', jobId: 'job-not-dispatched', actor: 'field-1', updatedAt: '2026-12-26T12:01:00.000Z', evidenceId: 'ev-1' });
  assert.equal(result.closed, false);
  assert.match(details.lines.join('\n'), /job must reference the incident/);
  assert.match(details.lines.join('\n'), /Approval: none recorded/);
});

test('field closure reports the true reason when evidence is absent', () => {
  let details;
  const panel = createResponsePanel({ overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails(value) { details = value; } } });
  panel.open({ id: 'incident-missing-evidence' });
  panel.recordFieldUpdate({ incidentId: 'incident-missing-evidence' });
  assert.match(details.lines.join('\n'), /Closure: open; closure evidence reference is missing/);
});
