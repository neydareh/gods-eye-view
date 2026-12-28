/**
 * A zone painted over the map.
 *
 * This app hides the Cesium globe and everything it draws on the map is DOM
 * (cards, labels, leader lines); the only 3D content is the Google tiles
 * themselves. A Cesium rectangle or polyline therefore never reaches the
 * screen, which is why the zone is an SVG layer on top of the canvas instead:
 * a faint yellow wash with a dotted edge, re-projected after every rendered
 * frame so it stays on its corners as the camera moves.
 *
 * The geometry maths is pure and tested without a viewer; the class below only
 * needs a scene, a projection function and a container.
 */

import { zoneShapeDescriptor } from './shape.js';

/**
 * "x,y x,y …" for an SVG polygon, or null when any corner cannot be projected
 * (behind the camera, or off the earth). A partly projected shape is not drawn:
 * a clipped guess would point at the wrong place on the ground.
 */
export function shapePointsAttribute(ring, height, project) {
  if (!Array.isArray(ring) || ring.length < 3) return null;
  const points = [];
  for (const point of ring) {
    const projected = project(point[0], point[1], height);
    if (!projected) return null;
    const x = Number(projected.x);
    const y = Number(projected.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    points.push(`${Math.round(x)},${Math.round(y)}`);
  }
  return points.join(' ');
}

/** Style attributes for one painted zone, from the shape descriptor. */
export function shapeSvgAttributes(descriptor) {
  return {
    fill: descriptor.fillColor,
    stroke: descriptor.edgeColor,
    'stroke-width': String(descriptor.outlineWidth),
    // A dashed stroke with round caps reads as dots on the ground.
    'stroke-dasharray': `${Math.round(descriptor.dashLength / 3)} ${Math.round(descriptor.dashLength / 2)}`,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
}

export const ZONE_SHAPE_OVERLAY_CLASS = 'zone-shape-overlay';
export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * An SVG element, not an HTML one. `createElement('polygon')` makes an unknown
 * HTML element that carries the right attributes and draws nothing at all.
 */
function createSvgElement(document, tagName) {
  if (typeof document?.createElementNS === 'function')
    return document.createElementNS(SVG_NAMESPACE, tagName);
  return document?.createElement?.(tagName) ?? null;
}

/**
 * The SVG layer itself. `upsert` and `remove` are the only mutators; the paint
 * happens on every rendered frame from the shapes it was last given.
 */
export function createZoneShapeOverlay({ scene, container, documentRef, project } = {}) {
  const document = documentRef ?? container?.ownerDocument ?? globalThis.document;
  if (!container || !document) return null;
  if (typeof document.createElement !== 'function' && typeof document.createElementNS !== 'function')
    return null;
  const svg = createSvgElement(document, 'svg');
  if (!svg) return null;
  svg.setAttribute('class', ZONE_SHAPE_OVERLAY_CLASS);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.position = 'absolute';
  svg.style.inset = '0';
  svg.style.width = '100%';
  svg.style.height = '100%';
  svg.style.pointerEvents = 'none';
  svg.style.zIndex = '1';
  container.appendChild(svg);

  /** id -> { ring, enabled, element } */
  const shapes = new Map();

  const projectPoint = (longitude, latitude, height) => {
    if (typeof project === 'function') return project(longitude, latitude, height);
    return null;
  };

  const paint = () => {
    for (const shape of shapes.values()) {
      const descriptor = zoneShapeDescriptor(shape.ring, { enabled: shape.enabled });
      const points = descriptor
        ? shapePointsAttribute(descriptor.outline, shape.height, projectPoint)
        : null;
      if (!points) {
        shape.element.setAttribute('visibility', 'hidden');
        continue;
      }
      shape.element.setAttribute('visibility', 'visible');
      shape.element.setAttribute('points', points);
    }
  };

  // Cesium's Event hands back its own remove function; keep whichever the
  // scene gave us so the frame listener never outlives the layer.
  const removeListener =
    (typeof scene?.postRender?.addEventListener === 'function'
      ? scene.postRender.addEventListener(paint)
      : null) ?? null;

  return {
    element: svg,
    /** Add or update one zone. `height` is the surface height it sits on. */
    upsert(id, ring, { height = 0, enabled = true } = {}) {
      const existing = shapes.get(id);
      if (existing) {
        const next = zoneShapeDescriptor(ring, { enabled });
        if (!next) {
          this.remove(id);
          return null;
        }
        existing.ring = ring;
        existing.height = height;
        existing.enabled = enabled;
        // A zone that gets disabled keeps its place and turns grey, so the
        // style is re-applied rather than only the points.
        for (const [name, value] of Object.entries(shapeSvgAttributes(next)))
          existing.element.setAttribute(name, value);
        paint();
        return existing.element;
      }
      const descriptor = zoneShapeDescriptor(ring, { enabled });
      if (!descriptor) return null;
      const element = createSvgElement(document, 'polygon');
      if (!element) return null;
      for (const [name, value] of Object.entries(shapeSvgAttributes(descriptor)))
        element.setAttribute(name, value);
      element.setAttribute('visibility', 'hidden');
      svg.appendChild(element);
      shapes.set(id, { ring, height, enabled, element });
      paint();
      return element;
    },
    remove(id) {
      const shape = shapes.get(id);
      if (!shape) return false;
      shapes.delete(id);
      try {
        shape.element.remove?.();
      } catch {
        // A detached overlay has nothing left to clean up.
      }
      return true;
    },
    clear() {
      for (const id of [...shapes.keys()]) this.remove(id);
    },
    ids() {
      return [...shapes.keys()];
    },
    repaint: paint,
    destroy() {
      if (typeof removeListener === 'function') removeListener();
      else scene?.postRender?.removeEventListener?.(paint);
      for (const id of [...shapes.keys()]) this.remove(id);
      try {
        svg.remove?.();
      } catch {
        // Already gone with its container.
      }
    },
  };
}
