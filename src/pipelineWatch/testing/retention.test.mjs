import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanupExpired, withRetention } from '../../../server/pipelineWatch/storage/retention.js';
import { createAuditEventWriter } from '../../../server/pipelineWatch/audit/events.js';

const evidence = { id: 'evidence-1', locator: 'fixture://evidence/1' };

test('exposes retention policy and safely marks eligible evidence expired', () => {
  const retained = withRetention(evidence, { policy: 'incident-audit', expiresAt: '2026-11-23T19:00:00.000Z' });
  const audit = withRetention({ id: 'audit-1', event: 'review_recorded' }, { policy: 'incident-audit', expiresAt: '2026-11-23T19:00:00.000Z' });
  assert.equal(retained.retention.state, 'active');
  assert.equal(audit.retention.state, 'active'); assert.equal(audit.retention.policy, 'incident-audit');
  const before = cleanupExpired([retained], '2026-11-23T18:59:59.000Z');
  assert.equal(before[0].retention.state, 'active');
  const expired = cleanupExpired(before, '2026-11-23T19:00:00.000Z');
  assert.equal(expired[0].retention.state, 'expired'); assert.equal(expired[0].id, evidence.id);
  assert.deepEqual(cleanupExpired(expired, '2026-11-23T20:00:00.000Z'), expired);
});

test('cleanup applies the same retention expiry to audit records', () => {
  const writer = createAuditEventWriter({ store: undefined, clock: () => '2026-11-23T18:00:00.000Z' });
  const appended = writer.append({ action: 'review_recorded', entityType: 'incident', entityId: 'incident-1', incidentId: 'incident-1' });
  const retained = withRetention(appended, { policy: 'incident-audit', expiresAt: '2026-11-23T19:00:00.000Z' });
  assert.equal(retained.retention.state, 'active');
  assert.equal(retained.retention.policy, 'incident-audit');
  assert.equal(retained.action, 'review_recorded');
  const tooEarly = cleanupExpired([retained], '2026-11-23T18:59:59.000Z');
  assert.equal(tooEarly[0].retention.state, 'active');
  const expired = cleanupExpired(tooEarly, '2026-11-23T19:00:00.000Z');
  assert.equal(expired[0].retention.state, 'expired');
  assert.equal(expired[0].retention.processedAt, '2026-11-23T19:00:00.000Z');
  assert.equal(expired[0].id, retained.id);
  assert.deepEqual(cleanupExpired(expired, '2026-11-23T21:00:00.000Z'), expired);
});
