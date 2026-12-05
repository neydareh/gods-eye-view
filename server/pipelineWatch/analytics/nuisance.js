const NUISANCE_REASONS = Object.freeze({
  animal: 'animal_motion',
  vegetation: 'vegetation_motion',
  rain: 'rain_obscuration',
  headlights: 'headlight_glare',
});

function nuisanceClass(event) {
  const value = event.nuisance ?? event.nuisanceClass ?? event.evidence?.nuisance;
  return typeof value === 'string' ? value.toLowerCase() : null;
}

export function filterNuisanceEvent(event) {
  const kind = nuisanceClass(event);
  if (!kind || !Object.hasOwn(NUISANCE_REASONS, kind)) return { ...event, decision: 'retain', reason: 'no_nuisance' };
  const genuine = event.genuine === true || event.type === 'intrusion' || event.type === 'possible_spill';
  return {
    ...event,
    decision: genuine ? 'downgrade' : 'suppress',
    reason: NUISANCE_REASONS[kind],
  };
}

export const evaluateNuisance = filterNuisanceEvent;
