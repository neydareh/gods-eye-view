import { isPipelineVisible } from '../map/models.js';

/**
 * Keep protected pipeline data out of every downstream view model unless the
 * existing map visibility predicate permits the caller to see it.
 */
export function filterVisiblePipelineData({ pipelines = [], segments = [], callerContext } = {}) {
  const visiblePipelines = pipelines.filter((pipeline) => isPipelineVisible(pipeline, callerContext));
  const visiblePipelineIds = new Set(visiblePipelines.map((pipeline) => pipeline.id));
  return {
    pipelines: visiblePipelines,
    segments: segments.filter((segment) => visiblePipelineIds.has(segment.pipelineId)),
  };
}
