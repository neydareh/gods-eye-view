function freeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freeze(child);
  return Object.freeze(value);
}

function sourceRecord(observation) {
  const source = observation?.source ?? {};
  return {
    sourceId: source.sourceId ?? observation?.sourceId ?? source.id ?? null,
    kind: source.kind ?? observation?.sourceKind ?? null,
    recordId: observation?.id ?? null,
    measures: observation?.measures ?? source.measures ?? null,
    provenance: observation?.provenance ?? source.provenance ?? null,
  };
}

function evidenceRecord(evidence) {
  return {
    id: evidence.id,
    kind: evidence.kind,
    locator: evidence.locator,
    sourceId: evidence.sourceId,
    capturedAt: evidence.capturedAt,
    provenance: evidence.provenance,
  };
}

export function createIncidentExporter({ clock = () => new Date().toISOString() } = {}) {
  return Object.freeze({
    exportIncident({ incident, observations = [], evidence = [], decisions, auditRows, coverage = [] } = {}) {
      if (!incident || typeof incident !== 'object' || !incident.id) throw new TypeError('export requires an incident');
      const incidentEvidenceIds = new Set(incident.evidenceIds ?? []);
      const selectedEvidence = evidence.filter((item) => incidentEvidenceIds.size === 0 || incidentEvidenceIds.has(item.id));
      const coverageRows = Array.isArray(coverage) ? coverage : coverage?.segments ?? [];
      const selectedCoverage = coverageRows.filter((item) => !incident.segmentId || item.segmentId === incident.segmentId);
      const evidenceFiltered = incidentEvidenceIds.size > 0;
      const coverageFiltered = Boolean(incident.segmentId);
      const responseState = typeof incident.responseState === 'string' ? incident.responseState : null;
      const decisionRows = decisions ?? incident.reviews ?? [];
      const audit = auditRows ?? incident.auditEvents ?? incident.audit?.events ?? [];
      return freeze({
        format: 'pipeline-watch-incident-export-v1',
        generatedAt: clock(),
        incident: { id: incident.id, pipelineId: incident.pipelineId ?? null, segmentId: incident.segmentId ?? null, type: incident.type ?? null, severity: incident.severity ?? null },
        sources: observations.map(sourceRecord),
        evidenceReferences: selectedEvidence.map(evidenceRecord),
        evidenceAttribution: { filtered: evidenceFiltered, attribution: evidenceFiltered ? 'incident evidenceIds' : 'unfiltered supplied evidence', reason: evidenceFiltered ? 'references matched the incident evidenceIds' : 'incident carries no evidenceIds; references are not attributed as incident evidence' },
        decisions: decisionRows.map((decision) => ({ decision: decision.decision ?? decision.action ?? null, rule: decision.rule ?? null, actor: decision.actor ?? decision.reviewer ?? null, reason: decision.reason ?? null, occurredAt: decision.occurredAt ?? decision.reviewedAt ?? null, annotationOnly: true, downstreamEnforcement: false })),
        response: { state: responseState, present: responseState !== null, reason: responseState === null ? 'no response flow record was supplied; response state is absent' : 'response state copied from the incident record' },
        segmentCoverage: selectedCoverage.map((item) => ({ segmentId: item.segmentId, state: item.state, reasons: item.reasons ?? [], source: 'W4-016 coverage result' })),
        coverageAttribution: { filtered: coverageFiltered, attribution: coverageFiltered ? 'incident segmentId' : 'unfiltered supplied coverage', reason: coverageFiltered ? 'coverage matched the incident segmentId' : 'incident carries no segmentId; coverage rows are not attributed as incident coverage' },
        audit: { rows: audit, storage: 'process-lifetime in-memory audit rows; export is a snapshot and does not make them durable' },
      });
    },
    toJson(input, spacing = 2) { return JSON.stringify(this.exportIncident(input), null, spacing); },
  });
}
