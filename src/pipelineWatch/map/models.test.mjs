import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPipelineModel, createSegmentModel, isPipelineVisible, loadPipelineModels } from './models.js';
import { createPipeline, createSegment } from '../contracts/pipeline.js';

const fixture = { id: 'pipe-model-001', name: 'Model Route', operator: 'Fixture', product: 'crude_oil', countries: ['US'], regions: ['texas'], route: { type: 'LineString', coordinates: [[-96.7, 30.45], [-96.6, 30.55]] }, timezone: 'UTC', status: 'active', riskLevel: 'medium', visibilityPolicy: 'public', source: { kind: 'fixture', id: 'model-source' }, updatedAt: '2026-11-23T18:00:00.000Z' };
const segment = { id: 'seg-model-001-a', pipelineId: fixture.id, name: 'Model Segment', geometry: fixture.route, segmentType: 'remote_right_of_way', riskLevel: 'medium', status: 'active' };

test('loads route and segment metadata with current freshness', () => {
  const options = { now: '2026-11-23T18:30:00.000Z', maxAgeMs: 3_600_000 };
  const pipelineRecord = createPipeline(fixture); const segmentRecord = createSegment(segment, pipelineRecord);
  const pipeline = createPipelineModel(pipelineRecord, options);
  const model = createSegmentModel(segmentRecord, pipelineRecord, options);
  assert.equal(pipeline.id, fixture.id); assert.deepEqual(pipeline.route, fixture.route); assert.equal(pipeline.visibilityPolicy, 'public'); assert.deepEqual(pipeline.source, fixture.source); assert.equal(pipeline.freshness.status, 'current');
  assert.equal(model.id, segment.id); assert.equal(model.pipelineId, fixture.id); assert.deepEqual(model.geometry, segment.geometry); assert.equal(model.visibilityPolicy, 'public'); assert.deepEqual(model.source, fixture.source); assert.equal(model.freshness.status, 'current');
  const repeatPipeline = createPipelineModel(createPipeline(fixture), options);
  const repeatModel = createSegmentModel(createSegment(segment, createPipeline(fixture)), createPipeline(fixture), options);
  assert.deepEqual({ pipeline, model }, { pipeline: repeatPipeline, model: repeatModel });
});

test('marks expired sources and omits unauthorized protected routes', () => {
  const expired = createPipelineModel(createPipeline(fixture), { now: '2026-11-25T18:30:00.000Z', maxAgeMs: 3_600_000 });
  assert.equal(expired.freshness.status, 'expired'); assert.ok(expired.freshness.ageMs > 3_600_000);
  const protectedPipeline = createPipeline({ ...fixture, id: 'pipe-private-001', visibilityPolicy: 'private' });
  assert.equal(createPipelineModel(protectedPipeline, { callerContext: { authorization: false }, now: '2026-11-23T18:30:00.000Z' }), null);
  assert.equal(createPipelineModel(protectedPipeline, { authorized: true, now: '2026-11-23T18:30:00.000Z' }), null, 'boolean authorization is not a caller context');
  assert.equal(loadPipelineModels(protectedPipeline, [segment], { callerContext: { authorization: false } }), null);
});

test('resolves protected visibility per caller ownership while keeping public routes visible', () => {
  const owned = createPipeline({ ...fixture, id: 'pipe-owned-001', visibilityPolicy: 'private', owner: 'owner-alpha' });
  const publicPipeline = createPipeline({ ...fixture, id: 'pipe-public-001', visibilityPolicy: 'public' });

  assert.equal(isPipelineVisible(owned, { authorization: true, ownerId: 'owner-alpha' }), true, 'owner match');
  assert.equal(isPipelineVisible(owned, { authorization: true, ownerId: 'owner-beta' }), false, 'owner mismatch');
  assert.equal(isPipelineVisible(publicPipeline), true, 'public route');
  assert.equal(createPipelineModel(owned, { callerContext: { authorization: true, ownerId: 'owner-alpha' } }).owner, 'owner-alpha');
  assert.equal(createPipelineModel(owned, { callerContext: { authorization: true, ownerId: 'owner-beta' } }), null);
  assert.equal(createPipelineModel(owned), null, 'missing context fails closed');
});
