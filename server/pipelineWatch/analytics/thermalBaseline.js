function mean(matrix) {
  const values = matrix.flat().filter(Number.isFinite);
  if (!values.length) throw new TypeError('thermal matrix has no numeric values');
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function context(sample) {
  const hour = new Date(sample.capturedAt).getUTCHours();
  return { hour, weather: sample.weather ?? 'unknown' };
}

export function createThermalBaseline({ threshold = 5 } = {}) {
  return Object.freeze({
    estimate(samples) {
      if (!Array.isArray(samples) || samples.length === 0) throw new TypeError('thermal baseline requires samples');
      const temperatures = samples.map((sample) => mean(sample.matrix));
      const baseline = temperatures.reduce((sum, value) => sum + value, 0) / temperatures.length;
      return Object.freeze({ baseline, sampleCount: samples.length, context: context(samples[0]) });
    },
    assess(sample, baseline) {
      const temperature = mean(sample.matrix);
      const deviation = temperature - baseline.baseline;
      return Object.freeze({
        temperature,
        deviation,
        flagged: Math.abs(deviation) >= threshold,
        reason: Math.abs(deviation) >= threshold ? 'meaningful_thermal_deviation' : 'within_thermal_baseline',
        context: context(sample),
      });
    },
  });
}
