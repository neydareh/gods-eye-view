const TYPES = new Set(['oil', 'water']);

function cue(type, score, source, reason, measured = true) {
  return Object.freeze({ type, score, source, measured, reason });
}

function visualCue(observation) {
  const attributes = observation?.attributes ?? {};
  const type = String(attributes.liquidType ?? attributes.material ?? observation?.liquidType ?? '').toLowerCase();
  const score = Number(observation?.confidence);
  if (!TYPES.has(type) || !Number.isFinite(score)) return null;
  return cue(type, Math.max(0, Math.min(1, score)), 'visual observation', `visual evidence labels the liquid as ${type} with confidence ${score}`, true);
}

function thermalCue(spread) {
  if (!spread || spread.status === 'Unavailable') return null;
  if (spread.status !== 'Possible liquid area') return null;
  const geometry = spread.geometryKind === 'point-observation' || spread.areaSqMeters == null
    ? 'thermal evidence indicates a liquid-like temperature deviation, but its point geometry has no measurable area'
    : 'thermal evidence indicates a liquid-like temperature deviation over a measured footprint';
  return cue(null, 0.5, 'thermal analysis', geometry, true);
}

export function createLiquidTypeAnalyzer() {
  return Object.freeze({
    analyze({ visualObservation = null, thermal = null } = {}) {
      const cues = [visualCue(visualObservation), thermalCue(thermal)].filter(Boolean);
      if (cues.length === 0) {
        return Object.freeze({ type: 'unknown', score: null, confidence: 'unavailable', cues: Object.freeze([]), reason: 'no usable visual or thermal cue was supplied; liquid type is unknown' });
      }
      const visual = cues.find((item) => item.source === 'visual observation');
      const thermalEvidence = cues.find((item) => item.source === 'thermal analysis');
      if (!visual) {
        return Object.freeze({ type: 'unknown', score: thermalEvidence.score, confidence: 'limited', cues: Object.freeze(cues), reason: `${thermalEvidence.reason}; thermal evidence cannot distinguish oil from water without a visual material cue` });
      }
      const score = thermalEvidence ? Math.min(1, (visual.score + thermalEvidence.score) / 2) : visual.score * 0.7;
      const confidence = thermalEvidence ? 'supported' : 'limited';
      const reason = thermalEvidence
        ? `${visual.reason}; ${thermalEvidence.reason}`
        : `${visual.reason}; thermal evidence is absent, so this is a lower-confidence visual-only classification`;
      return Object.freeze({ type: visual.type, score, confidence, cues: Object.freeze(cues), reason });
    },
  });
}

