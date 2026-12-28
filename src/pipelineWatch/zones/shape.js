/**
 * How a zone looks once it is on the map.
 *
 * A rectangle cannot draw a dashed edge on the ground in Cesium, so a zone is
 * two graphics: a draped fill with a faint yellow wash, and its own draped
 * polyline traced round the same corners with dashes.
 *
 * This module only decides colours, widths and the outline ring. The layer that
 * owns the viewer turns a descriptor into entities, and the tests can check the
 * look without a 3D scene.
 */

/** Faint yellow wash inside the zone. */
export const ZONE_SHAPE_FILL = 'rgba(255, 214, 10, 0.14)';
/** Dotted edge, same yellow, almost opaque so it reads over imagery. */
export const ZONE_SHAPE_EDGE = 'rgba(255, 214, 10, 0.95)';
/** A disabled zone stays visible but stops claiming attention. */
export const ZONE_SHAPE_DISABLED_FILL = 'rgba(154, 160, 166, 0.12)';
export const ZONE_SHAPE_DISABLED_EDGE = 'rgba(154, 160, 166, 0.85)';
/** Dash length in pixels: short enough to read as dots at street zoom. */
export const ZONE_SHAPE_DASH_LENGTH = 12;
export const ZONE_SHAPE_OUTLINE_WIDTH = 2;

const isFiniteNumber = (value) => Number.isFinite(Number(value));

/** Closed outline ring (lon/lat pairs) for a zone's stored geometry. */
export function zoneOutlineRing(geometryOrRing) {
  const ring = Array.isArray(geometryOrRing)
    ? geometryOrRing
    : geometryOrRing?.coordinates?.[0] ?? [];
  const points = ring
    .filter((point) => Array.isArray(point) && isFiniteNumber(point[0]) && isFiniteNumber(point[1]))
    .map((point) => [Number(point[0]), Number(point[1])]);
  if (points.length < 3) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const closed = first[0] === last[0] && first[1] === last[1] ? points : [...points, first];
  return closed;
}

/** West/south/east/north box that encloses the ring, or null when it cannot. */
export function boundsOfRing(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return null;
  const longitudes = ring.map((point) => point[0]);
  const latitudes = ring.map((point) => point[1]);
  return {
    west: Math.min(...longitudes),
    south: Math.min(...latitudes),
    east: Math.max(...longitudes),
    north: Math.max(...latitudes),
  };
}

/**
 * Everything the layer needs to paint one zone: the fill colour, the dash
 * length, and the ring the dotted outline follows.
 */
export function zoneShapeDescriptor(geometryOrRing, { enabled = true } = {}) {
  const outline = zoneOutlineRing(geometryOrRing);
  if (!outline) return null;
  const bounds = boundsOfRing(outline);
  if (!bounds) return null;
  return {
    fillColor: enabled ? ZONE_SHAPE_FILL : ZONE_SHAPE_DISABLED_FILL,
    edgeColor: enabled ? ZONE_SHAPE_EDGE : ZONE_SHAPE_DISABLED_EDGE,
    dashLength: ZONE_SHAPE_DASH_LENGTH,
    outlineWidth: ZONE_SHAPE_OUTLINE_WIDTH,
    bounds,
    outline,
  };
}
