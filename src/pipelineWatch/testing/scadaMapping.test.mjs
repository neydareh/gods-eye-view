import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateScadaReplay } from '../../../data/pipeline-fixtures/scada/scadaReplay.js';
import { createScadaMapper } from '../../../server/pipelineWatch/integrations/scadaMapping.js';

test('approved SCADA tags resolve route, station, segment, and source', () => {
  const mapper = createScadaMapper();
  const result = mapper.resolve(generateScadaReplay()[0]);
  assert.deepEqual(result, {
    mapped: true,
    tagId: 'scada-practice-pressure-001',
    routeId: 'pipe-practice-001',
    stationId: 'station-practice-001',
    segmentId: 'seg-practice-001-a',
    sourceId: 'scada-normal-001',
    reason: 'approved_mapping',
  });
});

test('unmapped, unapproved, and mismatched SCADA tags return stable reasons', () => {
  const mapper = createScadaMapper({ approvedTags: ['scada-practice-pressure-001'] });
  assert.equal(mapper.resolve({ tagId: 'unknown' }).reason, 'tag_not_approved');
  assert.equal(mapper.resolve({ tagId: 'scada-practice-flow-001' }).reason, 'tag_not_approved');
  assert.equal(mapper.resolve({ tagId: 'scada-practice-pressure-001', segmentId: 'missing' }).reason, 'segment_mismatch');
  const missing = createScadaMapper({ mappings: { orphan: { routeId: 'r', stationId: 's', segmentId: null } }, approvedTags: ['orphan'] });
  assert.equal(missing.resolve({ tagId: 'orphan' }).reason, 'segment_missing');
});
