// This is a headless outbound boundary. The adapter is injected and may be a
// mock; this module never opens a network connection or writes SCADA control.
export function createDispatchSender({ approvalRegistry, adapter, now = () => new Date().toISOString() } = {}) {
  if (!approvalRegistry || typeof approvalRegistry.get !== 'function') throw new TypeError('dispatch sender requires the W5-011 approval registry');
  if (!adapter || typeof adapter.send !== 'function') throw new TypeError('dispatch sender requires an injected adapter');
  const jobs = new Map();
  const audit = [];
  const boundary = Object.freeze({ transport: 'injected adapter only; no message leaves this process', audit: 'process-lifetime memory', approval: 'matched by recorded approval id and incident id, not a boolean flag' });
  return Object.freeze({
    boundary,
    send(input = {}) {
      const key = String(input.idempotencyKey ?? input.providerEventId ?? input.callbackId ?? '');
      if (!key) return Object.freeze({ accepted: false, error: { code: 'idempotency_key_required', field: 'idempotencyKey', message: 'dispatch request requires an idempotency key' } });
      if (jobs.has(key)) return Object.freeze({ ...jobs.get(key), reused: true });
      const approval = approvalRegistry.get(input.approvalId);
      if (!approval || approval.id !== input.approvalId || approval.incidentId !== input.incidentId) return Object.freeze({ accepted: false, error: { code: 'approval_required', field: 'approvalId', message: `recorded approval is required for incident ${input.incidentId}` } });
      const requestedAt = input.requestedAt ?? now();
      const result = adapter.send({ ...input, approvalId: approval.id, requestedAt });
      const job = Object.freeze({ id: input.jobId ?? `dispatch-${key}`, incidentId: input.incidentId, approvalId: approval.id, idempotencyKey: key, state: result?.state ?? 'queued', requestedAt, adapterResult: result ?? null });
      jobs.set(key, job);
      audit.push(Object.freeze({ action: 'dispatch_requested', jobId: job.id, incidentId: job.incidentId, approvalId: approval.id, occurredAt: requestedAt }));
      return Object.freeze({ accepted: true, job, reused: false });
    },
    audit: () => Object.freeze([...audit]),
  });
}
