import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';
import { recordFieldClosure } from '../../../server/pipelineWatch/integrations/fieldClosure.js';
import { OPERATOR_BOUNDARY, resolveOperatorIdentity } from '../../../server/pipelineWatch/access/operator.js';

export const RESPONSE_LAYER_ID = 'pipeline-watch-incident-response';

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function text(value, fallback = 'not reported') {
  return value === undefined || value === null || value === '' ? fallback : String(value);
}

export function createResponsePanel({
  overlayHost = { setEntries: setOverlayEntries, setVisible: setOverlaySourceVisible, setRouteDetails: setOverlayRouteDetails },
  evidenceRegistry,
  now = () => new Date().toISOString(),
} = {}) {
  const approvals = new Map();
  const events = new Map();
  let currentIncident = null;
  let currentReviews = [];
  let currentJobs = [];
  let currentClosure = null;
  let currentLines = [];

  const approvalStore = Object.freeze({
    get: (id) => approvals.get(id),
    has: (id) => approvals.has(id),
    values: () => Object.freeze([...approvals.values()]),
  });
  const boundary = Object.freeze({
    history: 'approvals and timeline events are process-lifetime memory',
    approval: 'separate from review; review never creates approval',
    authorization: 'approver identity and authorization are caller-supplied; this panel does not verify identity or permissions',
    operator: OPERATOR_BOUNDARY,
    trust: 'approval ids are predictable in process memory and unsigned; registry access is not independent authorization',
    closure: 'field closure delegates to W6-007 recordFieldClosure: dispatched incident, matching job, actor, valid timestamp, and evidence are required',
    evidence: 'accepts an evidence object or resolves evidenceId through the caller-supplied evidence registry; it does not invent or verify evidence',
    dispatchStateFields: 'state, lastExternalStatus, statusCallbacks, externalClosure',
  });

  function timelineLines() {
    const lines = ['DISPATCH TIMELINE', `Incident: ${text(currentIncident?.id)}`];
    const incidentEvents = events.get(currentIncident?.id) ?? [];
    for (const event of incidentEvents) {
      if (event.type === 'review') lines.push(`Review: ${text(event.action)} by ${text(event.actor)} at ${text(event.at)}`);
      if (event.type === 'approval') lines.push(`Approval: ${event.id} by ${event.actor} at ${event.at}`);
    }
    if (!incidentEvents.some((event) => event.type === 'approval')) lines.push('Approval: none recorded');
    for (const job of currentJobs) {
      lines.push(`Dispatch job: ${job.id} state=${text(job.state)}`);
      lines.push(`Last external status: ${text(job.lastExternalStatus)}`);
      lines.push(`Status callbacks: ${(job.statusCallbacks ?? []).length}`);
      if (job.externalClosure) lines.push(`External closure: ${job.externalClosure.callbackKey} (does not close incident)`);
    }
    if (currentClosure?.evidenceId) lines.push(`Closure: closed with field evidence ${currentClosure.evidenceId}`);
    else if (currentClosure) lines.push(`Closure: open; ${currentClosure.reason}`);
    else lines.push('Closure: open; no field closure evidence recorded');
    return lines;
  }

  function render() {
    currentLines = timelineLines();
    overlayHost.setRouteDetails?.({ kind: 'incident-response', lines: currentLines });
    const entry = {
      id: `incident-response-${currentIncident.id}`,
      position: currentIncident.position,
      variant: 'card',
      title: `Dispatch response · ${currentIncident.id}`,
      details: currentLines.slice(1),
      accessibilityLabel: `Approve dispatch for incident ${currentIncident.id}`,
      interactive: true,
      pinned: true,
      protected: true,
      form: {
        fields: [{ name: 'approver', label: 'Approver', value: '', type: 'text' }, { name: 'reason', label: 'Approval reason', value: '', type: 'text' }],
        submitLabel: 'Approve dispatch',
        submit(values) {
          const approver = String(values.approver ?? '').trim();
          const reason = String(values.reason ?? '').trim();
          if (!approver || !reason) {
            overlayHost.setRouteDetails?.({ kind: 'incident-response-error', lines: ['Approval refused: approver and reason are required.'] });
            return false;
          }
          const identity = resolveOperatorIdentity({ operator: approver });
          if (!identity.ok) {
            overlayHost.setRouteDetails?.({ kind: 'incident-response-error', lines: [`Approval refused: ${identity.code}: ${identity.message}.`] });
            return false;
          }
          if (approvals.has(currentIncident.id)) {
            const existing = approvals.get(currentIncident.id);
            overlayHost.setRouteDetails?.({ kind: 'incident-response-error', lines: [`Approval already exists: ${existing.id} by ${existing.approver}.`] });
            return false;
          }
          const approval = freeze({ id: `approval-${currentIncident.id}`, incidentId: currentIncident.id, approver: identity.identity.name, approverId: identity.identity.id, reason, approvedAt: now() });
          approvals.set(currentIncident.id, approval);
          events.set(currentIncident.id, [...(events.get(currentIncident.id) ?? []), { type: 'approval', id: approval.id, actor: approver, at: approval.approvedAt }]);
          render();
          return true;
        },
      },
    };
    overlayHost.setEntries?.(RESPONSE_LAYER_ID, [entry], { visible: true, collisionCapacity: 1 });
    overlayHost.setVisible?.(RESPONSE_LAYER_ID, true);
    return entry;
  }

  return Object.freeze({
    boundary,
    approvalStore,
    open(incident, { reviews = [], jobs = [], closure = null } = {}) {
      if (!incident?.id) throw new TypeError('response panel requires an incident id');
      currentIncident = incident;
      currentReviews = Array.isArray(reviews) ? reviews : [];
      currentJobs = Array.isArray(jobs) ? jobs.filter((job) => job?.incidentId === incident.id) : [];
      currentClosure = closure;
      const approvalEvent = events.get(incident.id)?.filter((event) => event.type === 'approval') ?? [];
      events.set(incident.id, [
        ...currentReviews.map((review) => ({ type: 'review', action: review.decision ?? review.action, actor: review.reviewer ?? review.operator, at: review.reviewedAt ?? review.occurredAt })),
        ...approvalEvent,
      ]);
      const entry = render();
      return Object.freeze({ incidentId: incident.id, lines: Object.freeze([...currentLines]), entry });
    },
    recordFieldUpdate(update) {
      if (!currentIncident?.id || update?.incidentId !== currentIncident.id) throw new Error('field update must reference the open incident');
      if (!update.evidence && !update.evidenceId) {
        currentClosure = { reason: 'closure evidence reference is missing' };
        render();
        return Object.freeze({ closed: false, evidenceId: null, lines: Object.freeze([...currentLines]) });
      }
      try {
        const evidenceId = update.evidenceId ?? update.evidence?.id;
        const evidence = update.evidence ?? (evidenceId && typeof evidenceRegistry?.get === 'function' ? evidenceRegistry.get(evidenceId) : null);
        if (!evidence) throw new Error(`evidenceId ${evidenceId ?? 'not reported'} could not be resolved`);
        const state = recordFieldClosure({
          incidents: [currentIncident],
          jobs: currentJobs,
        }, {
          ...update,
          updatedAt: update.updatedAt ?? now(),
          evidence,
        });
        currentIncident = state.incidents[0];
        currentClosure = currentIncident.closure;
      } catch (error) {
        currentClosure = { reason: error.message };
      }
      render();
      return Object.freeze({ closed: currentIncident.responseState === 'closed', evidenceId: currentIncident.closure?.evidenceId ?? null, lines: Object.freeze([...currentLines]) });
    },
    current: () => Object.freeze({ incidentId: currentIncident?.id ?? null, lines: Object.freeze([...currentLines]) }),
  });
}
