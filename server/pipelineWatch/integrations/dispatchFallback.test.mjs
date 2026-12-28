import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDispatchSender } from './dispatchSend.js';
import { createDispatchFallback } from './dispatchFallback.js';

function makeFallback({ fallbackSend = () => ({ acceptedBy: 'mock-fallback' }) } = {}) {
  const approval = { id: 'approval-1', incidentId: 'incident-1' };
  const approvalRegistry = { get(id) { return id === approval.id ? approval : undefined; } };
  let webhookCalls = 0;
  let fallbackCalls = 0;
  let webhookPayload = null;
  const sender = createDispatchSender({
    approvalRegistry,
    adapter: { send(payload) { webhookCalls += 1; webhookPayload = payload; throw new Error('webhook unavailable'); } },
  });
  const fallback = createDispatchFallback({
    dispatchSender: sender,
    approvalRegistry,
    fallbackTransport: { send(payload) { fallbackCalls += 1; return fallbackSend(payload); } },
    now: () => '2026-12-26T20:00:00.000Z',
  });
  return { approval, sender, fallback, counts: () => ({ webhookCalls, fallbackCalls }), webhookPayload: () => webhookPayload };
}

test('approved webhook failure reaches the fallback once with the same approval and key', () => {
  const seen = [];
  const setup = makeFallback({ fallbackSend(payload) { seen.push(payload); return { channel: 'sms-email-mock' }; } });
  const input = { incidentId: 'incident-1', approvalId: 'approval-1', idempotencyKey: 'dispatch-1', requestedAt: '2026-12-26T20:00:00.000Z' };
  const first = setup.fallback.send(input);
  const repeated = setup.fallback.send(input);
  assert.equal(first.accepted, true);
  assert.equal(first.route, 'fallback');
  assert.equal(first.fallbackAttempted, true);
  assert.equal(first.delivered, false);
  assert.match(first.webhook.message, /webhook unavailable/);
  assert.equal(first.approvalId, 'approval-1');
  assert.equal(first.idempotencyKey, 'dispatch-1');
  assert.equal(setup.webhookPayload().approvalId, 'approval-1');
  assert.equal(setup.webhookPayload().idempotencyKey, 'dispatch-1');
  assert.equal(seen[0].approvalId, 'approval-1');
  assert.equal(seen[0].idempotencyKey, 'dispatch-1');
  assert.equal(repeated.reused, true);
  assert.deepEqual(setup.counts(), { webhookCalls: 1, fallbackCalls: 1 });
  assert.match(setup.fallback.boundary.idempotency, /process-lifetime/);
});

test('adapter failure records distinct sender refusal and fallback attempt audits', () => {
  const setup = makeFallback();
  const result = setup.fallback.send({ incidentId: 'incident-1', approvalId: 'approval-1', idempotencyKey: 'dispatch-audit-1' });
  assert.equal(result.accepted, true);
  assert.deepEqual(setup.sender.audit().map(({ action, code, idempotencyKey }) => ({ action, code, idempotencyKey })), [
    { action: 'dispatch_refused', code: 'transport_unavailable', idempotencyKey: 'dispatch-audit-1' },
  ]);
  assert.deepEqual(setup.fallback.audit().map(({ route, idempotencyKey, delivered }) => ({ route, idempotencyKey, delivered })), [
    { route: 'fallback', idempotencyKey: 'dispatch-audit-1', delivered: false },
  ]);
  assert.notEqual(setup.sender.audit()[0].action, setup.fallback.audit()[0].route);
  assert.match(setup.fallback.boundary.failedWebhook, /records a transport_unavailable refusal/);
});

test('unapproved dispatch never reaches webhook or fallback', () => {
  const setup = makeFallback();
  const result = setup.fallback.send({ incidentId: 'incident-1', approvalId: 'missing', idempotencyKey: 'dispatch-2' });
  assert.equal(result.accepted, false);
  assert.equal(result.error.code, 'approval_required');
  assert.match(result.error.message, /recorded approval is required/);
  assert.deepEqual(setup.counts(), { webhookCalls: 0, fallbackCalls: 0 });
});

test('approval lookup failure never reaches the fallback transport', () => {
  let fallbackCalls = 0;
  const sender = createDispatchSender({ approvalRegistry: { get() { throw new Error('registry down'); } }, adapter: { send() { throw new Error('webhook unavailable'); } } });
  const fallback = createDispatchFallback({
    dispatchSender: sender,
    approvalRegistry: { get() { throw new Error('registry down'); } },
    fallbackTransport: { send() { fallbackCalls += 1; } },
  });
  const result = fallback.send({ incidentId: 'incident-1', approvalId: 'unvalidated', idempotencyKey: 'dispatch-preflight' });
  assert.equal(result.accepted, false);
  assert.equal(result.error.code, 'approval_unavailable');
  assert.equal(fallbackCalls, 0);
  assert.equal(sender.audit().length, 0);
});

test('sender registry failure after preflight is refused without fallback', () => {
  let lookups = 0;
  let webhookCalls = 0;
  let fallbackCalls = 0;
  const approval = { id: 'approval-flaky', incidentId: 'incident-flaky' };
  const registry = { get() { lookups += 1; if (lookups === 1) return approval; throw new Error('registry down'); } };
  const sender = createDispatchSender({ approvalRegistry: registry, adapter: { send() { webhookCalls += 1; throw new Error('webhook unavailable'); } } });
  const fallback = createDispatchFallback({ dispatchSender: sender, approvalRegistry: registry, fallbackTransport: { send() { fallbackCalls += 1; } } });
  const result = fallback.send({ incidentId: approval.incidentId, approvalId: approval.id, idempotencyKey: 'dispatch-flaky' });
  assert.equal(result.accepted, false);
  assert.equal(result.error.code, 'dispatch_sender_failure');
  assert.match(result.error.message, /registry down/);
  assert.equal(webhookCalls, 0);
  assert.equal(fallbackCalls, 0);
  assert.equal(lookups, 2);
});

test('fallback key cannot be reused for another incident', () => {
  const setup = makeFallback();
  const input = { incidentId: 'incident-1', approvalId: 'approval-1', idempotencyKey: 'dispatch-3' };
  setup.fallback.send(input);
  const conflict = setup.fallback.send({ ...input, incidentId: 'incident-2' });
  assert.equal(conflict.accepted, false);
  assert.equal(conflict.error.code, 'idempotency_key_conflict');
  assert.match(conflict.error.message, /incident-1/);
});
