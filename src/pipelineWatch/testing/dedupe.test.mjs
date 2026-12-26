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
