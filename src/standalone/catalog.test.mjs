import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStandaloneCatalog } from './catalog.js';
import { createSurfaceServices } from '../app/surfaceServices.js';

function surface(signal) {
  return createSurfaceServices({ terrainSource: { getHeights: async () => [] }, signal, eventTarget: null });
}

async function routeCount(authorization) {
  const lifetime = new AbortController();
  const catalog = createStandaloneCatalog({ signal: lifetime.signal, surface: surface(lifetime.signal), authorization });
  const layer = catalog.get('pipeline-watch-routes');
  const dataSources = [];
  const viewer = { dataSources: { add(source) { dataSources.push(source); return Promise.resolve(source); }, remove(source) { const i = dataSources.indexOf(source); if (i >= 0) dataSources.splice(i, 1); return true; } }, scene: { requestRender() {} } };
  layer.init(viewer);
  await layer.enable();
  const count = dataSources[0]?.entities.values.length ?? 0;
  layer.destroy(viewer);
  lifetime.abort();
  return count;
}

test('standalone catalog passes explicit authorization and stays hidden by default', async () => {
  assert.equal(await routeCount(true), 1);
  assert.equal(await routeCount(false), 0);
  assert.equal(await routeCount(), 0);
});
