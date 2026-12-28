import assert from 'node:assert/strict';
import test from 'node:test';
import { createResponseLeadNotifier } from './notifications.js';

const incident = {
  id: 'incident-notify-1',
  responseLead: { id: 'lead-1', name: 'Alex Lead', email: 'lead@example.test' },
  sourceReferences: ['scada:tag-7', 'thermal:cam-2'],
  evidenceIds: ['evidence-1'],
  severity: 'high',
};

test('confirm sends one complete incident notification and repeats are idempotent', () => {
  const calls = [];
  const notifier = createResponseLeadNotifier({ send(value) { calls.push(value); }, now: () => '2026-12-27T12:00:00.000Z' });
  const first = notifier.notify(incident, 'confirm');
  const repeat = notifier.notify(incident, 'confirm');
  assert.equal(first.sent, true);
  assert.equal(repeat.duplicate, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].payload, incident);
  assert.deepEqual(calls[0].payload.sourceReferences, ['scada:tag-7', 'thermal:cam-2']);
  assert.deepEqual(calls[0].payload.evidenceIds, ['evidence-1']);
  assert.equal(calls[0].recipient.email, 'lead@example.test');
  assert.match(notifier.boundary.idempotency, /incident id, decision, and response-lead identity/);
});

test('escalation notifies, while acknowledgement, dismissal, and more-review do not', () => {
  const calls = [];
  const notifier = createResponseLeadNotifier({ send(value) { calls.push(value); } });
  assert.equal(notifier.notify(incident, 'escalate').sent, true);
  assert.equal(notifier.notify(incident, 'acknowledge').sent, false);
  assert.equal(notifier.notify(incident, 'dismiss').sent, false);
  assert.equal(notifier.notify(incident, 'more_review').sent, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].decision, 'escalate');
});

test('resulting confirmed and escalated states map explicitly to notifying actions', () => {
  const calls = [];
  const notifier = createResponseLeadNotifier({ send(value) { calls.push(value); } });
  assert.equal(notifier.notify({ ...incident, id: 'incident-confirmed' }, 'confirmed').sent, true);
  assert.equal(notifier.notify({ ...incident, id: 'incident-escalated' }, 'escalated').sent, true);
  assert.deepEqual(calls.map((call) => call.decision), ['confirm', 'escalate']);
  assert.match(notifier.boundary.integration, /practice review path calls notify/);
});

test('missing lead sends nothing and does not invent a recipient', () => {
  const calls = [];
  const notifier = createResponseLeadNotifier({ send(value) { calls.push(value); } });
  const result = notifier.notify({ id: 'incident-no-lead', evidenceIds: ['e-2'] }, 'confirm');
  assert.equal(result.sent, false);
  assert.match(result.reason, /no assigned response lead/);
  assert.equal(calls.length, 0);
});
