import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanupExpired, withRetention } from '../../../server/pipelineWatch/storage/retention.js';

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
