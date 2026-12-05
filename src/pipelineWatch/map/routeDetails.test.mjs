import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRouteDetailsPanel } from './routeDetails.js';

test('route details exposes provenance and freshness fields on selection', () => {
  const panel = createRouteDetailsPanel();
  const selected = panel.select({ id: 'pipe-1', operator: 'Operator', product: 'crude_oil', regions: ['texas'], source: { id: 'source-1' }, updatedAt: '2026-11-23T18:00:00.000Z', confidence: 0.92, visibilityPolicy: 'public' });
  assert.deepEqual(selected, { id: 'pipe-1', operator: 'Operator', product: 'crude_oil', region: 'texas', source: 'source-1', freshness: '2026-11-23T18:00:00.000Z', confidence: 0.92, visibility: 'public' });
});
