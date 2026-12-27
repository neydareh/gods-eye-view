import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOperatorIdentity, OPERATOR_BOUNDARY } from '../../../server/pipelineWatch/access/operator.js';
import { createReviewActions } from '../incidents/review.js';

test('operator boundary stores a distinct claimed identity and refuses anonymous values', () => {
  assert.deepEqual(resolveOperatorIdentity({ operatorId: 'op-1', name: 'Alice' }), {
    ok: true,
    identity: { id: 'op-1', name: 'Alice' },
  });
  assert.equal(resolveOperatorIdentity({ operator: 'anonymous' }).code, 'operator_identity_required');
  assert.equal(resolveOperatorIdentity({ operator: 'Alice', actor: 'op-2' }).code, 'operator_identity_conflict');
  assert.match(OPERATOR_BOUNDARY.trust, /caller-claimed/);
});

test('review action refuses missing identity before storing and accepts a named identity', () => {
  let details;
  const review = createReviewActions({ overlayHost: { setRouteDetails(value) { details = value; } } });
  const confirm = review.open({ id: 'incident-operator' }).find((entry) => entry.title.includes('confirm'));
  assert.equal(confirm.form.submit({ reason: 'checked evidence' }), false);
  assert.match(details.lines.join('\n'), /operator_identity_required/);
  assert.equal(review.history().length, 0);
  assert.equal(confirm.form.submit({ operator: 'Alice', reason: 'checked evidence' }), true);
  assert.deepEqual(review.history()[0].operatorId, 'Alice');
  assert.equal(review.history()[0].operator, 'Alice');
});
