export const SEVERITY_POLICY = Object.freeze({
  points: Object.freeze({ disagreement: 5, unresolved: 4, highSegmentRisk: 3, multiSource: 2, thermalLiquid: 1, scadaAlarm: 2 }),
  thresholds: Object.freeze({ low: 0, medium: 1, high: 3, critical: 5 }),
  actions: Object.freeze({ low: 'continue monitoring', medium: 'review correlated evidence', high: 'prioritise operator review', critical: 'escalate for immediate operator review' }),
  measured: false,
});

function freeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) freeze(child);
  return Object.freeze(value);
}

function canonicalSignals(context, policy) {
  const participants = [...(context?.participants ?? [])].sort((left, right) => String(left.observationId ?? '').localeCompare(String(right.observationId ?? '')));
  const states = participants.map((participant) => participant.stateInterpretation?.value ?? participant.state ?? '').map((state) => String(state).toLowerCase());
  const hasThermalLiquid = states.includes('liquid-like-area') || participants.some((participant) => /liquid-like|possible liquid/i.test(String(participant.state ?? '')));
  const hasScadaAlarm = states.includes('pressure-alarm') || participants.some((participant) => /alarm/i.test(String(participant.state ?? '')) && participant.sourceKind === 'scada');
  const disagreement = (context?.conflicts ?? []).some((conflict) => conflict.kind === 'evidence-disagreement');
  const unresolved = (context?.conflicts ?? []).some((conflict) => conflict.kind === 'evidence-unresolved');
  const risk = String(context?.segmentRisk ?? context?.risk ?? '').toLowerCase();
  const signals = [];
  if (disagreement) signals.push({ name: 'evidence disagreement', points: policy.points.disagreement, reason: 'SCADA and thermal evidence disagree; the signal is preserved rather than averaged' });
  if (unresolved) signals.push({ name: 'evidence unresolved', points: policy.points.unresolved, reason: 'source states could not be interpreted; the unresolved evidence is not treated as agreement' });
  if (risk === 'high' || risk === 'critical') signals.push({ name: 'high segment risk', points: policy.points.highSegmentRisk, reason: `segment risk is ${risk}` });
  if ((context?.sources ?? []).length > 1) signals.push({ name: 'multiple sources', points: policy.points.multiSource, reason: 'more than one source contributes to the context' });
  if (hasThermalLiquid) signals.push({ name: 'thermal liquid-like state', points: policy.points.thermalLiquid, reason: 'thermal evidence reports a liquid-like state' });
  if (hasScadaAlarm) signals.push({ name: 'SCADA pressure alarm', points: policy.points.scadaAlarm, reason: 'SCADA reports an alarm state' });
  return { participants, signals };
}

export function createSeverityAnalyzer({ policy = SEVERITY_POLICY } = {}) {
  return Object.freeze({
    policy,
    assess({ context } = {}) {
      if (!context || typeof context !== 'object') throw new TypeError('severity context must be an object');
      const { participants, signals } = canonicalSignals(context, policy);
      const points = signals.reduce((sum, signal) => sum + signal.points, 0);
      const severity = points >= policy.thresholds.critical ? 'critical' : points >= policy.thresholds.high ? 'high' : points >= policy.thresholds.medium ? 'medium' : 'low';
      return freeze({ severity, recommendedAction: policy.actions[severity], points, confidenceMeaning: 'severity is an incident-priority policy result; detection/type confidence is not treated as an incident verdict', inputs: { contextId: context.id ?? null, sources: [...(context.sources ?? [])].sort(), participantIds: participants.map((participant) => participant.observationId), conflicts: context.conflicts ?? [], segmentRisk: context.segmentRisk ?? context.risk ?? null }, matchedRules: signals, rule: `${severity} at policy threshold ${policy.thresholds[severity]} points; policy thresholds and points are chosen, unmeasured values`, deterministicOrder: 'participants are sorted by observationId; no clock or input order affects the result', reason: signals.length ? signals.map((signal) => signal.reason).join('; ') : 'no severity signals were present; low is the policy floor' });
    },
  });
}
