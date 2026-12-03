import { validatePipeline, validateSegment } from '../contracts/pipeline.js';

export function createRouteLayer({ pipelines = [], segments = [], authorized = true } = {}) {
  const entities = new Map(); let enabled = true;
  const refresh = () => {
    entities.clear();
    if (!enabled) return [];
    for (const pipeline of pipelines) {
      validatePipeline(pipeline);
      if (!authorized && ['authorized', 'customer', 'private'].includes(pipeline.visibilityPolicy)) continue;
      const routeSegments = segments.filter((segment) => segment.pipelineId === pipeline.id);
      routeSegments.forEach((segment) => { validateSegment(segment, pipeline); entities.set(segment.id, { id: segment.id, pipelineId: pipeline.id, geometry: segment.geometry, source: pipeline.source }); });
    }
    return [...entities.values()];
  };
  const setEnabled = (value) => { enabled = Boolean(value); return refresh(); };
  const destroy = () => entities.clear();
  refresh();
  return Object.freeze({ id: 'pipeline-watch-routes', refresh, setEnabled, destroy, entities: () => [...entities.values()] });
}
