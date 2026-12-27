import {
  setOverlayRouteDetails,
} from '../../overlays/worldOverlay.js';
import { privacyMaskLine } from '../privacy/masks.js';

// This panel renders provenance text and state only. It does not render camera
// frames, thermal matrices, drone imagery, or other media pixels.
const KIND_RULES = Object.freeze([
  ['thermal', (record) => record?.thermalSensorId || record?.thermalId || record?.sourceKind === 'thermal'],
  ['SCADA', (record) => record?.alarmId || record?.tag || record?.scadaTag || record?.sourceKind === 'scada'],
  ['visual', (record) => record?.cameraId || record?.camera || record?.frameId || record?.sourceKind === 'camera'],
  ['drone', (record) => record?.missionId || record?.flightId || record?.sourceKind === 'drone'],
  ['field', (record) => record?.reportId || record?.fieldReportId || record?.sourceKind === 'field'],
]);

function identify(record) {
  return KIND_RULES.find(([, matches]) => matches(record))?.[0] ?? 'unknown';
}

function timeFor(record) {
  return record?.capturedAt ?? record?.observedAt ?? record?.occurredAt ?? record?.recordedAt ?? record?.timestamp ?? null;
}

function relation(record, incident) {
  return {
    incidentId: record?.incidentId ?? incident?.id ?? null,
    segmentId: record?.segmentId ?? incident?.segmentId ?? incident?.context?.segmentId ?? null,
  };
}

function unavailableReason(record) {
  if (record?.authorized === false) return 'media unavailable: source is unauthorized';
  if (record?.expired === true || record?.status === 'expired') return 'media unavailable: evidence has expired';
  if (record?.available === false || record?.mediaAvailable === false) return `media unavailable: ${record.reason ?? 'source did not provide media'}`;
  return null;
}

function availabilityState(record) {
  const unavailable = unavailableReason(record);
  if (unavailable) return ['unavailable', unavailable];
  if (record?.available === true || record?.mediaAvailable === true || record?.mediaRef || record?.frame || record?.imageUrl || record?.data) return ['available', null];
  return ['not-reported', 'availability was not reported by the supplied record'];
}

function evidenceLines(record, incident) {
  const kind = identify(record);
  const relationInfo = relation(record, incident);
  const lines = [
    `Evidence: ${record?.id ?? record?.evidenceId ?? 'unresolved reference'}`,
    `Kind: ${kind}`,
    `Source: ${record?.source ?? record?.cameraId ?? record?.sensorId ?? record?.alarmId ?? record?.missionId ?? record?.reportId ?? 'Not available'}`,
    `Captured: ${timeFor(record) ?? 'Not available'}`,
    `Incident: ${relationInfo.incidentId ?? 'Not available'}`,
    `Segment: ${relationInfo.segmentId ?? 'Not available'}`,
  ];
  const [availability, availabilityDetail] = availabilityState(record);
  if (availability === 'unavailable') lines.push(`State: Unavailable (${availabilityDetail})`);
  else if (record?.resolved === false || record?.unresolved === true) lines.push(`State: Evidence unresolved: ${record?.reference ?? record?.id ?? record?.evidenceId ?? 'not supplied'}`);
  else if (availability === 'available') lines.push('State: Available');
  else lines.push(`State: Availability not reported (${availabilityDetail})`);
  return lines;
}

function matchesIncident(record, incident) {
  const incidentId = incident?.id;
  const segmentId = incident?.segmentId ?? incident?.context?.segmentId;
  return (record?.incidentId == null || record.incidentId === incidentId)
    && (record?.segmentId == null || segmentId == null || record.segmentId === segmentId);
}

export function createEvidencePanel({ overlayHost = { setRouteDetails: setOverlayRouteDetails }, masks = [] } = {}) {
  let currentIncidentId = null;
  let currentLines = [];
  function open(incident, records = []) {
    if (!incident?.id) throw new TypeError('evidence panel requires an incident id');
    currentIncidentId = incident.id;
    const supplied = Array.isArray(records) ? records : [];
    const references = incident.evidenceReferences ?? incident.evidenceIds ?? [];
    const byId = new Map(supplied.map((record) => [record?.id ?? record?.evidenceId, record]));
    const resolved = references.map((reference) => {
      const key = typeof reference === 'string' ? reference : reference?.id ?? reference?.evidenceId;
      return byId.get(key) ?? { id: key ?? String(reference), resolved: false, reference: key ?? String(reference) };
    });
    const related = supplied.filter((record) => matchesIncident(record, incident));
    const all = [...new Map([...resolved, ...related].map((record) => [record.id ?? record.evidenceId, record])).values()];
    const context = incident.context ?? incident;
    const sources = [...new Set(context.sources ?? incident.sources ?? [])].map(String).sort();
    const conflicts = (context.conflicts ?? incident.conflicts ?? []).map((conflict) => conflict?.kind ?? 'unknown').join(', ') || 'none';
    currentLines = ['PIPELINE EVIDENCE', `Incident: ${incident.id}`, `Severity: ${incident.severity ?? 'unknown'}`, `Sources: ${sources.join(', ') || 'none'}`, `Conflict: ${conflicts}`, `Evidence basis: ${context.crossSourceBasis ?? 'not reported'}`, ...(all.length ? all.flatMap((record) => [...evidenceLines(record, incident), privacyMaskLine(record, masks)]) : ['No evidence records supplied.'])];
    overlayHost.setRouteDetails?.({ kind: 'incident-evidence', lines: currentLines });
    return Object.freeze({ incidentId: currentIncidentId, lines: Object.freeze([...currentLines]) });
  }
  return Object.freeze({ open, current: () => Object.freeze({ incidentId: currentIncidentId, lines: Object.freeze([...currentLines]) }) });
}

export { evidenceLines, identify };
