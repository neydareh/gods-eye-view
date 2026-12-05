import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterNuisanceEvent } from '../../../server/pipelineWatch/analytics/nuisance.js';

test('suppresses each nuisance-only class with a reason', () => {
  for (const [nuisance, reason] of [['animal', 'animal_motion'], ['vegetation', 'vegetation_motion'], ['rain', 'rain_obscuration'], ['headlights', 'headlight_glare']]) {
    const result = filterNuisanceEvent({ id: `n-${nuisance}`, type: 'candidate', nuisance });
    assert.equal(result.decision, 'suppress'); assert.equal(result.reason, reason);
  }
});

test('downgrades genuine entry and retains clean events', () => {
  const genuine = filterNuisanceEvent({ id: 'entry-1', type: 'intrusion', nuisance: 'animal' });
  assert.equal(genuine.decision, 'downgrade'); assert.equal(genuine.reason, 'animal_motion');
  const clean = filterNuisanceEvent({ id: 'entry-2', type: 'intrusion' });
  assert.equal(clean.decision, 'retain'); assert.equal(clean.reason, 'no_nuisance');
});
