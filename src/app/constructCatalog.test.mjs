import { createSurfaceServices } from './surfaceServices.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApplicationCatalog } from './constructCatalog.js';
import { createApplicationData } from './data.js';
import { createStandaloneLayerSources } from '../standalone/layerSources.js';
import { catalogControlServices, createLayerCatalog } from './catalog.js';
import { LayerLifecycle } from '../data/lifecycle.js';
import { createApplicationPipelineRoutes } from './layers/pipelineRoutes.js';

function fixtureSources(ids, calls) {
  const sources = createStandaloneLayerSources();
  sources.military = {
    getSnapshot: async () => {
      throw new Error('Use identity acquisition');
    },
    async getIdentities(_query, { signal }) {
      calls.push(signal);
      return ids;
    },
  };
  return sources;
}

test('catalogs construct distinct layers and classification from their supplied source', async (t) => {
  const a = new AbortController();
  const b = new AbortController();
  t.after(() => {
    a.abort();
    b.abort();
  });
  const callsA = [];
  const callsB = [];
  const first = createApplicationCatalog({
    sources: fixtureSources(['abc123'], callsA),
    signal: a.signal,
    surface: fixtureSurface(a.signal),
  });
  const second = createApplicationCatalog({
    sources: fixtureSources(['def456'], callsB),
    signal: b.signal,
    surface: fixtureSurface(b.signal),
  });
  assert.equal(first.layers.length, 30);
  assert.ok(first.get('pipeline-watch-routes'), 'Pipeline Watch routes are registered');
  assert.ok(first.get('local-adsb'), 'Local ADS-B is registered');
  assert.deepEqual(
    first.metadata.find(({ id }) => id === 'local-adsb'),
    { id: 'local-adsb', disposition: 'local-only' },
    'the hardware-local layer is never serialized into links',
  );
  assert.notEqual(first.weatherClock, second.weatherClock);
  await first.weatherClock.setTarget('2026-09-21T12:00:00.000Z');
  assert.match(
    first.get('wind').getRowControls().info,
    /Forecast · does not follow history/,
  );
  assert.equal(second.get('wind').getRowControls().summary.status, null);
  for (const id of ['weather-radar', 'weather-satellite', 'weather-lightning'])
    assert.equal(
      first.get(id).getDiagnostics().clock.target,
      '2026-09-21T12:00:00.000Z',
    );
  assert.ok(first.get('fire-perimeters'));
  assert.ok(first.get('transit'));
  const order = first.layers.map(({ id }) => id);
  assert.deepEqual(
    order.slice(order.indexOf('traffic'), order.indexOf('directions') + 1),
    ['traffic', 'cctv', 'radio', 'transit', 'bikeshare', 'directions'],
  );
  assert.ok(first.get('bhote-koshi-2026'));
  assert.ok(first.get('bhote-koshi-locator'));
  const lifecycle = new LayerLifecycle({});
  for (const layer of first.layers) lifecycle.register(layer);
  const rows = lifecycle.getAll();
  for (const id of ['bhote-koshi-2026', 'bhote-koshi-locator']) {
    assert.equal(
      rows.find((row) => row.id === id)?.showInTogglePanel,
      false,
      `${id} remains registered for Scenes but is absent from Data Layers`,
    );
    assert.equal(typeof first.get(id).enable, 'function');
    assert.equal(typeof first.get(id).setParams, 'function');
  }
  assert.equal(
    rows.find((row) => row.id === 'flights')?.showInTogglePanel,
    false,
    'a layer outside the panel allowlist stays registered but has no row',
  );
  assert.deepEqual(
    rows.filter((row) => row.showInTogglePanel).map((row) => row.id).sort(),
    ['cctv', 'pipeline-watch-routes'],
    'the data-layer panel offers the camera and Pipeline Watch feeds only',
  );
  assert.ok(
    first.get('flights'),
    'hiding a row must not unregister the layer that share links restore',
  );
  assert.deepEqual(
    first.layers.map(({ id }) => id),
    second.layers.map(({ id }) => id),
  );
  for (const layer of first.layers)
    assert.notEqual(layer, second.get(layer.id));
  assert.equal(
    catalogControlServices(first).satellitesLayer,
    first.get('satellites'),
  );
  assert.equal(callsA.length, 0, 'construction must not acquire');
  await first.militaryRegistry.refreshMilitaryRegistryIfStale();
  await second.militaryRegistry.refreshMilitaryRegistryIfStale();
  assert.equal(first.militaryRegistry.isMilitaryIcao('abc123'), true);
  assert.equal(first.militaryRegistry.isMilitaryIcao('def456'), false);
  assert.equal(second.militaryRegistry.isMilitaryIcao('def456'), true);
  a.abort();
  assert.equal(
    await first.weatherClock.setTarget('2026-09-21T13:00:00.000Z'),
    false,
  );
  assert.equal(callsA[0].aborted, true);
  assert.equal(first.militaryRegistry.isMilitaryIcao('abc123'), false);
  assert.equal(callsB[0].aborted, false);
  assert.equal(second.militaryRegistry.isMilitaryIcao('def456'), true);
});

test('invalid or already cancelled construction fails before classification can acquire', () => {
  const lifetime = new AbortController();
  assert.throws(
    () =>
      createApplicationCatalog({
        sources: {},
        signal: lifetime.signal,
        surface: fixtureSurface(lifetime.signal),
      }),
    /catalog source/,
  );
  lifetime.abort();
  assert.throws(
    () =>
      createApplicationCatalog({
        sources: createStandaloneLayerSources(),
        signal: lifetime.signal,
      }),
    { name: 'AbortError' },
  );
});

test('application data path registers Pipeline Watch routes and hides private geometry without authorization', async (t) => {
  const previousDocument = globalThis.document;
  globalThis.document = {
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
  };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  async function startRouteCatalog(pipelineRoutesAuthorized) {
    const lifetime = new AbortController();
    t.after(() => lifetime.abort());
    const catalogOptions = {
      sources: createStandaloneLayerSources(),
      signal: lifetime.signal,
      surface: fixtureSurface(lifetime.signal),
    };
    if (pipelineRoutesAuthorized !== undefined)
      catalogOptions.pipelineRoutesAuthorized = pipelineRoutesAuthorized;
    const fullCatalog = createApplicationCatalog(catalogOptions);
    const catalog = createLayerCatalog(
      [fullCatalog.get('pipeline-watch-routes')],
      [{ id: 'pipeline-watch-routes', disposition: 'enabled-only' }],
    );
    const dataSources = {
      values: [],
      add(source) { this.values.push(source); return Promise.resolve(source); },
      remove(source) { const index = this.values.indexOf(source); if (index >= 0) this.values.splice(index, 1); return true; },
    };
    const releases = [];
    const { dataManager } = createApplicationData({
      scene: { viewer: { dataSources } },
      controls: { styleManager: { attachDataManager() {} } },
      catalog,
      defer: (release) => releases.push(release),
    });
    assert.ok(dataManager.layers.has('pipeline-watch-routes'));
    await dataManager.setEnabled('pipeline-watch-routes', true);
    const entityCount = dataSources.values[0]?.entities.values.length ?? 0;
    for (const release of releases.reverse()) await release();
    return entityCount;
  }

  assert.equal(await startRouteCatalog(true), 1, 'authorized route renders through the application data path');
  assert.equal(await startRouteCatalog(false), 0, 'private route is absent without authorization');
  assert.equal(await startRouteCatalog(), 0, 'unconfigured catalog is fail-closed');
});

test('application data path registers the active route representation and hides private routes', async (t) => {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: () => null };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const entries = [];
  const overlayHost = {
    setEntries(_id, next) { entries.push(next); },
    setVisible() {},
    clearSource() {},
  };
  const lifetime = new AbortController();
  t.after(() => lifetime.abort());
  const catalog = createApplicationCatalog({
    sources: createStandaloneLayerSources(),
    signal: lifetime.signal,
    surface: fixtureSurface(lifetime.signal),
    pipelineRoutesAuthorized: true,
    pipelineRoutesOverlayHost: overlayHost,
  });
  const layerCatalog = createLayerCatalog([catalog.get('pipeline-watch-routes')], [{ id: 'pipeline-watch-routes', disposition: 'enabled-only' }]);
  const releases = [];
  const { dataManager } = createApplicationData({
    scene: { viewer: { dataSources: { add(source) { return Promise.resolve(source); }, remove() { return true; } } } },
    controls: { styleManager: { attachDataManager() {} } },
    catalog: layerCatalog,
    defer: (release) => releases.push(release),
  });
  await dataManager.setEnabled('pipeline-watch-routes', true);
  assert.ok(entries.flat().some((entry) => entry.id === 'pipe-practice-001'));
  for (const release of releases.reverse()) await release();
  const denied = createApplicationCatalog({ sources: createStandaloneLayerSources(), signal: lifetime.signal, surface: fixtureSurface(lifetime.signal), pipelineRoutesAuthorized: false, pipelineRoutesOverlayHost: overlayHost });
  const deniedLayer = denied.get('pipeline-watch-routes');
  const viewer = { dataSources: { add(source) { return Promise.resolve(source); }, remove() { return true; } }, scene: { requestRender() {} } };
  deniedLayer.init(viewer);
  await deniedLayer.enable(viewer);
  assert.equal(entries.at(-1).some((entry) => entry.id === 'pipe-practice-001'), false);
  deniedLayer.destroy(viewer);
});

test('application path applies owner context to owned pipeline visibility', async (t) => {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: () => null };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const sources = createStandaloneLayerSources();
  sources.pipelineRoutes = {
    label: 'Owned pipeline fixture',
    getSnapshot: async () => ({
      pipelines: [{ id: 'owned-pipeline', name: 'Owned route', operator: 'Fixture', product: 'oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'private', owner: 'owner-alpha', source: { id: 'owned-fixture' }, updatedAt: '2026-11-23T18:00:00Z' }],
      segments: [{ id: 'owned-segment', pipelineId: 'owned-pipeline', name: 'Owned segment', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active', visibility: 'private' }],
    }),
  };
  async function visibleEntries(ownerId) {
    const lifetime = new AbortController();
    t.after(() => lifetime.abort());
    const entries = [];
    const catalog = createApplicationCatalog({
      sources,
      signal: lifetime.signal,
      surface: fixtureSurface(lifetime.signal),
      pipelineRoutesAuthorized: true,
      pipelineRoutesOwnerId: ownerId,
      pipelineRoutesOverlayHost: { setEntries(_id, next) { entries.push(next); }, setVisible() {}, clearSource() {} },
    });
    const layerCatalog = createLayerCatalog([catalog.get('pipeline-watch-routes')], [{ id: 'pipeline-watch-routes', disposition: 'enabled-only' }]);
    const releases = [];
    const { dataManager } = createApplicationData({
      scene: { viewer: { dataSources: { add(source) { return Promise.resolve(source); }, remove() { return true; } } } },
      controls: { styleManager: { attachDataManager() {} } },
      catalog: layerCatalog,
      defer: (release) => releases.push(release),
    });
    await dataManager.setEnabled('pipeline-watch-routes', true);
    const ids = entries.flat().filter((entry) => entry.id === 'owned-pipeline').map((entry) => entry.id);
    for (const release of releases.reverse()) await release();
    return ids;
  }
  assert.deepEqual(await visibleEntries('owner-beta'), [], 'owner mismatch hides the owned pipeline');
  assert.deepEqual(await visibleEntries('owner-alpha'), ['owned-pipeline'], 'owner match shows the owned pipeline');
});

test('application route layer fails closed when caller context is absent', async (t) => {
  const entries = [];
  const layer = createApplicationPipelineRoutes({
    source: {
      label: 'No-context fixture',
      getSnapshot: async () => ({
        pipelines: [{ id: 'private-no-context', name: 'Private route', operator: 'Fixture', product: 'oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'private', source: { id: 'fixture' }, updatedAt: '2026-11-23T18:00:00Z' }],
        segments: [{ id: 'private-no-context-segment', pipelineId: 'private-no-context', name: 'Private segment', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active', visibility: 'private' }],
      }),
    },
    overlayHost: { setEntries(_id, next) { entries.push(next); }, setVisible() {}, clearSource() {} },
  });
  const viewer = { dataSources: { add(source) { return Promise.resolve(source); }, remove() { return true; } }, scene: { requestRender() {} } };
  layer.init(viewer);
  await layer.enable(viewer);
  assert.deepEqual(entries.at(-1), [], 'no caller context publishes no protected marker, route, or segment');
  layer.destroy(viewer);
});

test('application data path selects a route and exposes metadata through the overlay interaction', async (t) => {
  const previousDocument = globalThis.document;
  globalThis.document = { getElementById: () => null };
  t.after(() => {
    if (previousDocument === undefined) delete globalThis.document;
    else globalThis.document = previousDocument;
  });
  const entries = [];
  const overlayHost = { setEntries(_id, next) { entries.push(next); }, setVisible() {}, clearSource() {} };
  const details = [];
  const lifetime = new AbortController();
  t.after(() => lifetime.abort());
  const catalog = createApplicationCatalog({
    sources: createStandaloneLayerSources(), signal: lifetime.signal, surface: fixtureSurface(lifetime.signal),
    pipelineRoutesAuthorized: true, pipelineRoutesOverlayHost: overlayHost,
    pipelineRoutesDetails: { select(pipeline) { details.push({ id: pipeline.id, operator: pipeline.operator, product: pipeline.product, region: pipeline.regions[0], source: pipeline.source.id, freshness: pipeline.updatedAt, confidence: pipeline.confidence ?? null, visibility: pipeline.visibilityPolicy }); }, getSelected() { return details.at(-1) ?? null; } },
  });
  const layerCatalog = createLayerCatalog([catalog.get('pipeline-watch-routes')], [{ id: 'pipeline-watch-routes', disposition: 'enabled-only' }]);
  const releases = [];
  const { dataManager } = createApplicationData({ scene: { viewer: { dataSources: { add(source) { return Promise.resolve(source); }, remove() { return true; } } } }, controls: { styleManager: { attachDataManager() {} } }, catalog: layerCatalog, defer: (release) => releases.push(release) });
  await dataManager.setEnabled('pipeline-watch-routes', true);
  const routeEntry = entries.flat().find((entry) => entry.id === 'pipe-practice-001');
  routeEntry.activate();
  assert.deepEqual(details[0], { id: 'pipe-practice-001', operator: 'Pipeline Watch Fixtures', product: 'crude_oil', region: 'texas', source: 'practice-route', freshness: '2026-11-23T18:00:00.000Z', confidence: null, visibility: 'private' });
  for (const release of releases.reverse()) await release();
});

function fixtureSurface(signal) {
  return createSurfaceServices({
    terrainSource: { getHeights: async () => [] },
    signal,
    eventTarget: null,
  });
}
