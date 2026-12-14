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
  const target = height <= localEnter
    ? PIPELINE_LOD_LEVELS.LOCAL
    : height < routeEnter
      ? PIPELINE_LOD_LEVELS.ROUTE
      : PIPELINE_LOD_LEVELS.WORLD;
  if (!previousLevel || previousLevel === target) return target;
  const distance = Math.abs([PIPELINE_LOD_LEVELS.LOCAL, PIPELINE_LOD_LEVELS.ROUTE, PIPELINE_LOD_LEVELS.WORLD].indexOf(target)
    - [PIPELINE_LOD_LEVELS.LOCAL, PIPELINE_LOD_LEVELS.ROUTE, PIPELINE_LOD_LEVELS.WORLD].indexOf(previousLevel));
  if (distance > 1) return target;
  if (previousLevel === PIPELINE_LOD_LEVELS.LOCAL && target === PIPELINE_LOD_LEVELS.ROUTE)
    return height > localExit ? target : previousLevel;
  if (previousLevel === PIPELINE_LOD_LEVELS.ROUTE && target === PIPELINE_LOD_LEVELS.LOCAL)
    return height <= localEnter ? target : previousLevel;
  if (previousLevel === PIPELINE_LOD_LEVELS.ROUTE && target === PIPELINE_LOD_LEVELS.WORLD)
    return height >= routeExit ? target : previousLevel;
  if (previousLevel === PIPELINE_LOD_LEVELS.WORLD && target === PIPELINE_LOD_LEVELS.ROUTE)
    return height < routeEnter ? target : previousLevel;
  return target;
}

export function pipelineLodForHeight(height) {
  return resolvePipelineLod(height);
}
