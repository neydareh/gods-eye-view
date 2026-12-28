import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZONE_SHAPE_OVERLAY_CLASS,
  createZoneShapeOverlay,
  shapePointsAttribute,
  shapeSvgAttributes,
} from './mapShapeOverlay.js';
import { zoneShapeDescriptor } from './shape.js';

const ring = [
  [-96.705, 30.445],
  [-96.695, 30.445],
  [-96.695, 30.455],
  [-96.705, 30.455],
  [-96.705, 30.445],
];

function fakeDocument() {
  const element = (tagName) => ({
    tagName: tagName.toUpperCase(),
    attributes: {},
    children: [],
    style: {},
    removed: false,
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    remove() {
      this.removed = true;
    },
  });
  return {
    createElement: element,
    createElementNS(namespace, tagName) {
      const created = element(tagName);
      created.namespaceURI = namespace;
      return created;
    },
  };
}

function fakeScene() {
  const listeners = new Set();
  return {
    postRender: {
      addEventListener(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      removeEventListener(listener) {
        listeners.delete(listener);
      },
    },
    render() {
      for (const listener of listeners) listener();
    },
    listenerCount: () => listeners.size,
  };
}

const projector = (longitude, latitude) => ({
  x: (longitude + 97) * 1000,
  y: (31 - latitude) * 1000,
});

test('a zone projects to a closed dotted polygon over the map', () => {
  const points = shapePointsAttribute(ring, 90, projector);
  const pairs = points.split(' ');
  assert.equal(pairs.length, 5, 'every corner is placed');
  assert.equal(pairs[0], pairs[4], 'the polygon closes back on itself');
  assert.equal(pairs[0], '295,555');

  const descdriptor = zoneShapeDescriptor(ring);
  const attributes = shapeSvgAttributes(descdriptor);
  assert.equal(attributes.fill, 'rgba(255, 214, 10, 0.14)');
  assert.equal(attributes.stroke, 'rgba(255, 214, 10, 0.95)');
  assert.match(attributes['stroke-dasharray'], /^\d+ \d+$/);
});

test('a corner that cannot be projected hides the shape instead of guessing', () => {
  const behindCamera = (longitude, latitude) =>
    latitude > 30.45 ? null : projector(longitude, latitude);
  assert.equal(shapePointsAttribute(ring, 90, behindCamera), null);
  assert.equal(shapePointsAttribute([[-96.7, 30.45]], 90, projector), null);
  assert.equal(shapePointsAttribute(ring, 90, () => ({ x: Number.NaN, y: 0 })), null);
});

test('the overlay paints on every rendered frame and hides what it cannot place', () => {
  const document = fakeDocument();
  const container = { children: [], appendChild(child) { this.children.push(child); return child; }, ownerDocument: document };
  const scene = fakeScene();
  let projectable = true;
  const overlay = createZoneShapeOverlay({
    scene,
    container,
    project: (longitude, latitude) =>
      projectable ? projector(longitude, latitude) : null,
  });

  const svg = container.children[0];
  assert.equal(svg.tagName, 'SVG');
  assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg', 'an HTML <svg> draws nothing');
  assert.equal(svg.attributes.class, ZONE_SHAPE_OVERLAY_CLASS);
  assert.equal(svg.style.pointerEvents, 'none', 'the layer never takes a map click');
  assert.equal(scene.listenerCount(), 1, 'one frame listener, not one per shape');

  overlay.upsert('zone-a', ring, { height: 90 });
  const polygon = svg.children[0];
  assert.equal(polygon.tagName, 'POLYGON');
  assert.equal(polygon.namespaceURI, 'http://www.w3.org/2000/svg', 'the polygon has to live in the SVG namespace');
  assert.equal(polygon.attributes.visibility, 'visible');
  assert.equal(polygon.attributes.points.split(' ').length, 5);

  projectable = false;
  scene.render();
  assert.equal(polygon.attributes.visibility, 'hidden', 'a shape that leaves the view stops being painted where it was');

  projectable = true;
  scene.render();
  assert.equal(polygon.attributes.visibility, 'visible', 'and comes back when the camera returns');

  overlay.upsert('zone-a', ring, { height: 90, enabled: false });
  assert.equal(polygon.attributes.fill, 'rgba(154, 160, 166, 0.12)', 'a disabled zone goes grey in place');

  assert.deepEqual(overlay.ids(), ['zone-a']);
  overlay.remove('zone-a');
  assert.equal(polygon.removed, true);
  assert.deepEqual(overlay.ids(), []);

  overlay.destroy();
  assert.equal(scene.listenerCount(), 0, 'the frame listener is removed with the layer');
  assert.equal(svg.removed, true);
});
