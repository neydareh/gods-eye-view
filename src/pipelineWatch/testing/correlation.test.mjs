import assert from 'node:assert/strict';
import test from 'node:test';
import { createCorrelationAnalyzer } from '../../../server/pipelineWatch/analytics/correlation.js';

const base = { pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a' };

test('correlates camera, thermal, SCADA, and drone observations by segment and time window', () => {
  const at = '2026-11-23T18:00:10.000Z';
  const observations = [
    { ...base, id: 'camera-1', source: { kind: 'camera', sourceId: 'camera-1' }, capturedAt: at, confidence: 0.8, liquidTypeResult: { scoreMeaning: 'confidence that the reported liquid type is correct' } },
    { ...base, id: 'thermal-1', source: { kind: 'thermal', sourceId: 'thermal-1' }, capturedAt: at, status: 'Possible liquid area', liquidSpread: { geometryKind: 'observation-footprint' } },
    { ...base, id: 'scada-1', source: { kind: 'scada', sourceId: 'scada-1' }, sourceTimestamp: at, tagId: 'pressure', state: 'normal' },
    { ...base, id: 'drone-1', source: { kind: 'drone', sourceId: 'drone-1' }, occurredAt: '2026-11-23T18:00:40.000Z', state: 'completed' },
  ];
  const result = createCorrelationAnalyzer().analyze({ observations });
  assert.equal(result.contexts.length, 1);
  const context = result.contexts[0];
  assert.deepEqual(context.sources, ['camera', 'thermal', 'scada', 'drone']);
  assert.equal(context.confidence, 'cross-source');
  assert.equal(context.participants.length, 4);
  assert.match(context.participants.find((item) => item.sourceKind === 'camera').scoreMeaning, /confidence/);
  assert.equal(context.participants.find((item) => item.sourceKind === 'thermal').geometryKind, 'observation-footprint');
  assert.equal(context.conflicts.length, 1);
  assert.match(context.conflicts[0].reason, /disagreement/);
});

test('keeps one-source context limited and separates unrelated segments or windows', () => {
  const result = createCorrelationAnalyzer({ windowMs: 60_000 }).analyze({ observations: [
    { ...base, id: 'camera-1', source: { kind: 'camera', sourceId: 'camera-1' }, capturedAt: '2026-11-23T18:00:00.000Z', confidence: 0.7 },
    { ...base, segmentId: 'seg-other', id: 'thermal-other', source: { kind: 'thermal', sourceId: 'thermal-other' }, capturedAt: '2026-11-23T18:00:10.000Z' },
    { ...base, id: 'drone-late', source: { kind: 'drone', sourceId: 'drone-late' }, occurredAt: '2026-11-23T18:02:00.000Z' },
  ] });
  assert.equal(result.contexts.length, 3);
  assert.equal(result.contexts[0].confidence, 'single-source');
  assert.match(result.contexts[0].reason, /no second source/);
});

test('returns an honest empty result without fabricating an incident', () => {
  const result = createCorrelationAnalyzer().analyze();
  assert.deepEqual(result.contexts, []);
  assert.match(result.reason, /no valid/);
});

test('sorts out-of-order observations so a context never exceeds its configured window', () => {
  const result = createCorrelationAnalyzer({ windowMs: 60_000 }).analyze({ observations: [
    { ...base, id: 'newest', source: { kind: 'camera', sourceId: 'newest' }, capturedAt: '2026-11-23T18:00:30.000Z' },
    { ...base, id: 'oldest', source: { kind: 'thermal', sourceId: 'oldest' }, capturedAt: '2026-11-23T18:00:00.000Z' },
  ] });
  assert.equal(result.contexts.length, 1);
  const context = result.contexts[0];
  const span = Date.parse(context.timeWindow.end) - Date.parse(context.timeWindow.start);
  assert.ok(span <= context.timeWindow.windowMs);
});

test('keeps far-apart observations separate regardless of arrival order', () => {
  const observations = [
    { ...base, id: 'late', source: { kind: 'camera', sourceId: 'late' }, capturedAt: '2026-11-23T18:02:30.000Z' },
    { ...base, id: 'early', source: { kind: 'scada', sourceId: 'early' }, capturedAt: '2026-11-23T18:00:00.000Z' },
  ];
  const result = createCorrelationAnalyzer({ windowMs: 60_000 }).analyze({ observations });
  assert.equal(result.contexts.length, 2);
  assert.deepEqual(result.contexts.map((context) => context.participants[0].observationId), ['early', 'late']);
});

test('labels payload-shape source classification as inferred provenance', () => {
  const result = createCorrelationAnalyzer().analyze({ observations: [
    { ...base, id: 'shape-camera', attributes: { liquidType: 'oil' }, capturedAt: '2026-11-23T18:00:00.000Z' },
  ] });
  assert.equal(result.contexts[0].participants[0].provenance.sourceKind.origin, 'inferred from payload shape');
});

test('qualifies contexts that include inferred source kinds', () => {
  const result = createCorrelationAnalyzer().analyze({ observations: [
    { ...base, id: 'declared-camera', source: { kind: 'camera', sourceId: 'camera-1' }, capturedAt: '2026-11-23T18:00:00.000Z' },
    { ...base, id: 'inferred-thermal', status: 'Possible liquid area', capturedAt: '2026-11-23T18:00:10.000Z' },
  ] });
  const context = result.contexts[0];
  assert.equal(context.confidence, 'cross-source-partial');
  assert.equal(context.crossSourceBasis, 'partial-inferred');
  assert.match(context.confidenceReason, /inferred/);
});

test('marks unrecognised source states unresolved instead of silently agreeing', () => {
  const result = createCorrelationAnalyzer().analyze({ observations: [
    { ...base, id: 'thermal', source: { kind: 'thermal', sourceId: 'thermal-1' }, capturedAt: '2026-11-23T18:00:00.000Z', status: 'wet-looking' },
    { ...base, id: 'scada', source: { kind: 'scada', sourceId: 'scada-1' }, capturedAt: '2026-11-23T18:00:10.000Z', state: 'stable pressure' },
  ] });
  assert.equal(result.contexts[0].conflicts[0].kind, 'evidence-unresolved');
  assert.match(result.contexts[0].conflicts[0].reason, /unrecognised/);
});

test('splits a sorted chain whose total span would exceed the configured window', () => {
  const result = createCorrelationAnalyzer({ windowMs: 60_000 }).analyze({ observations: [
    { ...base, id: 't0', source: { kind: 'camera', sourceId: 'c0' }, capturedAt: '2026-11-23T18:00:00.000Z' },
    { ...base, id: 't50', source: { kind: 'thermal', sourceId: 't50' }, capturedAt: '2026-11-23T18:00:50.000Z' },
    { ...base, id: 't100', source: { kind: 'scada', sourceId: 's100' }, capturedAt: '2026-11-23T18:01:40.000Z' },
  ] });
  assert.equal(result.contexts.length, 2);
  for (const context of result.contexts) assert.ok(Date.parse(context.timeWindow.end) - Date.parse(context.timeWindow.start) <= 60_000);
});
