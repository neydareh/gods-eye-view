function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function createAuditEventStore() {
  const events = [];
  let sequence = 0;
  return Object.freeze({
    append(input) {
      if (!input || typeof input !== 'object')
        throw new TypeError('Audit events must be objects');
      const event = freeze({
        ...structuredClone(input),
        id: input.id ?? `audit-${sequence + 1}`,
        sequence: ++sequence,
      });
      events.push(event);
      return event;
    },
    list() { return Object.freeze(events.slice()); },
  });
}

export function createAuditEventWriter({ store = createAuditEventStore(), clock = () => new Date().toISOString(), actor = 'system' } = {}) {
  return Object.freeze({
    append(input) {
      return store.append({
        actor: input.actor ?? actor,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        incidentId: input.incidentId,
        occurredAt: input.occurredAt ?? clock(),
      });
    },
    events() { return store.list(); },
  });
}
