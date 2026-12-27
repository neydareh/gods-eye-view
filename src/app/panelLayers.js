/**
 * The data-layer panel offers exactly these feeds.
 *
 * Every other layer stays registered in the catalog, so share links, stored
 * state, restoration and QA registration keep working. What changes is the
 * operator's list: a control an operator cannot use is noise, and the panel
 * used to offer twenty-seven different feeds.
 *
 * A layer is hidden through its own documented `showInTogglePanel` contract
 * rather than a filter inside the panel, so the layer manager, the panel and
 * the voice layer-name lookup all agree on one list.
 */
export const PANEL_LAYER_IDS = Object.freeze(['cctv', 'pipeline-watch-routes']);

const PANEL_LAYER_ID_SET = new Set(PANEL_LAYER_IDS);

/** True when the panel should offer this layer. */
export function isPanelLayer(layer = {}) {
  return PANEL_LAYER_ID_SET.has(layer?.id);
}

/**
 * Turn off panel visibility for every catalog layer outside the allowlist.
 *
 * Layers that already opted out of the panel keep their own choice: this only
 * ever hides, never reveals.
 * @param {ReadonlyArray<{id?: string, showInTogglePanel?: boolean}>} layers
 */
export function applyPanelLayerAllowlist(layers) {
  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') continue;
    if (isPanelLayer(layer)) continue;
    if (layer.showInTogglePanel === false) continue;
    layer.showInTogglePanel = false;
  }
  return layers;
}
