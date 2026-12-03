import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordFieldClosure } from '../../../server/pipelineWatch/integrations/fieldClosure.js';

const incident = { id: 'incident-1', responseState: 'dispatched' };
const evidence = { schemaVersion: 1, id: 'evidence-closure-1', kind: 'field_photo', locator: 'fixture://closure/photo.jpg', sourceId: 'field-1', capturedAt: '2026-11-23T19:00:00.000Z', provenance: { sourceId: 'field-1', sourceTimestamp: '2026-11-23T19:00:00.000Z' } };

test('keeps dispatched incidents open until attributable closure evidence arrives', () => {
  const state = { incidents: [incident], jobs: [{ id: 'job-1', incidentId: 'incident-1' }] };
  assert.throws(() => recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z' }), /closure evidence are required/);
  assert.throws(() => recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-other', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z', evidence }), /job must reference/);
  assert.throws(() => recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-1', actor: '', updatedAt: '2026-11-23T19:01:00.000Z', evidence }), /actor/);
  assert.throws(() => recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: 'bad', evidence }), /timestamp must be valid/);
  const closed = recordFieldClosure(state, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z', evidence });
  assert.equal(closed.incidents[0].responseState, 'closed'); assert.equal(closed.incidents[0].closure.evidenceId, evidence.id);
  assert.deepEqual(recordFieldClosure({ ...closed, jobs: state.jobs }, { incidentId: 'incident-1', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z', evidence }), closed);
  assert.throws(() => recordFieldClosure({ incidents: [incident], jobs: state.jobs }, { incidentId: 'other', jobId: 'job-1', actor: 'field-1', updatedAt: '2026-11-23T19:01:00.000Z', evidence }), /incident not found/);
});
