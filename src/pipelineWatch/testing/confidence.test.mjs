import assert from 'node:assert/strict';
import test from 'node:test';
import { CONFIDENCE_POLICY, createConfidenceWeighter } from '../../../server/pipelineWatch/analytics/confidence.js';

const weight = createConfidenceWeighter();

for (const condition of ['rain', 'fog', 'dawn', 'dusk']) {
  test(`${condition} lowers detection confidence according to the named policy`, () => {
    const context = condition === 'rain' ? { weather: 'rain' } : condition === 'fog' ? { weather: 'fog' } : { hour: condition === 'dawn' ? 6 : 19 };
    const result = weight.weigh({ confidence: 0.8, context });
    assert.equal(result.confidence, 0.8 * CONFIDENCE_POLICY[condition].multiplier);
    assert.deepEqual(result.conditions, [condition]);
    assert.equal(result.applied, true);
  });
}

test('rain and fog compose multiplicatively and remain bounded', () => {
  const result = weight.weigh({ confidence: 0.8, context: { weather: 'rain', fog: true } });
  assert.equal(result.confidence, 0.8 * CONFIDENCE_POLICY.rain.multiplier * CONFIDENCE_POLICY.fog.multiplier);
  assert.ok(result.confidence > 0 && result.confidence <= 1);
  assert.match(result.reason, /named policy table/);
});

test('missing weather/time context leaves confidence unchanged and says why', () => {
  const result = weight.weigh({ confidence: 0.8 });
  assert.equal(result.confidence, 0.8);
  assert.equal(result.applied, false);
  assert.match(result.reason, /absent/);
});
