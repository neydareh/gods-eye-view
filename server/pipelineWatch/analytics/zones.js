function pointFrom(value) {
  if (Array.isArray(value) && value.length >= 2) return [Number(value[0]), Number(value[1])];
  if (value && Number.isFinite(value.lon) && Number.isFinite(value.lat)) return [value.lon, value.lat];
  if (value && Number.isFinite(value.longitude) && Number.isFinite(value.latitude)) return [value.longitude, value.latitude];
  throw new TypeError('observation position must be [longitude, latitude] or {lon, lat}');
}

function ringFor(zone) {
  const geometry = zone?.geometry ?? zone;
  if (geometry?.type === 'Feature') return ringFor(geometry.geometry);
  if (geometry?.type === 'Polygon') return geometry.coordinates?.[0];
  if (Array.isArray(geometry?.coordinates)) return geometry.coordinates;
  if (Array.isArray(zone?.polygon)) return zone.polygon;
  return null;
}

function onSegment(point, a, b) {
  const cross = (point[1] - a[1]) * (b[0] - a[0]) - (point[0] - a[0]) * (b[1] - a[1]);
  if (Math.abs(cross) > 1e-10) return false;
  return point[0] >= Math.min(a[0], b[0]) - 1e-10 && point[0] <= Math.max(a[0], b[0]) + 1e-10
    && point[1] >= Math.min(a[1], b[1]) - 1e-10 && point[1] <= Math.max(a[1], b[1]) + 1e-10;
}

function contains(point, ring) {
  if (!Array.isArray(ring) || ring.length < 3) return false;
  let inside = false;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
    const current = pointFrom(ring[index]);
    const prior = pointFrom(ring[previous]);
    if (onSegment(point, prior, current)) return true;
    if ((current[1] > point[1]) !== (prior[1] > point[1])) {
      const x = ((prior[0] - current[0]) * (point[1] - current[1])) / (prior[1] - current[1]) + current[0];
      if (point[0] < x) inside = !inside;
    }
  }
  return inside;
}

/** Return the first matching zone, with boundaries treated as inside. */
export function matchZone(position, zones = []) {
  const point = pointFrom(position);
  const candidates = Array.isArray(zones) ? zones : [zones];
  return candidates
    .map((zone, index) => ({ zone, index }))
    .filter(({ zone }) => contains(point, ringFor(zone)))
    .sort((left, right) => (right.zone.priority ?? 0) - (left.zone.priority ?? 0) || left.index - right.index)
    .map(({ zone }) => ({ zoneId: zone.id, segmentId: zone.segmentId, zone }))[0] ?? null;
}

export function matchObservationToZone(observation, zones) {
  const match = matchZone(observation.location ?? observation.position, zones);
  return match ? { ...match, observationId: observation.id } : null;
}

export const matchObservationToSegmentZone = matchObservationToZone;
