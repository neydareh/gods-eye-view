import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockDispatchAdapter } from '../../../data/pipeline-fixtures/dispatch/mockDispatch.js';

test('mock dispatch returns a stable job and simulated field update for one key', () => {
  const adapter = createMockDispatchAdapter();
  const input = { incidentId: 'incident-practice', idempotencyKey: 'dispatch-1' };
  const first = adapter.dispatch(input);
  const repeated = adapter.dispatch(input);
  assert.equal(first.job.id, 'job-dispatch-1');
  assert.deepEqual(repeated, first);
  assert.deepEqual(first.fieldUpdate, { jobId: 'job-dispatch-1', state: 'accepted', simulated: true });
  assert.deepEqual(adapter.auditEvents().map(({ action, entityId, sequence }) => ({ action, entityId, sequence })), [{ action: 'dispatch_created', entityId: 'job-dispatch-1', sequence: 1 }]);
});

test('mock dispatch does not make external calls', () => {
  const adapter = createMockDispatchAdapter({ now: () => '2026-11-23T18:10:00.000Z' });
  assert.throws(() => adapter.dispatch({ incidentId: 'incident-practice' }), /idempotencyKey is required/);
  assert.equal(adapter.auditEvents().length, 0);
});
