const SOURCE_KINDS = new Set(['camera', 'thermal', 'scada', 'drone']);
const DEFAULT_WINDOW_MS = 60_000;

function canonicalState(observation, kind) {
  const raw = observation?.state ?? observation?.status ?? observation?.attributes?.state ?? observation?.attributes?.status ?? null;
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ') : '';
  if (kind === 'thermal') {
    if (['possible liquid area', 'liquid like area', 'liquid detected', 'liquid area detected'].includes(normalized)) return { raw, value: 'liquid-like-area', recognized: true };
    return { raw, value: null, recognized: false };
  }
  if (kind === 'scada') {
    if (['normal', 'nominal', 'ok', 'pressure normal'].includes(normalized)) return { raw, value: 'normal-pressure', recognized: true };
    if (['alarm', 'pressure alarm', 'high pressure', 'low pressure'].includes(normalized)) return { raw, value: 'pressure-alarm', recognized: true };
    return { raw, value: null, recognized: false };
  }
  return { raw, value: null, recognized: raw === null };
}

function freeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freeze(child);
  return Object.freeze(value);
}

function classifySource(observation) {
  if (observation?.source?.kind) return { kind: observation.source.kind, declared: true };
  if (observation?.sourceKind || observation?.kind) {
    return { kind: observation.sourceKind ?? observation.kind, declared: true };
  }
  if (typeof observation?.source === 'string' && /scada/i.test(observation.source)) return { kind: 'scada', declared: false };
  if (observation?.missionId || (observation?.incidentId && observation?.state)) return { kind: 'drone', declared: false };
  if (observation?.status === 'Possible liquid area' || observation?.geometryKind || observation?.matrix) return { kind: 'thermal', declared: false };
  if (observation?.attributes?.liquidType || observation?.attributes?.material || observation?.liquidType) return { kind: 'camera', declared: false };
  return { kind: null, declared: false };
}

function sourceKind(observation) {
  return classifySource(observation).kind;
}

function sourceId(observation) {
  return observation?.source?.sourceId ?? observation?.sourceId ?? observation?.source ?? null;
}

function observedAt(observation) {
  const value = observation?.capturedAt ?? observation?.sourceTimestamp ?? observation?.occurredAt ?? observation?.timestamp;
  const time = new Date(value);
  return Number.isFinite(time.getTime()) ? time : null;
}

function measuresFor(kind, observation) {
  if (kind === 'camera') return 'visual label and caller confidence';
  if (kind === 'thermal') return observation?.liquidSpread?.geometryKind === 'point-observation'
    ? 'thermal deviation at a point; liquid area unavailable'
    : 'thermal deviation and supplied liquid-area geometry';
  if (kind === 'scada') return `SCADA ${observation?.tagId ?? 'tag'} state, value, and quality`;
  if (kind === 'drone') return 'mission state, telemetry, and media reference';
  return 'source observation';
}

function participantFor(observation, time) {
  const classification = classifySource(observation);
  const kind = classification.kind;
  const analysis = observation?.liquidTypeResult ?? observation?.analysis ?? {};
  const spread = observation?.liquidSpread ?? observation?.spread ?? {};
  return {
    observationId: observation.id ?? null,
    sourceKind: kind,
    sourceId: sourceId(observation),
    pipelineId: observation.pipelineId ?? null,
    segmentId: observation.segmentId ?? null,
    observedAt: time.toISOString(),
    measures: measuresFor(kind, observation),
    confidence: observation.confidence ?? analysis.score ?? null,
    scoreMeaning: analysis.scoreMeaning ?? observation.scoreMeaning ?? null,
    geometryKind: spread.geometryKind ?? observation.geometryKind ?? observation.geometry?.type ?? null,
    state: observation.state ?? observation.attributes?.state ?? null,
    stateInterpretation: canonicalState(observation, kind),
    provenance: {
      ...(observation.provenance && typeof observation.provenance === 'object' ? observation.provenance : {}),
      sourceKind: {
        value: kind,
        origin: classification.declared ? 'declared' : 'inferred from payload shape',
      },
    },
  };
}

function conflictFor(participants, observations) {
  const thermal = observations.find((item) => sourceKind(item) === 'thermal');
  const scada = observations.find((item) => sourceKind(item) === 'scada');
  if (!thermal || !scada) return [];
  const thermalState = canonicalState(thermal, 'thermal');
  const scadaState = canonicalState(scada, 'scada');
  if (!thermalState.recognized || !scadaState.recognized) return [{
    kind: 'evidence-unresolved',
    sources: ['scada', 'thermal'],
    reason: 'thermal or SCADA state is unrecognised; disagreement cannot be resolved from the supplied vocabulary',
    participants: participants.filter((item) => item.sourceKind === 'scada' || item.sourceKind === 'thermal').map((item) => item.observationId),
  }];
  if (thermalState.value !== 'liquid-like-area' || scadaState.value !== 'normal-pressure') return [];
  return [{
    kind: 'evidence-disagreement',
    sources: ['scada', 'thermal'],
    reason: 'SCADA reports normal pressure while thermal evidence reports a liquid-like area; the disagreement is preserved rather than averaged',
    participants: participants.filter((item) => item.sourceKind === 'scada' || item.sourceKind === 'thermal').map((item) => item.observationId),
  }];
}

function contextFor(items, windowMs) {
  const ordered = items.slice().sort((a, b) => a.time - b.time);
  const first = ordered[0];
  const last = ordered.at(-1);
  const participants = ordered.map((item) => participantFor(item.observation, item.time));
  const incidentRef = ordered.find((item) => item.observation.incidentId)?.observation.incidentId ?? null;
  const sources = [...new Set(participants.map((item) => item.sourceKind))];
  const inferred = participants.filter((item) => item.provenance.sourceKind.origin !== 'declared').map((item) => item.sourceKind);
  const crossSource = sources.length > 1;
  const contextId = `incident-context-${first.observation.pipelineId}-${first.observation.segmentId}-${first.time.toISOString()}`;
  return freeze({
    id: contextId,
    incidentId: incidentRef,
    pipelineId: first.observation.pipelineId ?? null,
    segmentId: first.observation.segmentId ?? null,
    timeWindow: Object.freeze({ start: first.time.toISOString(), end: last.time.toISOString(), windowMs }),
    relation: 'same pipeline and segment with observation times within the configured window; an explicit incident reference is retained but never replaces segment identity',
    sources: Object.freeze(sources),
    confidence: sources.length === 1 ? 'single-source' : inferred.length ? 'cross-source-partial' : 'cross-source',
    crossSourceBasis: sources.length === 1 ? 'single-source' : inferred.length ? 'partial-inferred' : 'declared',
    inferredSourceKinds: Object.freeze(inferred),
    confidenceReason: crossSource && inferred.length
      ? 'cross-source context includes a source kind inferred from payload shape; confidence is partial rather than fully declared'
      : null,
    participants: Object.freeze(participants),
    conflicts: Object.freeze(conflictFor(participants, ordered.map((item) => item.observation))),
    reason: sources.length === 1
      ? `one ${sources[0]} source is present; no second source was fabricated`
      : `${sources.join(', ')} observations share segment ${first.observation.segmentId} within ${windowMs} ms`,
  });
}

export function createCorrelationAnalyzer({ windowMs = DEFAULT_WINDOW_MS } = {}) {
  if (!Number.isFinite(windowMs) || windowMs <= 0) throw new TypeError('correlation windowMs must be positive');
  return Object.freeze({
    windowMs,
    analyze({ observations = [] } = {}) {
      if (!Array.isArray(observations)) throw new TypeError('correlation observations must be an array');
      const valid = observations
        .map((observation) => ({ observation, kind: sourceKind(observation), time: observedAt(observation) }))
        .filter((item) => SOURCE_KINDS.has(item.kind) && item.time && item.observation?.pipelineId && item.observation?.segmentId);
      valid.sort((a, b) => a.time - b.time);
      const groups = new Map();
      for (const item of valid) {
        const key = `${item.observation.pipelineId}:${item.observation.segmentId}`;
        const contexts = groups.get(key) ?? [];
        let group = contexts.find((candidate) => item.time - candidate[0].time <= windowMs);
        if (!group) { group = []; contexts.push(group); }
        group.push(item);
        groups.set(key, contexts);
      }
      const contexts = [...groups.values()].flat().map((group) => contextFor(group, windowMs));
      return freeze({
        contexts: Object.freeze(contexts),
        windowMs,
        rule: `same pipeline and segment plus a ${windowMs} ms observation window; explicit incident references are retained as provenance`,
        ignoredCount: observations.length - valid.length,
        reason: contexts.length === 0
          ? 'no valid camera, thermal, SCADA, or drone observations were supplied; no incident context was fabricated'
          : `${contexts.length} incident context${contexts.length === 1 ? '' : 's'} correlated from supplied observations`,
      });
    },
  });
}

export { DEFAULT_WINDOW_MS };
