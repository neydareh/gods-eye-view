import { createRouteLayer } from './routes.js';

export function createPipelineWatchWorldMap({ pipelines = [], segments = [], authorized = true, registerLayer, unregisterLayer } = {}) {
  if (typeof registerLayer !== 'function') throw new TypeError('registerLayer is required');
  const routeLayer = createRouteLayer({ pipelines, segments, authorized });
  registerLayer(routeLayer.id, routeLayer);
  const destroy = () => { routeLayer.destroy(); if (typeof unregisterLayer === 'function') unregisterLayer(routeLayer.id); };
  return Object.freeze({ routeLayer, refresh: routeLayer.refresh, setEnabled: routeLayer.setEnabled, destroy });
}
