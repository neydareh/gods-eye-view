import { normalizeSourceHealth } from '../adapters/health.js';

export function createCameraHealthPolicy({ staleAfterMs = 60_000, lowConfidenceThreshold = 0.5, nuisanceLimit = 3 } = {}) {
  return Object.freeze({
    assess({ cameraId, samples = [], now }) {
      if (!cameraId) throw new TypeError('cameraId is required');
      const latest = samples.at(-1);
      const reasons = [];
      const health = normalizeSourceHealth({
        sourceId: cameraId,
        lastValidAt: latest?.receivedAt,
        now,
        staleAfterMs,
      });
      if (health.state === 'stale') reasons.push('sustained_staleness');
      const lowConfidence = samples.filter((sample) => sample.confidence < lowConfidenceThreshold).length;
      if (lowConfidence > 0) reasons.push('low_confidence');
      const nuisanceCount = samples.filter((sample) => sample.nuisance === true || sample.type === 'nuisance').length;
      if (nuisanceCount >= nuisanceLimit) reasons.push('repeated_nuisance');
      const degraded = reasons.length > 0;
      return Object.freeze({
        type: 'camera_health',
        cameraId,
        state: degraded ? 'degraded' : 'healthy',
        reasons: Object.freeze(reasons),
        recommendedRemediation: degraded ? 'inspect camera feed and recalibrate or replace the source' : 'continue monitoring',
        observedAt: now,
      });
    },
  });
}
