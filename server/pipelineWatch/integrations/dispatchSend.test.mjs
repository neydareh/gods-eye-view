import assert from 'node:assert/strict';
import test from 'node:test';
import { createDispatchSender } from './dispatchSend.js';

test('dispatch rejects without the recorded approval reference', () => {
  let calls = 0;
  const sender = createDispatchSender({ approvalRegistry: { get() { return undefined; } }, adapter: { send() { calls += 1; } } });
  const result = sender.send({ incidentId: 'incident-1', approvalId: 'approval-fake', idempotencyKey: 'dispatch-1' });
  assert.equal(result.accepted, false);
  assert.equal(result.error.field, 'approvalId');
  assert.equal(calls, 0);
  assert.equal(sender.audit()[0].action, 'dispatch_refused');
});

test('recorded approval reaches the injected adapter once and is auditable', () => {
  let calls = 0;
  const approval = { id: 'approval-1', incidentId: 'incident-1' };
  const sender = createDispatchSender({ approvalRegistry: { get(id) { return id === approval.id ? approval : undefined; } }, adapter: { send(payload) { calls += 1; return { state: 'queued', receivedApproval: payload.approvalId }; } }, now: () => '2026-12-26T12:00:00.000Z' });
  const first = sender.send({ incidentId: 'incident-1', approvalId: 'approval-1', idempotencyKey: 'dispatch-1' });
  const second = sender.send({ incidentId: 'incident-1', approvalId: 'approval-1', idempotencyKey: 'dispatch-1' });
  assert.equal(first.accepted, true);
  assert.equal(second.reused, true);
  assert.equal(calls, 1);
  assert.deepEqual(sender.audit()[0], { action: 'dispatch_requested', jobId: 'dispatch-dispatch-1', incidentId: 'incident-1', approvalId: 'approval-1', occurredAt: '2026-12-26T12:00:00.000Z' });
});

test('reusing a key for another incident refuses instead of returning the first job', () => {
  const approval = { id: 'approval-1', incidentId: 'incident-1' };
  const sender = createDispatchSender({ approvalRegistry: { get(id) { return id === approval.id ? approval : undefined; } }, adapter: { send() { return { state: 'queued' }; } }, now: () => '2026-12-26T12:00:00.000Z' });
  assert.equal(sender.send({ incidentId: 'incident-1', approvalId: 'approval-1', idempotencyKey: 'k1' }).accepted, true);
  const conflict = sender.send({ incidentId: 'incident-2', approvalId: 'approval-missing', idempotencyKey: 'k1' });
  assert.equal(conflict.accepted, false);
  assert.equal(conflict.error.code, 'idempotency_key_conflict');
  assert.match(conflict.error.message, /incident-1/);
  assert.equal(sender.audit()[1].action, 'dispatch_refused');
});
