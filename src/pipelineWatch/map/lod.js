export const PIPELINE_LOD_LEVELS = Object.freeze({
  WORLD: 'world',
  ROUTE: 'route',
  LOCAL: 'local',
});

// Heights are metres above the ellipsoid. The 10% bands prevent a camera
// hovering at a boundary from repeatedly replacing the overlay entries.
export const PIPELINE_LOD_THRESHOLDS = Object.freeze({
  routeEnter: 450_000,
  routeExit: 550_000,
  localEnter: 90_000,
  localExit: 110_000,
});

function validHeight(height) {
  return Number.isFinite(height) && height >= 0;
}

/** Resolve the representation for a camera height, retaining the prior level inside hysteresis bands. */
export function resolvePipelineLod(height, previousLevel) {
  if (!validHeight(height)) return previousLevel ?? PIPELINE_LOD_LEVELS.WORLD;
  const { routeEnter, routeExit, localEnter, localExit } = PIPELINE_LOD_THRESHOLDS;
  if (previousLevel === PIPELINE_LOD_LEVELS.LOCAL) {
    return height > localExit ? PIPELINE_LOD_LEVELS.ROUTE : PIPELINE_LOD_LEVELS.LOCAL;
  }
  if (previousLevel === PIPELINE_LOD_LEVELS.ROUTE) {
    if (height <= localEnter) return PIPELINE_LOD_LEVELS.LOCAL;
    if (height >= routeExit) return PIPELINE_LOD_LEVELS.WORLD;
    return PIPELINE_LOD_LEVELS.ROUTE;
  }
  if (previousLevel === PIPELINE_LOD_LEVELS.WORLD) {
    return height < routeEnter ? PIPELINE_LOD_LEVELS.ROUTE : PIPELINE_LOD_LEVELS.WORLD;
  }
  if (height <= localEnter) return PIPELINE_LOD_LEVELS.LOCAL;
  return height < routeEnter ? PIPELINE_LOD_LEVELS.ROUTE : PIPELINE_LOD_LEVELS.WORLD;
}

export function pipelineLodForHeight(height) {
  return resolvePipelineLod(height);
}
