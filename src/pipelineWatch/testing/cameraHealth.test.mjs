import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCameraHealthPolicy } from '../../../server/pipelineWatch/analytics/cameraHealth.js';

const now = '2026-11-23T18:10:00.000Z';

test('camera-health policy emits typed degradation for staleness, confidence, and nuisance', () => {
  const policy = createCameraHealthPolicy({ staleAfterMs: 60_000, nuisanceLimit: 3 });
  const event = policy.assess({ cameraId: 'camera-1', now, samples: [
    { receivedAt: '2026-11-23T18:00:00.000Z', confidence: 0.2, nuisance: true },
    { receivedAt: '2026-11-23T18:00:05.000Z', confidence: 0.3, nuisance: true },
    { receivedAt: '2026-11-23T18:00:10.000Z', confidence: 0.4, nuisance: true },
  ] });
  assert.equal(event.type, 'camera_health');
  assert.equal(event.state, 'degraded');
  assert.deepEqual(event.reasons, ['sustained_staleness', 'low_confidence', 'repeated_nuisance']);
  assert.match(event.recommendedRemediation, /inspect camera feed/);
});

test('healthy camera emits a typed event with monitoring remediation', () => {
  const policy = createCameraHealthPolicy();
  const event = policy.assess({ cameraId: 'camera-2', now, samples: [{ receivedAt: now, confidence: 0.95 }] });
  assert.deepEqual(event, { type: 'camera_health', cameraId: 'camera-2', state: 'healthy', reasons: [], recommendedRemediation: 'continue monitoring', observedAt: now });
});
