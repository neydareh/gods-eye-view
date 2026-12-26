import test from 'node:test';
import assert from 'node:assert/strict';
import { createDispatchAdapter } from '../../../server/pipelineWatch/adapters/dispatch.js';

const input = {
  incidentId: 'incident-dispatch',
  operator: 'operator-1',
  reason: 'Send crew',
  idempotencyKey: 'dispatch-001',
  payload: { team: 'north' },
};

test('dispatch sends a job once and reuses the same job for a repeated key', () => {
  let sends = 0;
  const adapter = createDispatchAdapter({
    transport: {
      send(job) {
        sends++;
        return { carrierId: job.id };
      },
    },
    now: () => '2026-11-23T18:10:00.000Z',
  });
  const first = adapter.dispatch(input);
  const repeated = adapter.dispatch({ ...input });
  assert.equal(sends, 1);
  assert.equal(first.job.id, repeated.job.id);
  assert.equal(repeated.reused, true);
  assert.equal(first.job.state, 'sent');
});

test('a failed send can retry without creating a second job', () => {
  let sends = 0;
  const adapter = createDispatchAdapter({
    transport: {
      send(job) {
        sends++;
        if (sends === 1) throw new Error('carrier timeout');
        return { carrierId: job.id };
      },
    },
  });
  const failed = adapter.dispatch(input);
  const retried = adapter.retry(input.idempotencyKey);
  assert.equal(failed.job.state, 'failed');
  assert.equal(retried.job.state, 'sent');
  assert.equal(retried.job.id, failed.job.id);
  assert.equal(sends, 2);
});

test('acknowledgement moves the existing job to acknowledged', () => {
  const adapter = createDispatchAdapter({ transport: { send() {} } });
  const sent = adapter.dispatch(input);
  const acknowledged = adapter.acknowledge({
    jobId: sent.job.id,
    receivedAt: '2026-11-23T18:11:00.000Z',
    carrierId: 'carrier-1',
  });
  assert.equal(acknowledged.id, sent.job.id);
  assert.equal(acknowledged.state, 'acknowledged');
  assert.deepEqual(acknowledged.acknowledgement, {
    receivedAt: '2026-11-23T18:11:00.000Z',
    carrierId: 'carrier-1',
  });
});

test('response updates apply to the job they identify', () => {
  const adapter = createDispatchAdapter({ transport: { send() {} } });
  const sent = adapter.dispatch(input);
  const completed = adapter.updateResponse({
    jobId: sent.job.id,
    state: 'completed',
    outcome: 'crew-on-site',
    completedAt: '2026-11-23T18:20:00.000Z',
  });
  assert.equal(completed.id, sent.job.id);
  assert.equal(completed.state, 'completed');
  assert.deepEqual(completed.response, {
    outcome: 'crew-on-site',
    completedAt: '2026-11-23T18:20:00.000Z',
  });
});

test('reusing a key with different content is rejected', () => {
  const adapter = createDispatchAdapter({ transport: { send() {} } });
  adapter.dispatch(input);
  assert.throws(
    () => adapter.dispatch({ ...input, payload: { team: 'south' } }),
    /different content/,
  );
});
