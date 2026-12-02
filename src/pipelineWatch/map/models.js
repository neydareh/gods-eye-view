import { validatePipeline, validateSegment } from '../contracts/pipeline.js';

function nowOf(value) { const date = value && typeof value.now === 'function' ? value.now() : value instanceof Date ? value : new Date(value); if (!Number.isFinite(date.getTime())) throw new TypeError('model freshness requires a valid instant'); return date; }
function freshness(updatedAt, instant, maxAgeMs) {
  const updated = new Date(updatedAt); const ageMs = instant.getTime() - updated.getTime();
  return { updatedAt: updated.toISOString(), ageMs, status: ageMs <= maxAgeMs ? 'current' : 'expired' };
}
function visible(pipeline, authorized) { return !['private', 'authorized', 'customer'].includes(pipeline.visibilityPolicy) || authorized; }

export function createPipelineModel(pipelineInput, options = {}) {
  validatePipeline(pipelineInput);
  const authorized = options.authorized ?? true;
  if (!visible(pipelineInput, authorized)) return null;
  const instant = nowOf(options.now ?? new Date()); const maxAgeMs = options.maxAgeMs ?? 86_400_000;
  return Object.freeze({
    id: pipelineInput.id, name: pipelineInput.name, route: pipelineInput.route, visibilityPolicy: pipelineInput.visibilityPolicy,
    source: pipelineInput.source, freshness: freshness(pipelineInput.updatedAt, instant, maxAgeMs),
  });
}

export function createSegmentModel(segmentInput, pipelineInput, options = {}) {
  validateSegment(segmentInput, pipelineInput);
  const pipeline = createPipelineModel(pipelineInput, options);
  if (!pipeline) return null;
  return Object.freeze({ id: segmentInput.id, pipelineId: segmentInput.pipelineId, name: segmentInput.name, geometry: segmentInput.geometry, visibilityPolicy: pipeline.visibilityPolicy, source: pipeline.source, freshness: pipeline.freshness });
}

export function loadPipelineModels(pipelineInput, segments = [], options = {}) {
  const pipeline = createPipelineModel(pipelineInput, options);
  if (!pipeline) return null;
  return Object.freeze({ pipeline, segments: Object.freeze(segments.map((segment) => createSegmentModel(segment, pipelineInput, options))) });
}

export const createPipelineClientModel = createPipelineModel;
export const createSegmentClientModel = createSegmentModel;
