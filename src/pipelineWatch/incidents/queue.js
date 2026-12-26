import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';

export const INCIDENT_QUEUE_LAYER_ID = 'pipeline-watch-incident-queue';

const SEVERITY_ORDER = Object.freeze({ critical: 4, high: 3, medium: 2, low: 1 });

function createdTime(incident) {
  const value = incident?.createdAt ?? incident?.observedAt ?? incident?.timestamp;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time.getTime() : Number.POSITIVE_INFINITY;
}

function conflictState(incident) {
  const conflicts = incident?.conflicts ?? incident?.context?.conflicts ?? [];
  if (conflicts.some((conflict) => conflict.kind === 'evidence-unresolved')) return 'Evidence unresolved';
  if (conflicts.some((conflict) => conflict.kind === 'evidence-disagreement')) return 'Evidence disagreement';
  return 'No conflict reported';
}

function conflictSources(incident) {
  const conflicts = incident?.conflicts ?? incident?.context?.conflicts ?? [];
  const participants = incident?.context?.participants ?? [];
  const contextSources = incident?.context?.sources ?? incident?.sources ?? [];
  const byId = new Map(participants.map((participant) => [participant.observationId, participant.sourceKind]));
  return [...new Set(conflicts.flatMap((conflict) => {
    if (Array.isArray(conflict.sources)) return conflict.sources;
    if (Array.isArray(conflict.participants)) return conflict.participants.map((id) => byId.get(id)).filter(Boolean);
    return contextSources;
  }))].sort();
}

function sourcesFor(incident) {
  const direct = Array.isArray(incident?.sources) ? incident.sources : [];
  const context = Array.isArray(incident?.context?.sources) ? incident.context.sources : [];
  const participants = incident?.context?.participants?.map((participant) => participant.sourceKind) ?? [];
  return [...new Set([...direct, ...context, ...participants])];
}

function orderedIncidents(incidents) {
  return incidents.map((incident, index) => ({ incident, index })).sort((left, right) => {
    const severity = (SEVERITY_ORDER[right.incident.severity] ?? 0) - (SEVERITY_ORDER[left.incident.severity] ?? 0);
    if (severity) return severity;
    const age = createdTime(left.incident) - createdTime(right.incident);
    if (age) return age;
    return String(left.incident.id ?? '').localeCompare(String(right.incident.id ?? '')) || left.index - right.index;
  }).map(({ incident }) => incident);
}

function detailsFor(incident) {
  const sources = [...new Set(sourcesFor(incident).filter(Boolean))].sort();
  const basis = incident?.crossSourceBasis ?? incident?.context?.crossSourceBasis;
  const stateSources = conflictSources(incident);
  return [
    `Incident: ${incident.id}`,
    `Severity: ${incident.severity ?? 'unknown'}`,
    `Sources: ${sources.length ? sources.join(', ') : 'Not available'}`,
    `Conflict: ${conflictState(incident)}`,
    ...(stateSources.length ? [`Conflict sources: ${stateSources.join(', ')}`] : []),
    ...(basis === 'partial-inferred' ? ['Evidence basis: Partial cross-source, includes inferred source kind'] : []),
    `Age anchor: ${incident.createdAt ?? incident.observedAt ?? 'Not available'}`,
  ];
}

export function createIncidentQueue({
  overlayHost = {
    setEntries: setOverlayEntries,
    setVisible: setOverlaySourceVisible,
    setRouteDetails: setOverlayRouteDetails,
  },
  position,
  onOpen,
} = {}) {
  let incidents = [];
  let selectedIncidentId = null;
  let positionForCurrent;
  const publish = (nextIncidents = [], { positionFor } = {}) => {
    if (!Array.isArray(nextIncidents)) throw new TypeError('incident queue requires an array');
    incidents = orderedIncidents(nextIncidents);
    positionForCurrent = positionFor ?? positionForCurrent;
    const entries = incidents.length ? incidents.map((incident) => ({
      id: `incident-queue-${incident.id}`,
      position: positionForCurrent?.(incident) ?? position,
      variant: 'card',
      title: `Alert · ${(incident.severity ?? 'unknown').toUpperCase()} · ${incident.id}`,
      details: detailsFor(incident),
      accessibilityLabel: `Open incident ${incident.id}, severity ${incident.severity ?? 'unknown'}, ${conflictState(incident)}`,
      interactive: true,
      pinned: true,
      protected: true,
      selected: incident.id === selectedIncidentId,
      activate: () => {
        selectedIncidentId = incident.id;
        overlayHost.setRouteDetails?.({ kind: 'incident', lines: ['PIPELINE INCIDENT', ...detailsFor(incident)] });
        onOpen?.(incident);
        publish(incidents);
        return true;
      },
    })) : [{
      id: 'incident-queue-empty',
      position,
      variant: 'card',
      title: 'Alert queue · Empty',
      details: ['No incidents are queued.', 'Practice fixture: no queued incidents are supplied.'],
      accessibilityLabel: 'Alert queue empty',
      interactive: false,
      pinned: true,
      protected: true,
    }];
    overlayHost.setEntries?.(INCIDENT_QUEUE_LAYER_ID, entries, { visible: true, collisionCapacity: Math.max(1, entries.length) });
    overlayHost.setVisible?.(INCIDENT_QUEUE_LAYER_ID, true);
    return entries;
  };
  return Object.freeze({
    id: INCIDENT_QUEUE_LAYER_ID,
    sort: (nextIncidents = incidents) => orderedIncidents(nextIncidents),
    publish,
    entries: () => incidents.slice(),
  });
}

export { SEVERITY_ORDER };
