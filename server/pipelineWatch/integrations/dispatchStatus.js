// This receiver updates dispatch jobs only. It has no incident-transition capability:
// an external `closed` callback records provider closure, but an incident closes only
// through the field-closure evidence path owned by W6-007. The acknowledged -> sent
// progression is deliberate: it mirrors accepted acknowledgement followed by progress.

const EXTERNAL_STATUS_TO_JOB_STATE = Object.freeze({
  queued: 'queued',
  accepted: 'acknowledged',
  acknowledged: 'acknowledged',
  in_progress: 'sent',
  sent: 'sent',
  completed: 'completed',
  failed: 'failed',
  closed: 'completed',
});

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function callbackKey(callback) {
  return String(callback.providerEventId ?? callback.callbackId ?? callback.id ?? '');
}

export function createDispatchStatusProcessor() {
  return Object.freeze({
    boundary: Object.freeze({
      scope: 'dispatch job status only',
      incidentTransition: 'none',
      closureEvidencePath: 'W6-007 field closure evidence',
      duplicateDelivery: 'silently ignored after provider callback identity match',
    }),
    apply(state, callback) {
      if (!state || !Array.isArray(state.jobs) || !Array.isArray(state.incidents)) throw new TypeError('dispatch state requires jobs and incidents');
      if (!callback?.id || !callback.status || !(callback.jobId || callback.dispatchId)) throw new TypeError('dispatch status callback requires id, status, and jobId');
      const jobId = callback.jobId ?? callback.dispatchId;
      const index = state.jobs.findIndex((job) => job.id === jobId || job.providerJobId === jobId || job.idempotencyKey === jobId);
      if (index < 0) throw new Error('dispatch job not found');
      const job = state.jobs[index];
      const key = callbackKey(callback);
      const callbacks = job.statusCallbacks ?? [];
      if (callbacks.some((entry) => entry.callbackKey === key)) return state;
      const receivedAt = callback.receivedAt ?? new Date().toISOString();
      const recognized = Object.prototype.hasOwnProperty.call(EXTERNAL_STATUS_TO_JOB_STATE, callback.status);
      const event = { callbackKey: key, externalStatus: callback.status, receivedAt, recognized };
      const updated = {
        ...job,
        statusCallbacks: [...callbacks, event],
        lastExternalStatus: callback.status,
        ...(recognized ? { state: EXTERNAL_STATUS_TO_JOB_STATE[callback.status] } : {}),
        ...(callback.status === 'closed' ? { externalClosure: { callbackKey: key, receivedAt, note: 'external closure does not resolve the incident' } } : {}),
      };
      const jobs = state.jobs.slice();
      jobs[index] = freeze(updated);
      return { ...state, jobs };
    },
  });
}

export { EXTERNAL_STATUS_TO_JOB_STATE };
