import { validatePipeline } from '../contracts/pipeline.js';
import { isPipelineVisible } from './models.js';

function representativePoint(geometry) {
  const lines = geometry.type === 'MultiLineString' ? geometry.coordinates : [geometry.coordinates];
  const points = lines.flat();
  const middle = points[Math.floor(points.length / 2)] ?? points[0];
  return [middle[0], middle[1]];
}

export function createPipelineMarkers({ pipelines = [], segments = [], authorized = true, callerContext } = {}) {
  const resolvedCallerContext = callerContext ?? { authorization: authorized === true };
  const used = new Set();
  return pipelines.flatMap((pipeline) => {
    validatePipeline(pipeline);
    if (!isPipelineVisible(pipeline, resolvedCallerContext)) return [];
    const geometry = pipeline.route ?? segments.find((segment) => segment.pipelineId === pipeline.id)?.geometry;
    if (!geometry) return [];
    const position = representativePoint(geometry);
    const key = position.join(',');
    let [longitude, latitude] = position;
    let offset = 0;
    while (used.has(`${longitude},${latitude}`)) {
      offset += 0.0001;
      longitude = position[0] + offset;
      latitude = position[1] + offset;
    }
    used.add(`${longitude},${latitude}`);
    return [{ id: `pipeline-marker-${pipeline.id}`, pipelineId: pipeline.id, label: pipeline.name, position: [longitude, latitude], visibilityPolicy: pipeline.visibilityPolicy }];
  });
}
