export function canViewScadaSegment(source, actor, mapping) {
  if (typeof source?.canViewSegment !== 'function') return false;
  try {
    return source.canViewSegment({ actor, routeId: mapping.routeId, segmentId: mapping.segmentId }) === true;
  } catch {
    return false;
  }
}
