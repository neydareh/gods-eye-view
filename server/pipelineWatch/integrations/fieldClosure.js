import { createEvidence } from '../../../src/pipelineWatch/contracts/evidence.js';

export function recordFieldClosure(state, update) {
  if (!update?.incidentId || !update.jobId || !update.evidence) throw new TypeError('incidentId, jobId, and closure evidence are required');
  const incidents = state.incidents ?? []; const index = incidents.findIndex((incident) => incident.id === update.incidentId);
  if (index < 0) throw new Error('incident not found');
  const incident = incidents[index];
  if (incident.responseState !== 'dispatched' && incident.responseState !== 'closed') throw new Error('incident must be dispatched before field closure');
  const evidence = createEvidence(update.evidence);
  if (incident.responseState === 'closed') return { ...state, incidents };
  const updated = Object.freeze({ ...incident, responseState: 'closed', closure: Object.freeze({ jobId: update.jobId, actor: update.actor, updatedAt: update.updatedAt, evidenceId: evidence.id }) });
  const next = incidents.slice(); next[index] = updated;
  return { ...state, incidents: next, closureEvidence: [...(state.closureEvidence ?? []), evidence] };
}
