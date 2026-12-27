const NOTIFY_DECISIONS = Object.freeze(['confirm', 'escalate']);
const DECISION_ALIASES = Object.freeze({ confirmed: 'confirm', escalated: 'escalate' });

function leadIdentity(lead) {
  return String(lead?.id ?? lead?.email ?? lead?.phone ?? lead?.name ?? '').trim();
}

/**
 * Headless response-lead notification boundary. The injected sender receives
 * the complete incident payload and the recorded lead object; it does not
 * open email/SMS connections or claim delivery.
 */
export function createResponseLeadNotifier({ send, now = () => new Date().toISOString() } = {}) {
  if (typeof send !== 'function') throw new TypeError('response-lead notifications require an injected sender');
  const sent = new Map();
  const boundary = Object.freeze({
    transport: 'injected sender only; no email or SMS leaves this process',
    payload: 'the complete incident record is passed unchanged, including source references and evidence ids',
    decisions: 'confirm and escalate notify; acknowledge and dismiss are deliberately excluded',
    vocabulary: 'callers may pass review actions confirm/escalate or resulting states confirmed/escalated; acknowledge, dismiss, and more_review do not notify',
    integration: 'no review path in this repository calls notify yet; the one-send behavior is composed by the caller and covered here',
    idempotency: 'incident id, decision, and response-lead identity form the process-lifetime key; a different lead is a different notification target',
    recipient: 'the assigned response-lead record is used as supplied; no address is invented',
  });

  function notify(incident, decision) {
    const suppliedDecision = String(decision ?? '').trim();
    const action = DECISION_ALIASES[suppliedDecision] ?? suppliedDecision;
    if (!incident?.id) return Object.freeze({ sent: false, reason: 'incident id is required' });
    if (!NOTIFY_DECISIONS.includes(action)) return Object.freeze({ sent: false, reason: `decision ${action || 'not reported'} does not notify` });
    const lead = incident.responseLead ?? incident.assignedResponseLead ?? incident.response?.lead;
    const identity = leadIdentity(lead);
    if (!identity) return Object.freeze({ sent: false, reason: 'no assigned response lead is recorded' });
    const key = `${incident.id}:${action}:${identity}`;
    if (sent.has(key)) return Object.freeze({ sent: false, duplicate: true, key, reason: 'notification already sent for this incident, decision, and lead' });
    const notification = Object.freeze({ key, incidentId: incident.id, decision: action, recipient: lead, payload: incident, sentAt: now() });
    send(notification);
    sent.set(key, notification);
    return Object.freeze({ sent: true, duplicate: false, key, notification });
  }

  return Object.freeze({ boundary, notify, audit: () => Object.freeze([...sent.values()]) });
}

export { NOTIFY_DECISIONS };
