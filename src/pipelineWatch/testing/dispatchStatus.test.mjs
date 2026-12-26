import assert from 'node:assert/strict';
import test from 'node:test';
import { createDispatchStatusProcessor } from '../../../server/pipelineWatch/integrations/dispatchStatus.js';

const state = () => ({ jobs: [{ id: 'job-1', incidentId: 'incident-1', state: 'sent' }], incidents: [{ id: 'incident-1', state: 'new', responseState: 'dispatched' }] });
const processor = createDispatchStatusProcessor();

test('recognized external statuses update the dispatch job', () => {
  let current = processor.apply(state(), { id: 'cb-accepted', providerEventId: 'evt-1', jobId: 'job-1', status: 'accepted', receivedAt: '2026-11-23T18:00:00Z' });
  current = processor.apply(current, { id: 'cb-progress', providerEventId: 'evt-2', jobId: 'job-1', status: 'in_progress', receivedAt: '2026-11-23T18:01:00Z' });
  assert.equal(current.jobs[0].state, 'sent');
  assert.equal(current.jobs[0].lastExternalStatus, 'in_progress');
  assert.equal(current.jobs[0].statusCallbacks.length, 2);
});

test('external closed records job closure without closing the incident', () => {
  const input = state();
  const incidents = input.incidents;
  const incident = incidents[0];
  const result = processor.apply(input, { id: 'cb-closed', providerEventId: 'evt-closed', jobId: 'job-1', status: 'closed', receivedAt: '2026-11-23T18:02:00Z' });
  assert.equal(result.jobs[0].state, 'completed');
  assert.equal(result.jobs[0].externalClosure.callbackKey, 'evt-closed');
  assert.strictEqual(result.incidents, incidents);
  assert.strictEqual(result.incidents[0], incident);
  assert.deepEqual(result.incidents[0], { id: 'incident-1', state: 'new', responseState: 'dispatched' });
  assert.equal(processor.boundary.incidentTransition, 'none');
  assert.equal(processor.boundary.closureEvidencePath, 'W6-007 field closure evidence');
});

test('duplicate callback identity is idempotent and unknown status is recorded', () => {
  const first = processor.apply(state(), { id: 'cb-unknown', providerEventId: 'evt-unknown', jobId: 'job-1', status: 'paused', receivedAt: '2026-11-23T18:03:00Z' });
  assert.equal(first.jobs[0].statusCallbacks[0].recognized, false);
  assert.equal(first.jobs[0].state, 'sent');
  const duplicate = processor.apply(first, { id: 'cb-unknown-retry', providerEventId: 'evt-unknown', jobId: 'job-1', status: 'paused', receivedAt: '2026-11-23T18:04:00Z' });
  assert.strictEqual(duplicate, first);
});
