const TYPES = new Set(['oil', 'water']);

function cue(type, score, source, reason, measured, measurement) {
  return Object.freeze({ type, score, source, measured, measurement, reason });
}

function visualCue(observation) {
  const attributes = observation?.attributes ?? {};
  const type = String(attributes.liquidType ?? attributes.material ?? observation?.liquidType ?? '').toLowerCase();
  const score = Number(observation?.confidence);
  if (!TYPES.has(type) || !Number.isFinite(score)) return null;
  return cue(type, Math.max(0, Math.min(1, score)), 'visual observation', `visual evidence supplies an upstream ${type} label with caller confidence ${score}`, false, 'upstream label confidence, not a measurement by this analyzer');
}

function thermalCue(spread) {
  if (!spread || spread.status === 'Unavailable') return null;
  if (spread.status !== 'Possible liquid area') return null;
  const geometry = spread.geometryKind === 'point-observation' || spread.areaSqMeters == null
    ? 'thermal evidence indicates a liquid-like temperature deviation, but its point geometry has no measurable area'
    : 'thermal evidence indicates a liquid-like temperature deviation over a measured footprint';
  return cue(null, null, 'thermal analysis', geometry, true, 'thermal deviation and footprint provenance supplied by liquid spread analysis');
}

export function createLiquidTypeAnalyzer() {
  return Object.freeze({
    analyze({ visualObservation = null, thermal = null } = {}) {
      const cues = [visualCue(visualObservation), thermalCue(thermal)].filter(Boolean);
      if (cues.length === 0) {
        return Object.freeze({ type: 'unknown', score: null, scoreMeaning: 'confidence that the reported liquid type is correct', confidence: 'unavailable', cues: Object.freeze([]), assumptions: Object.freeze([]), reason: 'no usable visual or thermal cue was supplied; liquid type is unknown' });
      }
      const visual = cues.find((item) => item.source === 'visual observation');
      const thermalEvidence = cues.find((item) => item.source === 'thermal analysis');
      if (!visual) {
        return Object.freeze({ type: 'unknown', score: null, scoreMeaning: 'confidence that the reported liquid type is correct', confidence: 'limited', cues: Object.freeze(cues), assumptions: Object.freeze([{ name: 'thermal-only type policy', value: 'unknown', measured: false, reason: 'thermal evidence supports liquid presence but does not distinguish oil from water' }]), reason: `${thermalEvidence.reason}; thermal evidence cannot distinguish oil from water without a visual material cue` });
      }
      const confidence = thermalEvidence ? 'supported' : 'limited';
      const reason = thermalEvidence
        ? `${visual.reason}; ${thermalEvidence.reason}`
        : `${visual.reason}; thermal evidence is absent, so this is a lower-confidence visual-only classification with no numeric discount applied`;
      return Object.freeze({ type: visual.type, score: visual.score, scoreMeaning: 'confidence that the reported liquid type is correct, inherited from the upstream visual label', confidence, cues: Object.freeze(cues), assumptions: Object.freeze([{ name: 'visual-only confidence policy', value: 'no numeric discount', measured: false, reason: 'the analyzer preserves upstream label confidence and marks the result limited instead of inventing a discount factor' }]), reason });
    },
  });
}

