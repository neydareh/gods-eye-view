const UNUSABLE_HEALTH = new Set(['offline', 'unavailable', 'unsupported']);

export function createCameraReadinessScorer() {
  return Object.freeze({
    score({ cameraId, metadata = {}, health = {}, scoredAt }) {
      if (!cameraId) throw new TypeError('cameraId is required');
      const gaps = [];
      if (!metadata.name) gaps.push('camera name is missing');
      if (!metadata.location) gaps.push('camera location is missing');
      if (!metadata.source) gaps.push('camera source is missing');
      if (health.state === 'stale') gaps.push('camera feed is stale');
      if (health.state === 'offline') gaps.push('camera is offline');
      if (health.state === 'unavailable') gaps.push('camera is unavailable');
      if (health.state === 'unsupported') gaps.push('camera capability is unsupported');
      const unusable = UNUSABLE_HEALTH.has(health.state) || !metadata.source;
      const status = unusable ? 'Not usable' : gaps.length ? 'Limited' : 'Ready';
      return Object.freeze({ type: 'camera_readiness', cameraId, status, gaps: Object.freeze(gaps), scoredAt });
    },
    rescore(input) { return this.score(input); },
  });
}
