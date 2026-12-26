import assert from 'node:assert/strict';
import test from 'node:test';
import { createIncidentExporter } from '../../../server/pipelineWatch/integrations/export.js';

const incident = { id: 'incident-1', pipelineId: 'pipe-1', segmentId: 'seg-1', type: 'possible_spill', severity: 'high', evidenceIds: ['evidence-1'], responseState: 'not_dispatched' };

test('exports source, evidence, decisions, response, coverage, and volatile audit provenance', () => {
  const result = createIncidentExporter({ clock: () => '2026-11-23T18:10:00.000Z' }).exportIncident({
    incident,
    observations: [{ id: 'obs-1', source: { kind: 'camera', sourceId: 'camera-1' }, measures: 'visual frame', provenance: { fixtureId: 'practice-camera' } }],
    evidence: [{ id: 'evidence-1', kind: 'frame', locator: 'fixture://frame-1', sourceId: 'camera-1', capturedAt: '2026-11-23T18:00:00.000Z', provenance: { fixtureId: 'practice-camera' } }],
    decisions: [{ decision: 'reviewed', rule: 'operator review', actor: 'operator-1', reason: 'evidence checked', reviewedAt: '2026-11-23T18:05:00.000Z' }],
    auditRows: [{ action: 'review_applied', actor: 'operator-1' }],
    coverage: [{ segmentId: 'seg-1', state: 'Limited', reasons: ['one camera limited'] }],
  });
  assert.equal(result.format, 'pipeline-watch-incident-export-v1');
  assert.equal(result.sources[0].sourceId, 'camera-1');
  assert.equal(result.sources[0].provenance.fixtureId, 'practice-camera');
  assert.equal(result.evidenceReferences[0].locator, 'fixture://frame-1');
  assert.equal(result.decisions[0].annotationOnly, true);
  assert.equal(result.decisions[0].downstreamEnforcement, false);
  assert.equal(result.response.state, 'not_dispatched');
  assert.equal(result.segmentCoverage[0].state, 'Limited');
  assert.match(result.audit.storage, /does not make them durable/);
});

test('marks response state absent instead of inventing a response flow', () => {
  const result = createIncidentExporter().exportIncident({ incident: { id: 'incident-2' } });
  assert.equal(result.response.present, false);
  assert.equal(result.response.state, null);
  assert.match(result.response.reason, /absent/);
});

test('marks unfiltered evidence and coverage when incident references are absent', () => {
  const result = createIncidentExporter().exportIncident({
    incident: { id: 'incident-3' },
    evidence: [{ id: 'other-evidence', kind: 'frame', locator: 'fixture://other', sourceId: 'camera-2', capturedAt: '2026-11-23T18:00:00.000Z', provenance: { fixtureId: 'other' } }],
    coverage: [{ segmentId: 'other-segment', state: 'Unavailable' }],
    decisions: [{ decision: 'reviewed', reason: 'checked' }],
  });
  assert.equal(result.evidenceAttribution.filtered, false);
  assert.match(result.evidenceAttribution.reason, /no evidenceIds/);
  assert.equal(result.coverageAttribution.filtered, false);
  assert.match(result.coverageAttribution.reason, /no segmentId/);
  assert.equal(result.decisions[0].rule, null);
});
