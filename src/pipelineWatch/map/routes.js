import { validatePipeline, validateSegment } from '../contracts/pipeline.js';
import { createPipelineModel } from './models.js';

export function createRouteLayer({ pipelines = [], segments = [], authorized = true, callerContext } = {}) {
  const resolvedCallerContext = callerContext ?? { authorization: authorized === true };
  const entities = new Map(); let enabled = true;
  const refresh = () => {
    entities.clear();
    if (!enabled) return [];
    for (const pipeline of pipelines) {
      validatePipeline(pipeline);
      const pipelineModel = createPipelineModel(pipeline, { callerContext: resolvedCallerContext });
      if (!pipelineModel) continue;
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
