/**
 * Drawing a zone on the map instead of typing four bounds.
 *
 * Two clicks describe a rectangle: the first corner, then the opposite one.
 * Everything here is pure geography, so the awkward parts — a click that
 * missed the globe, a rectangle too small to mean anything, a second click
 * after the session ended — are decided and tested without a viewer.
 *
 * The renderer and the map handler live with the layer that owns the viewer;
 * this module never touches one.
 */

/** Stable pointer-ownership name for the draw tool. */
export const ZONE_DRAW_OWNER = 'zone-draw';

/**
 * A rectangle narrower than this covers nothing worth naming — roughly two
 * metres. Strictly a click in the same spot must not quietly create a zone, so
 * the session refuses and says why instead of accepting a zero-area ring; the
 * minimum also has to stay small enough to draw a valve pad while zoomed in to
 * street level, where the whole viewport spans a few dozen metres.
 */
export const ZONE_DRAW_MIN_SPAN_DEGREES = 0.00002;

export const ZONE_DRAW_STATUS = Object.freeze({
  IDLE: 'idle',
  ARMED: 'armed',
  DRAWING: 'drawing',
});

const isPoint = (point) =>
  Array.isArray(point) &&
  point.length >= 2 &&
  Number.isFinite(Number(point[0])) &&
  Number.isFinite(Number(point[1]));

const clampLongitude = (value) => Math.max(-180, Math.min(180, value));
const clampLatitude = (value) => Math.max(-90, Math.min(90, value));

/** Normalise two corners into a west/south/east/north box, order-independent. */
export function boundsFromCorners(first, second) {
  const [lonA, latA] = first;
  const [lonB, latB] = second;
  return Object.freeze({
    west: clampLongitude(Math.min(lonA, lonB)),
    south: clampLatitude(Math.min(latA, latB)),
    east: clampLongitude(Math.max(lonA, lonB)),
    north: clampLatitude(Math.max(latA, latB)),
  });
}

/** Width and height of a bounds box, in degrees. */
export function spanDegrees(bounds) {
  return {
    longitude: bounds.east - bounds.west,
    latitude: bounds.north - bounds.south,
  };
}

/** Closed GeoJSON ring for a bounds box, the same shape the typed form builds. */
export function polygonFromBounds(bounds) {
  return Object.freeze({
    type: 'Polygon',
    coordinates: Object.freeze([Object.freeze([
      [bounds.west, bounds.south],
      [bounds.east, bounds.south],
      [bounds.east, bounds.north],
      [bounds.west, bounds.north],
      [bounds.west, bounds.south],
    ])]),
  });
}

/** A name for a freshly drawn zone that does not collide with existing ones. */
export function zoneNameForExisting(names = []) {
  const taken = new Set(names.filter((name) => typeof name === 'string'));
  let index = 1;
  while (taken.has(`Zone ${index}`)) index += 1;
  return `Zone ${index}`;
}

function formatCoordinate(value) {
  return Number(value).toFixed(5);
}

/** One line describing a bounds box, for the details panel and the dock. */
export function describeBounds(bounds) {
  if (!bounds) return 'No rectangle yet.';
  return `${formatCoordinate(bounds.west)}, ${formatCoordinate(bounds.south)} to ${formatCoordinate(bounds.east)}, ${formatCoordinate(bounds.north)}`;
}

/** Hint text for the draw row, from the session's current state. */
export function describeZoneDraw(snapshot) {
  if (!snapshot || snapshot.status === ZONE_DRAW_STATUS.IDLE)
    return 'Click two opposite corners on the map.';
  if (snapshot.status === ZONE_DRAW_STATUS.ARMED)
    return 'Armed: click the first corner on the map.';
  return snapshot.bounds
    ? `First corner set. Click the opposite corner. Now: ${describeBounds(snapshot.bounds)}.`
    : 'First corner set. Click the opposite corner to finish.';
}

/**
 * One draw session: arm it, follow the cursor, take two clicks.
 *
 * `click` never silently accepts nothing. It answers with `accepted: false`
 * and a reason for a miss off the globe, a zero-size rectangle, or a click
 * after the session already finished, and it stays in the state it was in so
 * the operator can simply click again.
 */
export function createZoneDrawSession({ minimumSpan = ZONE_DRAW_MIN_SPAN_DEGREES } = {}) {
  let status = ZONE_DRAW_STATUS.IDLE;
  let first = null;
  let cursor = null;

  const snapshot = () => ({
    status,
    first: first ? Object.freeze([...first]) : null,
    cursor: cursor ? Object.freeze([...cursor]) : null,
    bounds:
      status === ZONE_DRAW_STATUS.DRAWING && first && cursor
        ? boundsFromCorners(first, cursor)
        : null,
  });

  const arm = () => {
    status = ZONE_DRAW_STATUS.ARMED;
    first = null;
    cursor = null;
    return snapshot();
  };

  const move = (point) => {
    if (status === ZONE_DRAW_STATUS.IDLE || !isPoint(point)) return snapshot();
    cursor = [Number(point[0]), Number(point[1])];
    return snapshot();
  };

  const click = (point) => {
    if (!isPoint(point))
      return {
        status,
        accepted: false,
        reason: 'That click did not land on the globe, so no corner was taken.',
      };
    if (status === ZONE_DRAW_STATUS.IDLE)
      return {
        status,
        accepted: false,
        reason: 'The draw tool is not armed. Start it, then click two corners.',
      };
    if (status === ZONE_DRAW_STATUS.ARMED) {
      first = [Number(point[0]), Number(point[1])];
      cursor = [...first];
      status = ZONE_DRAW_STATUS.DRAWING;
      return {
        status,
        accepted: true,
        step: 'first-corner',
        corner: Object.freeze([...first]),
      };
    }
    const corner = [Number(point[0]), Number(point[1])];
    const bounds = boundsFromCorners(first, corner);
    const span = spanDegrees(bounds);
    if (span.longitude < minimumSpan || span.latitude < minimumSpan) {
      return {
        status,
        accepted: false,
        step: 'rectangle',
        reason: `Those corners are closer than ${minimumSpan}° (about 2 m) apart, so the zone would cover nothing. Click a further corner.`,
        bounds,
      };
    }
    const geometry = polygonFromBounds(bounds);
    const result = {
      status: ZONE_DRAW_STATUS.IDLE,
      accepted: true,
      step: 'rectangle',
      corner: Object.freeze(corner),
      first: Object.freeze([...first]),
      bounds,
      geometry,
    };
    status = ZONE_DRAW_STATUS.IDLE;
    first = null;
    cursor = null;
    return result;
  };

  const cancel = () => {
    status = ZONE_DRAW_STATUS.IDLE;
    first = null;
    cursor = null;
    return snapshot();
  };

  return Object.freeze({ arm, move, click, cancel, snapshot });
}
