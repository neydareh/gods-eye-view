import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PANEL_LAYER_IDS, applyPanelLayerAllowlist, isPanelLayer } from './panelLayers.js';

test('the data-layer panel offers the camera and Pipeline Watch feeds only', () => {
  assert.deepEqual([...PANEL_LAYER_IDS], ['cctv', 'pipeline-watch-routes']);
  assert.equal(isPanelLayer({ id: 'cctv' }), true);
  assert.equal(isPanelLayer({ id: 'pipeline-watch-routes' }), true);
  assert.equal(isPanelLayer({ id: 'flights' }), false);
  assert.equal(isPanelLayer({ id: 'satellites' }), false);
  assert.equal(isPanelLayer({}), false);
  assert.equal(isPanelLayer(null), false);
});

test('every other catalog layer is hidden from the panel but stays in the catalog', () => {
  const layers = [
    { id: 'cctv', name: 'Cameras' },
    { id: 'pipeline-watch-routes', name: 'Pipeline Watch Routes' },
    { id: 'flights', name: 'Live Flights' },
    { id: 'satellites', name: 'Satellites' },
  ];
  const returned = applyPanelLayerAllowlist(layers);

  assert.equal(returned, layers, 'the catalog array is handed back unchanged in shape');
  assert.equal(layers.length, 4, 'no layer is removed from the catalog');
  assert.deepEqual(
    layers.filter((layer) => layer.showInTogglePanel !== false).map((layer) => layer.id),
    ['cctv', 'pipeline-watch-routes'],
  );
  for (const id of ['flights', 'satellites']) {
    assert.equal(
      layers.find((layer) => layer.id === id).showInTogglePanel,
      false,
      `${id} has no panel row`,
    );
  }
});

test('a layer that already opted out of the panel keeps its own choice', () => {
  const optedOut = { id: 'cctv', showInTogglePanel: false };
  applyPanelLayerAllowlist([optedOut]);
  assert.equal(
    optedOut.showInTogglePanel,
    false,
    'the allowlist hides without ever revealing a layer that opted out itself',
  );
});

test('junk entries do not stop the allowlist', () => {
  const layers = [null, undefined, 'layer', { id: 'flights' }, { id: 'cctv' }];
  assert.doesNotThrow(() => applyPanelLayerAllowlist(layers));
  assert.equal(layers[2], 'layer', 'a non-object entry is left exactly as it was');
  assert.equal(layers[3].showInTogglePanel, false);
  assert.equal(layers[4].showInTogglePanel, undefined);
});
