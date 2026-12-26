import assert from 'node:assert/strict';
import test from 'node:test';
import { createReviewActions } from '../incidents/review.js';

test('review refuses a blank reason and keeps history empty', () => {
  let details;
  const review = createReviewActions({ overlayHost: { setRouteDetails(value) { details = value; } } });
  const entries = review.open({ id: 'incident-1' });
  entries[0].form.submit({ operator: 'operator-1', reason: '   ' });
  assert.match(details.lines.join('\n'), /reason is required/i);
  assert.equal(review.history().length, 0);
});

test('all review actions persist once and never call the dispatch writer', () => {
  const review = createReviewActions({
    overlayHost: { setEntries() {}, setVisible() {}, setRouteDetails() {} },
    now: () => '2026-12-26T12:00:00.000Z',
  });
  const entries = review.open({ id: 'incident-2' });
  for (const entry of entries) entry.form.submit({ operator: 'operator-2', reason: `reason for ${entry.title}` });
  assert.deepEqual(review.history().map((decision) => decision.action).sort(), ['confirm', 'dismiss', 'escalate', 'more-review']);
  assert.equal(review.history().every((decision) => decision.operator === 'operator-2' && decision.occurredAt), true);
  assert.equal('dispatchWriter' in review, false);
  assert.match(review.boundary.dispatch, /no dispatch capability/);
});

test('a second operator is retained separately and a repeat is refused', () => {
  let details;
  const review = createReviewActions({ overlayHost: { setRouteDetails(value) { details = value; } } });
  const confirm = review.open({ id: 'incident-3' }).find((entry) => entry.title.includes('confirm'));
  assert.equal(confirm.form.submit({ operator: 'alice', reason: 'first' }), true);
  assert.equal(confirm.form.submit({ operator: 'bob', reason: 'second' }), true);
  assert.equal(review.history().length, 2);
  assert.equal(confirm.form.submit({ operator: 'bob', reason: 'third' }), false);
  assert.match(details.lines.join('\n'), /already exists for bob/);
});

test('history is scoped to the open incident', () => {
  const review = createReviewActions({ overlayHost: { setRouteDetails() {} } });
  const first = review.open({ id: 'incident-a' }).find((entry) => entry.title.includes('confirm'));
  first.form.submit({ operator: 'alice', reason: 'first incident' });
  review.open({ id: 'incident-b' });
  assert.deepEqual(review.history(), []);
});
