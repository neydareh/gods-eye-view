/**
 * Reviewable policy table for environmental confidence weighting.
 * Multipliers compose multiplicatively when more than one condition applies.
 */
export const CONFIDENCE_POLICY = Object.freeze({
  rain: Object.freeze({ multiplier: 0.7, measured: false, reason: 'rain reduces visual interpretability' }),
  fog: Object.freeze({ multiplier: 0.8, measured: false, reason: 'fog obscures visual detail' }),
  dawn: Object.freeze({ hoursUtc: Object.freeze([5, 7]), multiplier: 0.85, measured: false, reason: 'chosen UTC dawn hours reduce visual contrast; they are not measured sunrise times' }),
  dusk: Object.freeze({ hoursUtc: Object.freeze([18, 20]), multiplier: 0.85, measured: false, reason: 'chosen UTC dusk hours reduce visual contrast; they are not measured sunset times' }),
});

function hourFrom(context) {
  if (Number.isFinite(context?.hour)) return context.hour;
  const value = context?.capturedAt ?? context?.timestamp;
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.getUTCHours() : null;
}

function conditionsFor(context) {
  if (!context || typeof context !== 'object') return { conditions: [], unknownWeather: null };
  const conditions = [];
  const weather = typeof context.weather === 'string' ? context.weather.toLowerCase() : null;
  const unknownWeather = weather && !['rain', 'fog', 'clear', 'overcast', 'snow'].includes(weather) ? weather : null;
  if (weather === 'rain' || context.rain === true) conditions.push('rain');
  if (weather === 'fog' || context.fog === true) conditions.push('fog');
  const hour = hourFrom(context);
  if (hour !== null && hour >= CONFIDENCE_POLICY.dawn.hoursUtc[0] && hour < CONFIDENCE_POLICY.dawn.hoursUtc[1]) conditions.push('dawn');
  if (hour !== null && hour >= CONFIDENCE_POLICY.dusk.hoursUtc[0] && hour < CONFIDENCE_POLICY.dusk.hoursUtc[1]) conditions.push('dusk');
  return { conditions, unknownWeather };
}

export function createConfidenceWeighter({ policy = CONFIDENCE_POLICY } = {}) {
  return Object.freeze({
    policy,
    weigh({ confidence, context } = {}) {
      const baseline = Number(confidence);
      if (!Number.isFinite(baseline)) {
        return Object.freeze({ confidence: null, confidenceMeaning: 'confidence of the detection or classification supplied by the caller', applied: false, conditions: Object.freeze([]), assumptions: Object.freeze([]), reason: 'no numeric confidence was supplied; no weighting was applied' });
      }
      const bounded = Math.max(0, Math.min(1, baseline));
      const { conditions, unknownWeather } = conditionsFor(context);
      if (!context || conditions.length === 0) {
        return Object.freeze({ confidence: bounded, baselineConfidence: bounded, confidenceMeaning: 'confidence of the detection or classification, not an incident verdict', applied: false, conditions: Object.freeze([]), assumptions: Object.freeze([]), unrecognisedWeather: unknownWeather, reason: !context ? 'weather/time context is absent; no weighting was applied' : unknownWeather ? `weather value '${unknownWeather}' is unrecognised; no weighting was applied` : 'weather/time context supplied no rain, fog, dawn, or dusk condition; no weighting was applied' });
      }
      const multiplier = conditions.reduce((value, condition) => value * policy[condition].multiplier, 1);
      const adjusted = Math.max(0, Math.min(1, bounded * multiplier));
      return Object.freeze({
        confidence: adjusted,
        baselineConfidence: bounded,
        confidenceMeaning: 'confidence of the detection or classification, not an incident verdict',
        applied: true,
        conditions: Object.freeze(conditions),
        unrecognisedWeather: unknownWeather,
        multiplier,
        assumptions: Object.freeze([{ name: 'environmental confidence policy', value: 'multipliers compose multiplicatively', measured: false, reason: 'rain, fog, dawn, and dusk are policy weights supplied by this analyzer' }, ...conditions.map((condition) => ({ name: `${condition} policy`, value: policy[condition].multiplier ?? policy[condition].hoursUtc, measured: policy[condition].measured === true, reason: policy[condition].reason }))]),
        reasons: Object.freeze(conditions.map((condition) => policy[condition].reason)),
        reason: `confidence reduced by ${conditions.join(' and ')} according to the named policy table${unknownWeather ? `; weather value '${unknownWeather}' was unrecognised` : ''}; result is bounded to 0..1`,
      });
    },
  });
}
