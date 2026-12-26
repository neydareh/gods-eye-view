import assert from 'node:assert/strict';
import test from 'node:test';
import { createLiquidTypeAnalyzer } from '../../../server/pipelineWatch/analytics/liquidType.js';

const thermal = { status: 'Possible liquid area', geometryKind: 'observation-footprint', areaSqMeters: 12, reason: 'thermal deviation' };

test('visual and thermal cues produce a comparable, explained oil score', () => {
  const result = createLiquidTypeAnalyzer().analyze({ visualObservation: { confidence: 0.8, attributes: { liquidType: 'oil' } }, thermal });
  assert.equal(result.type, 'oil');
  assert.equal(result.confidence, 'supported');
  assert.equal(result.score, 0.65);
  assert.equal(result.cues.length, 2);
  assert.match(result.reason, /visual evidence/);
  assert.match(result.reason, /thermal evidence/);
});

test('visual-only classification is lower confidence and thermal-only stays unknown', () => {
  const analyzer = createLiquidTypeAnalyzer();
  const visual = analyzer.analyze({ visualObservation: { confidence: 0.9, attributes: { liquidType: 'water' } } });
  assert.equal(visual.type, 'water');
  assert.equal(visual.confidence, 'limited');
  assert.match(visual.reason, /thermal evidence is absent/);
  const thermalOnly = analyzer.analyze({ thermal });
  assert.equal(thermalOnly.type, 'unknown');
  assert.match(thermalOnly.reason, /cannot distinguish oil from water/);
});

test('point thermal evidence does not become a confident liquid area and empty input is unknown', () => {
  const analyzer = createLiquidTypeAnalyzer();
  const point = analyzer.analyze({ thermal: { ...thermal, geometryKind: 'point-observation', areaSqMeters: null } });
  assert.equal(point.type, 'unknown');
  assert.match(point.reason, /point geometry has no measurable area/);
  const empty = analyzer.analyze();
  assert.equal(empty.type, 'unknown');
  assert.equal(empty.score, null);
  assert.match(empty.reason, /no usable/);
});

