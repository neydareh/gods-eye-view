const defaultEvents = [];

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function createAuditEventWriter({ clock = () => new Date().toISOString(), actor = 'system' } = {}) {
  const events = [];
  return Object.freeze({
    append(input) {
      const event = freeze({
        id: input.id ?? `audit-${events.length + 1}`,
        sequence: events.length + 1,
        actor: input.actor ?? actor,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        incidentId: input.incidentId,
        occurredAt: input.occurredAt ?? clock(),
      });
      events.push(event);
      return event;
    },
    events() { return Object.freeze(events.slice()); },
  });
}

export const defaultAuditEventWriter = createAuditEventWriter();
