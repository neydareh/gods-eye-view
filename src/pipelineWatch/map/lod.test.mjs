import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PIPELINE_LOD_LEVELS,
  PIPELINE_LOD_THRESHOLDS,
  pipelineLodForHeight,
  resolvePipelineLod,
} from './lod.js';
import { createApplicationPipelineRoutes } from '../../app/layers/pipelineRoutes.js';

const { routeEnter, routeExit, localEnter, localExit } = PIPELINE_LOD_THRESHOLDS;

test('selects world markers, route lines, then local segments by camera height', () => {
  assert.equal(pipelineLodForHeight(routeExit), PIPELINE_LOD_LEVELS.WORLD);
  assert.equal(pipelineLodForHeight(routeEnter - 1), PIPELINE_LOD_LEVELS.ROUTE);
  assert.equal(pipelineLodForHeight(localEnter), PIPELINE_LOD_LEVELS.LOCAL);
});

test('transitions down and back up through both boundaries', () => {
  let level = PIPELINE_LOD_LEVELS.WORLD;
  level = resolvePipelineLod(routeEnter - 1, level);
  assert.equal(level, PIPELINE_LOD_LEVELS.ROUTE);
  level = resolvePipelineLod(localEnter, level);
  assert.equal(level, PIPELINE_LOD_LEVELS.LOCAL);
  level = resolvePipelineLod(localExit + 1, level);
  assert.equal(level, PIPELINE_LOD_LEVELS.ROUTE);
  level = resolvePipelineLod(routeExit, level);
  assert.equal(level, PIPELINE_LOD_LEVELS.WORLD);
});

test('hysteresis holds a level through repeated near-threshold updates', () => {
  let level = PIPELINE_LOD_LEVELS.WORLD;
  for (const height of [routeEnter + 1, routeEnter - 1, routeEnter + 1, routeEnter - 1])
    level = resolvePipelineLod(height, level);
  assert.equal(level, PIPELINE_LOD_LEVELS.ROUTE);
  for (const height of [localExit - 1, localExit + 1, localExit - 1, localExit + 1])
    level = resolvePipelineLod(height, level);
  assert.equal(level, PIPELINE_LOD_LEVELS.ROUTE);
});

test('selection identity is representable across marker, route and segment transitions', () => {
  const selected = { id: 'seg-1', pipelineId: 'pipe-1' };
  assert.equal(selected.pipelineId, 'pipe-1');
  assert.equal(`pipeline-marker-${selected.pipelineId}`, 'pipeline-marker-pipe-1');
  assert.equal(`pipeline-route-${selected.pipelineId}`, 'pipeline-route-pipe-1');
  assert.equal(selected.id, 'seg-1');
});

test('real application route layer publishes only the active representation', async () => {
  const calls = [];
  const entities = new Map();
  const viewer = {
    camera: { positionCartographic: { height: 800_000 } },
    dataSources: { add(source) { return source; }, remove() {} },
    scene: { requestRender() {} },
  };
  const source = { label: 'LOD fixture', getSnapshot: async () => ({
    pipelines: [{ id: 'pipe-1', name: 'Route', operator: 'Fixture', product: 'oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { id: 'fixture' }, updatedAt: '2026-11-23T18:00:00Z' }],
    segments: [{ id: 'seg-1', pipelineId: 'pipe-1', name: 'Segment', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95, 31]] }, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active' }],
  }) };
  let publishedEntries = [];
  const overlayHost = {
    setEntries(_source, entries) { publishedEntries = entries; calls.push(entries.map((entry) => entry.id)); },
    setVisible() {}, clearSource() {}, setRouteDetails() {},
  };
  const layer = createApplicationPipelineRoutes({ source, overlayHost });
  layer.init(viewer);
  await layer.enable(viewer);
  assert.deepEqual(calls.at(-1), ['pipeline-marker-pipe-1']);
  viewer.camera.positionCartographic.height = 200_000;
  await layer.update(viewer);
  assert.deepEqual(calls.at(-1), ['pipe-1']);
  viewer.camera.positionCartographic.height = 40_000;
  await layer.update(viewer);
  assert.deepEqual(calls.at(-1), ['seg-1']);
  publishedEntries[0].activate();
  viewer.camera.positionCartographic.height = 200_000;
  await layer.update(viewer);
  assert.deepEqual(calls.at(-1), ['pipe-1']);
  assert.equal(publishedEntries[0].selected, true, 'selected segment remains selected as its route line');
  viewer.camera.positionCartographic.height = 800_000;
  await layer.update(viewer);
  assert.deepEqual(calls.at(-1), ['pipeline-marker-pipe-1']);
  assert.equal(publishedEntries[0].selected, true, 'selected segment remains selected as its pipeline marker');
  layer.destroy(viewer);
});
