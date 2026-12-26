import assert from 'node:assert/strict';
import test from 'node:test';
import { SEVERITY_POLICY, createSeverityAnalyzer } from '../../../server/pipelineWatch/analytics/severity.js';

const analyzer = createSeverityAnalyzer();
const context = (extra = {}) => ({ id: 'ctx', sources: ['camera'], participants: [], conflicts: [], ...extra });

test('scenario tests cover low, medium, high, and critical severity', () => {
  assert.equal(analyzer.assess({ context: context() }).severity, 'low');
  assert.equal(analyzer.assess({ context: context({ participants: [{ observationId: 'thermal', sourceKind: 'thermal', state: 'Possible liquid area' }] }) }).severity, 'medium');
  assert.equal(analyzer.assess({ context: context({ sources: ['camera', 'thermal'], participants: [{ observationId: 'thermal', sourceKind: 'thermal', state: 'Possible liquid area' }] }) }).severity, 'high');
  assert.equal(analyzer.assess({ context: context({ conflicts: [{ kind: 'evidence-disagreement' }] }) }).severity, 'critical');
});

test('threshold boundary is deterministic and explainable', () => {
  const result = analyzer.assess({ context: context({ segmentRisk: 'high' }) });
  assert.equal(result.points, SEVERITY_POLICY.points.highSegmentRisk);
  assert.equal(result.severity, 'high');
  assert.match(result.rule, /threshold/);
  assert.equal(result.deterministicOrder.includes('observationId'), true);
});

test('SCADA normal versus thermal liquid disagreement is not averaged away', () => {
  const result = analyzer.assess({ context: context({ sources: ['scada', 'thermal'], participants: [{ observationId: 's', sourceKind: 'scada', state: 'normal' }, { observationId: 't', sourceKind: 'thermal', state: 'Possible liquid area' }], conflicts: [{ kind: 'evidence-disagreement', reason: 'normal pressure versus liquid-like area' }] }) });
  assert.equal(result.severity, 'critical');
  assert.match(result.reason, /disagree/);
});

test('unresolved evidence is surfaced and scored below a resolved disagreement', () => {
  const result = analyzer.assess({ context: context({ sources: ['scada', 'thermal'], conflicts: [{ kind: 'evidence-unresolved', reason: 'unrecognized state' }] }) });
  assert.equal(result.points, SEVERITY_POLICY.points.unresolved + SEVERITY_POLICY.points.multiSource);
  assert.equal(result.matchedRules.some((rule) => rule.name === 'evidence unresolved'), true);
  assert.match(result.reason, /could not be interpreted/);
  assert.equal(result.inputs.conflicts[0].kind, 'evidence-unresolved');
});

test('detection confidence is not treated as an incident verdict', () => {
  const low = analyzer.assess({ context: context({ participants: [{ observationId: 'a', sourceKind: 'camera', confidence: 0.99 }] }) });
  const high = analyzer.assess({ context: context({ participants: [{ observationId: 'a', sourceKind: 'camera', confidence: 0.01 }], segmentRisk: 'high' }) });
  assert.equal(low.severity, 'low');
  assert.equal(high.severity, 'high');
  assert.match(high.confidenceMeaning, /not treated as an incident verdict/);
});
