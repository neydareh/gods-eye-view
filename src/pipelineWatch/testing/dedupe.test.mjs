import assert from 'node:assert/strict';
import test from 'node:test';
import { createIncidentDeduper } from '../../../server/pipelineWatch/analytics/dedupe.js';

const base = { pipelineId: 'pipe-1', segmentId: 'seg-1', sources: ['camera'], crossSourceBasis: 'declared' };
const deduper = createIncidentDeduper();

test('duplicate callbacks collapse on provider identity and return an audit decision', () => {
  const result = deduper.dedupe({ contexts: [
    { ...base, id: 'first', providerEventId: 'provider-1', contentKey: 'frame-a', timeWindow: { start: '2026-11-23T18:00:00Z' } },
    { ...base, id: 'retry', providerEventId: 'provider-1', contentKey: 'different', timeWindow: { start: '2026-11-23T18:05:00Z' } },
  ] });
  assert.equal(result.incidents.length, 1);
  assert.equal(result.decisions[1].duplicateType, 'duplicate-callback');
  assert.equal(result.decisions[1].action, 'merge');
});

test('repeated physical evidence merges by content and time even with different ids', () => {
  const result = deduper.dedupe({ contexts: [
    { ...base, id: 'observation-a', contentKey: 'same-frame', timeWindow: { start: '2026-11-23T18:00:00Z' } },
    { ...base, id: 'observation-b', contentKey: 'same-frame', timeWindow: { start: '2026-11-23T18:00:30Z' } },
  ] });
  assert.equal(result.incidents.length, 1);
  assert.equal(result.decisions[1].duplicateType, 'repeated-observation');
});

test('real incidents minutes apart stay separate and weaker context basis is preserved', () => {
  const result = deduper.dedupe({ contexts: [
    { ...base, id: 'one', contentKey: 'frame', crossSourceBasis: 'declared', timeWindow: { start: '2026-11-23T18:00:00Z' } },
    { ...base, id: 'two', contentKey: 'frame', crossSourceBasis: 'partial-inferred', timeWindow: { start: '2026-11-23T18:03:00Z' } },
  ] });
  assert.equal(result.incidents.length, 2);
  assert.equal(result.decisions[1].action, 'new');
});

test('merging never upgrades a partial cross-source basis', () => {
  const result = deduper.dedupe({ contexts: [
    { ...base, id: 'declared', contentKey: 'frame', crossSourceBasis: 'declared', timeWindow: { start: '2026-11-23T18:00:00Z' } },
    { ...base, id: 'partial', contentKey: 'frame', crossSourceBasis: 'partial-inferred', timeWindow: { start: '2026-11-23T18:00:30Z' } },
  ] });
  assert.equal(result.incidents[0].context.crossSourceBasis, 'partial-inferred');
  assert.equal(result.decisions[1].crossSourceBasis, 'partial-inferred');
});

test('returned incidents can be reused without freezing or mutating caller data', () => {
  const first = deduper.dedupe({ contexts: [{ ...base, id: 'round-one', providerEventId: 'evt-1', contentKey: 'round-trip', timeWindow: { start: '2026-11-23T18:00:00Z' } }] });
  const existing = first.incidents;
  assert.equal(Object.isFrozen(existing[0]), true);
  const second = deduper.dedupe({ existingIncidents: existing, contexts: [{ ...base, id: 'round-two', providerEventId: 'evt-1', contentKey: 'round-trip', timeWindow: { start: '2026-11-23T18:00:30Z' } }] });
  assert.equal(second.decisions[0].action, 'merge');
  assert.equal(Object.isFrozen(existing[0]), true);
  assert.notStrictEqual(second.incidents[0], existing[0]);
});

test('provider identities accumulate through a content merge for later callback dedupe', () => {
  const first = deduper.dedupe({ contexts: [{ ...base, id: 'one', providerEventId: 'evt-1', contentKey: 'identity-chain', timeWindow: { start: '2026-11-23T18:00:00Z' } }] });
  const second = deduper.dedupe({ existingIncidents: first.incidents, contexts: [{ ...base, id: 'two', providerEventId: 'evt-2', contentKey: 'identity-chain', timeWindow: { start: '2026-11-23T18:00:30Z' } }] });
  assert.equal(second.decisions[0].action, 'merge');
  const third = deduper.dedupe({ existingIncidents: second.incidents, contexts: [{ ...base, id: 'retry-two', providerEventId: 'evt-2', timeWindow: { start: '2026-11-23T18:00:31Z' } }] });
  assert.equal(third.decisions[0].duplicateType, 'duplicate-callback');
  assert.equal(third.incidents.length, 1);
});

test('contexts without a content key or provider identity never merge', () => {
  const result = deduper.dedupe({ contexts: [
    { ...base, id: 'unkeyed-a', timeWindow: { start: '2026-11-23T18:00:00Z' } },
    { ...base, id: 'unkeyed-b', timeWindow: { start: '2026-11-23T18:00:30Z' } },
  ] });
  assert.equal(result.incidents.length, 2);
  assert.match(result.reason, /unmatched inputs remain separate/);
});
