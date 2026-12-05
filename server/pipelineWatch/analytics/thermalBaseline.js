function mean(matrix) {
  const values = matrix.flat().filter(Number.isFinite);
  if (!values.length) throw new TypeError('thermal matrix has no numeric values');
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function context(sample) {
  const hour = new Date(sample.capturedAt).getUTCHours();
  return { hour, weather: sample.weather ?? 'unknown' };
}

function contextKey(sceneContext) {
  return `${sceneContext.hour}|${sceneContext.weather}`;
}

function contextualAdjustment(sceneContext) {
  const weatherAdjustment = {
    clear: 0,
    overcast: -1,
    rain: -2,
    snow: -3,
    unknown: 0,
  }[sceneContext.weather] ?? 0;
  const hourAdjustment = Math.cos(((sceneContext.hour - 14) * Math.PI) / 12);
  return weatherAdjustment + hourAdjustment;
}

export function createThermalBaseline({ threshold = 5 } = {}) {
  return Object.freeze({
    estimate(samples) {
      if (!Array.isArray(samples) || samples.length === 0) throw new TypeError('thermal baseline requires samples');
      const buckets = new Map();
      for (const sample of samples) {
        const sceneContext = context(sample);
        const key = contextKey(sceneContext);
        const bucket = buckets.get(key) ?? { context: sceneContext, values: [] };
        bucket.values.push(mean(sample.matrix));
        buckets.set(key, bucket);
      }
      const baselines = Object.fromEntries([...buckets].map(([key, bucket]) => [
        key,
        Object.freeze({
          baseline: bucket.values.reduce((sum, value) => sum + value, 0) / bucket.values.length + contextualAdjustment(bucket.context),
          sampleCount: bucket.values.length,
          context: bucket.context,
        }),
      ]));
      const firstContext = context(samples[0]);
      const selected = baselines[contextKey(firstContext)];
      return Object.freeze({ ...selected, baselines: Object.freeze(baselines) });
    },
    assess(sample, baseline) {
      const temperature = mean(sample.matrix);
      const sceneContext = context(sample);
      const matching = baseline.baselines?.[contextKey(sceneContext)] ?? baseline;
      const deviation = temperature - matching.baseline;
      return Object.freeze({
        temperature,
        deviation,
        flagged: Math.abs(deviation) >= threshold,
        reason: Math.abs(deviation) >= threshold ? 'meaningful_thermal_deviation' : 'within_thermal_baseline',
        context: sceneContext,
        baseline: matching.baseline,
      });
    },
  });
}
