import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordFieldClosure } from '../../../server/pipelineWatch/integrations/fieldClosure.js';

const incident = { id: 'incident-1', responseState: 'dispatched' };
const evidence = { schemaVersion: 1, id: 'evidence-closure-1', kind: 'field_photo', locator: 'fixture://closure/photo.jpg', sourceId: 'field-1', capturedAt: '2026-11-23T19:00:00.000Z', provenance: { sourceId: 'field-1', sourceTimestamp: '2026-11-23T19:00:00.000Z' } };

test('keeps dispatched incidents open until attributable closure evidence arrives', () => {
  const state = { incidents: [incident] };
  assert.throws(() => recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z' }), /closure evidence are required/);
  const closed = recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z', evidence });
  assert.equal(closed.incidents[0].responseState, 'closed'); assert.equal(closed.incidents[0].closure.evidenceId, evidence.id);
  assert.deepEqual(recordFieldClosure(closed, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z', evidence }), closed);
  assert.throws(() => recordFieldClosure({ incidents: [incident] }, { incidentId: 'other', jobId: 'job-1', evidence }), /incident not found/);
});
