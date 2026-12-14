import { validatePipeline, validateSegment } from '../contracts/pipeline.js';

function nowOf(value) { const date = value && typeof value.now === 'function' ? value.now() : value instanceof Date ? value : new Date(value); if (!Number.isFinite(date.getTime())) throw new TypeError('model freshness requires a valid instant'); return date; }
function freshness(updatedAt, instant, maxAgeMs) {
  const updated = new Date(updatedAt); const ageMs = instant.getTime() - updated.getTime();
  return { updatedAt: updated.toISOString(), ageMs, status: ageMs <= maxAgeMs ? 'current' : 'expired' };
}
const PROTECTED_VISIBILITY_POLICIES = new Set(['private', 'authorized', 'customer']);

/**
 * A caller is represented explicitly so visibility cannot accidentally become
 * a global permission switch. Public pipelines need no context; protected
 * pipelines require authorization and, when owned, a matching ownerId.
 */
export function isPipelineVisible(pipeline, callerContext) {
  if (!PROTECTED_VISIBILITY_POLICIES.has(pipeline.visibilityPolicy)) return true;
  if (!callerContext || callerContext.authorization !== true) return false;
  return pipeline.owner === undefined || callerContext.ownerId === pipeline.owner;
}

function callerContextOf(options) {
  if (Object.hasOwn(options, 'callerContext')) return options.callerContext;
  if (typeof options.authorized === 'boolean') return { authorization: options.authorized };
  return undefined;
}

export function createPipelineModel(pipelineInput, options = {}) {
  validatePipeline(pipelineInput);
  const callerContext = callerContextOf(options);
  if (!isPipelineVisible(pipelineInput, callerContext)) return null;
  const instant = nowOf(options.now ?? new Date()); const maxAgeMs = options.maxAgeMs ?? 86_400_000;
  return Object.freeze({
    id: pipelineInput.id, name: pipelineInput.name, route: pipelineInput.route, visibilityPolicy: pipelineInput.visibilityPolicy,
    ...(pipelineInput.owner === undefined ? {} : { owner: pipelineInput.owner }),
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
