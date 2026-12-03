import { createEvidence } from '../../../src/pipelineWatch/contracts/evidence.js';

export function recordFieldClosure(state, update) {
  if (!update?.incidentId || !update.jobId || !update.actor || !update.updatedAt || !update.evidence) throw new TypeError('incidentId, jobId, actor, update timestamp, and closure evidence are required');
  if (!Number.isFinite(Date.parse(update.updatedAt))) throw new TypeError('update timestamp must be valid');
  const incidents = state.incidents ?? []; const index = incidents.findIndex((incident) => incident.id === update.incidentId);
  if (index < 0) throw new Error('incident not found');
  const job = (state.jobs ?? []).find((candidate) => candidate.id === update.jobId);
  if (!job || job.incidentId !== update.incidentId) throw new Error('field closure job must reference the incident');
  const incident = incidents[index];
  if (incident.responseState !== 'dispatched' && incident.responseState !== 'closed') throw new Error('incident must be dispatched before field closure');
  const evidence = createEvidence(update.evidence);
  if (incident.responseState === 'closed') return { ...state, incidents };
  const updated = Object.freeze({ ...incident, responseState: 'closed', closure: Object.freeze({ jobId: update.jobId, actor: update.actor, updatedAt: update.updatedAt, evidenceId: evidence.id }) });
  const next = incidents.slice(); next[index] = updated;
  return { ...state, incidents: next, closureEvidence: [...(state.closureEvidence ?? []), evidence] };
}
