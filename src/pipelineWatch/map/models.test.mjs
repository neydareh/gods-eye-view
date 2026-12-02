import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPipelineModel, createSegmentModel, loadPipelineModels } from './models.js';
import { createPipeline, createSegment } from '../contracts/pipeline.js';

const fixture = { id: 'pipe-model-001', name: 'Model Route', operator: 'Fixture', product: 'crude_oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96.7, 30.45], [-96.6, 30.55]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { kind: 'fixture', id: 'model-source' }, updatedAt: '2026-11-23T18:00:00.000Z' };
const segment = { id: 'seg-model-001-a', pipelineId: fixture.id, name: 'Model Segment', geometry: fixture.route, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active' };

test('loads route and segment metadata with current freshness', () => {
  const pipeline = createPipelineModel(createPipeline(fixture), { now: '2026-11-23T18:30:00.000Z', maxAgeMs: 3_600_000 });
  const model = createSegmentModel(createSegment(segment, createPipeline(fixture)), createPipeline(fixture), { now: '2026-11-23T18:30:00.000Z', maxAgeMs: 3_600_000 });
  assert.equal(pipeline.id, fixture.id); assert.equal(pipeline.visibilityPolicy, 'public'); assert.deepEqual(pipeline.source, fixture.source); assert.equal(pipeline.freshness.status, 'current');
  assert.equal(model.id, segment.id); assert.equal(model.pipelineId, fixture.id); assert.equal(model.freshness.status, 'current');
});

test('marks expired sources and omits unauthorized protected routes', () => {
  const expired = createPipelineModel(createPipeline(fixture), { now: '2026-11-25T18:30:00.000Z', maxAgeMs: 3_600_000 });
  assert.equal(expired.freshness.status, 'expired'); assert.ok(expired.freshness.ageMs > 3_600_000);
  const protectedPipeline = createPipeline({ ...fixture, id: 'pipe-private-001', visibilityPolicy: 'private' });
  assert.equal(createPipelineModel(protectedPipeline, { authorized: false, now: '2026-11-23T18:30:00.000Z' }), null);
  assert.equal(loadPipelineModels(protectedPipeline, [segment], { authorized: false }), null);
});
