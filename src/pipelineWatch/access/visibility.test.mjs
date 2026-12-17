import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterVisiblePipelineData } from './visibility.js';

const pipeline = {
  id: 'pipe-private', name: 'Private route', visibilityPolicy: 'private',
};
const segment = { id: 'segment-private', pipelineId: pipeline.id };

test('filters protected pipelines and their segments through the shared visibility predicate', () => {
  assert.deepEqual(filterVisiblePipelineData({ pipelines: [pipeline], segments: [segment] }), { pipelines: [], segments: [] });
  assert.deepEqual(filterVisiblePipelineData({ pipelines: [pipeline], segments: [segment], callerContext: { authorization: true } }), { pipelines: [pipeline], segments: [segment] });
});

test('keeps public pipelines and segments discoverable without caller context', () => {
  const publicPipeline = { ...pipeline, id: 'pipe-public', visibilityPolicy: 'public' };
  const publicSegment = { ...segment, id: 'segment-public', pipelineId: publicPipeline.id };
  assert.deepEqual(filterVisiblePipelineData({ pipelines: [publicPipeline], segments: [publicSegment] }), { pipelines: [publicPipeline], segments: [publicSegment] });
});
