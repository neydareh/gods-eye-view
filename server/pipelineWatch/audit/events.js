function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function createAuditEventStore() {
  const events = [];
  return Object.freeze({
    append(event) { events.push(event); return event; },
    list() { return Object.freeze(events.slice()); },
  });
}

export function createAuditEventWriter({ store = createAuditEventStore(), clock = () => new Date().toISOString(), actor = 'system' } = {}) {
  let sequence = 0;
  return Object.freeze({
    append(input) {
      const event = freeze({
        id: input.id ?? `audit-${sequence + 1}`,
        sequence: ++sequence,
        actor: input.actor ?? actor,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        incidentId: input.incidentId,
        occurredAt: input.occurredAt ?? clock(),
      });
      return store.append(event);
    },
    events() { return store.list(); },
  });
}
