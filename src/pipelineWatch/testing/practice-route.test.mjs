import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createPipeline, createSegment, validatePipelineAndSegment } from '../contracts/pipeline.js';

const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/routes/practice-route.json', import.meta.url)));

test('loads one repeatable synthetic route and one owned segment', () => {
  const pipeline = createPipeline(fixture.pipeline);
  const [segmentInput] = fixture.segments;
  const segment = createSegment(segmentInput, pipeline);
  assert.equal(fixture.segments.length, 1);
  assert.equal(segment.pipelineId, pipeline.id);
  assert.equal(pipeline.route.type, 'LineString');
  assert.equal(segment.metadata.provenance, 'synthetic');
  assert.deepEqual(validatePipelineAndSegment(pipeline, segment), { pipeline, segment });
});

test('keeps fixture IDs and geometry stable across reloads', () => {
  const again = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/routes/practice-route.json', import.meta.url)));
  assert.deepEqual(again, fixture);
});
