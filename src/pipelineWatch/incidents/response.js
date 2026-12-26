import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';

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
    closure: 'only field closure evidence closes an incident; evidence reference is required',
    dispatchStateFields: 'state, lastExternalStatus, statusCallbacks, externalClosure',
  });

  function timelineLines() {
    const lines = ['DISPATCH TIMELINE', `Incident: ${text(currentIncident?.id)}`];
    for (const review of currentReviews) lines.push(`Review: ${text(review.decision ?? review.action)} by ${text(review.reviewer ?? review.operator)} at ${text(review.reviewedAt ?? review.occurredAt)}`);
    const approval = approvals.get(currentIncident?.id);
    if (approval) lines.push(`Approval: ${approval.id} by ${approval.approver} at ${approval.approvedAt}`);
    else lines.push('Approval: none recorded');
    for (const job of currentJobs) {
      lines.push(`Dispatch job: ${job.id} state=${text(job.state)}`);
      lines.push(`Last external status: ${text(job.lastExternalStatus)}`);
      lines.push(`Status callbacks: ${(job.statusCallbacks ?? []).length}`);
      if (job.externalClosure) lines.push(`External closure: ${job.externalClosure.callbackKey} (does not close incident)`);
    }
    if (currentClosure?.evidenceId) lines.push(`Closure: closed with field evidence ${currentClosure.evidenceId}`);
    else if (currentClosure) lines.push(`Closure: open; field update has no evidence reference (${currentClosure.reason})`);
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
          if (approvals.has(currentIncident.id)) {
            const existing = approvals.get(currentIncident.id);
            overlayHost.setRouteDetails?.({ kind: 'incident-response-error', lines: [`Approval already exists: ${existing.id} by ${existing.approver}.`] });
            return false;
          }
          const approval = freeze({ id: `approval-${currentIncident.id}`, incidentId: currentIncident.id, approver, reason, approvedAt: now() });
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
      const entry = render();
      return Object.freeze({ incidentId: incident.id, lines: Object.freeze([...currentLines]), entry });
    },
    recordFieldUpdate(update) {
      if (!currentIncident?.id || update?.incidentId !== currentIncident.id) throw new Error('field update must reference the open incident');
      const evidenceId = update.evidenceId ?? update.evidence?.id ?? null;
      currentClosure = evidenceId
        ? { evidenceId: String(evidenceId), actor: update.actor ?? 'not reported', updatedAt: update.updatedAt ?? now() }
        : { reason: 'closure evidence reference is missing' };
      render();
      return Object.freeze({ closed: Boolean(evidenceId), evidenceId: evidenceId ? String(evidenceId) : null, lines: Object.freeze([...currentLines]) });
    },
    current: () => Object.freeze({ incidentId: currentIncident?.id ?? null, lines: Object.freeze([...currentLines]) }),
  });
}
