// Headless fallback boundary. Transports are injected test doubles or provider
// adapters; this module never opens SMS/email connections or claims delivery.
export function createDispatchFallback({ dispatchSender, approvalRegistry, fallbackTransport, now = () => new Date().toISOString() } = {}) {
  if (!dispatchSender || typeof dispatchSender.send !== 'function') throw new TypeError('dispatch fallback requires the W6-005 dispatch sender');
  if (!approvalRegistry || typeof approvalRegistry.get !== 'function') throw new TypeError('dispatch fallback requires the W5-011 approval registry');
  if (!fallbackTransport || typeof fallbackTransport.send !== 'function') throw new TypeError('dispatch fallback requires an injected fallback transport');
  const fallbacks = new Map();
  const boundary = Object.freeze({
    transport: 'injected webhook and SMS/email fallback transports only; no message leaves this process',
    idempotency: 'fallback attempts are remembered by idempotency key in process-lifetime memory',
    approval: 'approval id and incident are preflight-checked against the W5-011 registry before the fallback; the sender checks them again',
    delivery: 'transport invocation is observed; message delivery is not claimed',
    failedWebhook: 'an adapter failure records a transport_unavailable refusal in the sender audit; this fallback records its own route: fallback attempt separately, and neither record claims delivery',
  });

  function send(input = {}) {
    const key = String(input.idempotencyKey ?? input.providerEventId ?? input.callbackId ?? '');
    if (!key) return Object.freeze({ accepted: false, error: { code: 'idempotency_key_required', field: 'idempotencyKey', message: 'fallback request requires an idempotency key' } });
    const previous = fallbacks.get(key);
    if (previous) {
      if (previous.incidentId !== input.incidentId) return Object.freeze({ accepted: false, error: { code: 'idempotency_key_conflict', field: 'incidentId', message: `fallback key ${key} is already bound to incident ${previous.incidentId}` } });
      if (previous.approvalId !== input.approvalId) return Object.freeze({ accepted: false, error: { code: 'approval_required', field: 'approvalId', message: `fallback key ${key} is already bound to approval ${previous.approvalId}` } });
      return Object.freeze({ ...previous, reused: true });
    }

    let approval;
    try { approval = approvalRegistry.get(input.approvalId); } catch (error) {
      return Object.freeze({ accepted: false, error: { code: 'approval_unavailable', field: 'approvalId', message: `recorded approval could not be checked: ${error?.message ?? String(error)}` } });
    }
    if (!approval || approval.id !== input.approvalId || approval.incidentId !== input.incidentId) {
      return Object.freeze({ accepted: false, error: { code: 'approval_required', field: 'approvalId', message: `recorded approval is required for incident ${input.incidentId}` } });
    }

    let primary;
    try { primary = dispatchSender.send(input); } catch (error) {
      return Object.freeze({ accepted: false, error: { code: 'dispatch_sender_failure', field: 'sender', message: `dispatch sender failed before transport: ${error?.message ?? String(error)}` } });
    }
    if (primary.accepted) return Object.freeze({ ...primary, route: 'webhook', fallbackAttempted: false });
    if (primary.error?.code !== 'transport_unavailable') return Object.freeze({ ...primary, route: 'webhook', fallbackAttempted: false });
    const webhook = Object.freeze({ failed: true, message: primary.error.message });

    const payload = { ...input, approvalId: input.approvalId, idempotencyKey: key };
    const transportResult = fallbackTransport.send(payload);
    const record = Object.freeze({
      accepted: true,
      route: 'fallback',
      fallbackAttempted: true,
      delivered: false,
      incidentId: input.incidentId,
      approvalId: input.approvalId,
      idempotencyKey: key,
      webhook,
      fallbackResult: transportResult ?? null,
      attemptedAt: input.requestedAt ?? now(),
    });
    fallbacks.set(key, record);
    return record;
  }

  return Object.freeze({ boundary, send, audit: () => Object.freeze([...fallbacks.values()]) });
}
