const DEFAULT_REPEATED_WINDOW_MS = 60_000;

function freeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freeze(child);
  return Object.freeze(value);
}

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, clone(child)]));
}

function firstTime(context) {
  const value = context?.timeWindow?.start ?? context?.observedAt ?? context?.capturedAt ?? context?.timestamp;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time : null;
}

function callbackKeys(context) {
  const keys = [context?.providerEventId, context?.providerId, context?.callbackId, context?.eventId].filter(Boolean).map(String);
  for (const participant of context?.participants ?? []) {
    for (const key of [participant.providerEventId, participant.providerId, participant.callbackId, participant.eventId]) if (key) keys.push(String(key));
  }
  return [...new Set(keys)];
}

function contentKey(context) {
  if (context?.contentKey || context?.contentHash || context?.evidenceKey) return String(context.contentKey ?? context.contentHash ?? context.evidenceKey);
  const evidence = context?.evidenceIds ?? context?.evidenceReferences;
  if (Array.isArray(evidence) && evidence.length) return evidence.map((item) => typeof item === 'string' ? item : item.id).filter(Boolean).sort().join('|');
  return null;
}

function signature(context) {
  const key = contentKey(context);
  if (!key || !context?.pipelineId || !context?.segmentId) return null;
  const sources = [...new Set(context.sources ?? context.participants?.map((item) => item.sourceKind) ?? [])].sort().join(',');
  return `${context.pipelineId}|${context.segmentId}|${sources}|${key}`;
}

function basisFor(context) {
  return context?.crossSourceBasis === 'partial-inferred' || context?.confidence === 'cross-source-partial' ? 'partial-inferred' : context?.crossSourceBasis ?? 'declared';
}

export function createIncidentDeduper({ repeatedWindowMs = DEFAULT_REPEATED_WINDOW_MS } = {}) {
  if (!Number.isFinite(repeatedWindowMs) || repeatedWindowMs <= 0) throw new TypeError('dedupe repeatedWindowMs must be positive');
  return Object.freeze({
    repeatedWindowMs,
    dedupe({ contexts = [], existingIncidents = [] } = {}) {
      if (!Array.isArray(contexts) || !Array.isArray(existingIncidents)) throw new TypeError('dedupe contexts and existingIncidents must be arrays');
      const ordered = contexts.map((context, index) => ({ context, index, time: firstTime(context) })).sort((left, right) => (left.time?.getTime() ?? Infinity) - (right.time?.getTime() ?? Infinity) || left.index - right.index);
      const records = existingIncidents.map((sourceIncident) => {
        const incident = clone(sourceIncident);
        const context = incident.context ?? incident;
        const keys = new Set([...(incident.providerEventIds ?? incident.providerIds ?? []), ...callbackKeys(context)]);
        return { incident, keys, signature: incident.signature ?? signature(context), time: firstTime(context) ?? (incident.time ? new Date(incident.time) : null) };
      });
      const decisions = [];
      for (const { context } of ordered) {
        const keys = callbackKeys(context);
        const sig = signature(context);
        const time = firstTime(context);
        const callbackMatch = records.find((record) => keys.some((key) => record.keys.has(key)));
        const repeatedMatch = callbackMatch ?? records.find((record) => sig && record.signature === sig && time && record.time && Math.abs(time - record.time) <= repeatedWindowMs);
        if (repeatedMatch) {
          const previousBasis = basisFor(repeatedMatch.incident.context ?? repeatedMatch.incident);
          const currentBasis = basisFor(context);
          const mergedBasis = previousBasis === 'partial-inferred' || currentBasis === 'partial-inferred' ? 'partial-inferred' : 'declared';
          repeatedMatch.keys = new Set([...repeatedMatch.keys, ...keys]);
          repeatedMatch.incident = {
            ...repeatedMatch.incident,
            context: { ...(repeatedMatch.incident.context ?? {}), crossSourceBasis: mergedBasis },
            providerEventIds: [...repeatedMatch.keys],
          };
          decisions.push({ inputId: context.id ?? null, action: 'merge', incidentId: repeatedMatch.incident.id, duplicateType: callbackMatch ? 'duplicate-callback' : 'repeated-observation', rule: callbackMatch ? 'same provider event identity' : `same pipeline, segment, content key, and observation time within ${repeatedWindowMs} ms`, crossSourceBasis: mergedBasis });
          continue;
        }
        const incident = { id: `incident-${context.id ?? decisions.length + 1}`, context: { ...context }, providerEventIds: keys, signature: sig, time: time?.toISOString() ?? null };
        records.push({ incident, keys: new Set(keys), signature: sig, time });
        decisions.push({ inputId: context.id ?? null, action: 'new', incidentId: incident.id, duplicateType: null, rule: 'no provider identity or physical-evidence match within the repeated-observation window', crossSourceBasis: basisFor(context) });
      }
      return freeze({ decisions, incidents: records.map((record) => record.incident), repeatedWindowMs, reason: 'provider identities collapse duplicate callbacks; content and time collapse repeated physical observations; unmatched inputs remain separate' });
    },
  });
}

export { DEFAULT_REPEATED_WINDOW_MS };
