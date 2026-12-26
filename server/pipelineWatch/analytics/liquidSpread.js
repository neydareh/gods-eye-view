import { createThermalBaseline } from './thermalBaseline.js';

function pointGeometry(location) {
  if (!Number.isFinite(location?.lon) || !Number.isFinite(location?.lat)) return null;
  return { type: 'Point', coordinates: [location.lon, location.lat] };
}

function geometryFor(observation) {
  const geometry = observation?.geometry ?? observation?.footprint;
  if (geometry?.type && Array.isArray(geometry.coordinates)) return { geometry, kind: 'observation-footprint', assumed: false };
  const point = pointGeometry(observation?.location);
  if (point) return { geometry: point, kind: 'point-observation', assumed: false };
  return { geometry: null, kind: 'unavailable', assumed: false };
}

function polygonAreaSqMeters(geometry) {
  if (geometry?.type !== 'Polygon' || !Array.isArray(geometry.coordinates?.[0])) return null;
  const ring = geometry.coordinates[0];
  if (ring.length < 4) return null;
  const lat = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
  const scaleX = 111_320 * Math.cos((lat * Math.PI) / 180);
  const scaleY = 110_540;
  let sum = 0;
  for (let index = 0; index < ring.length - 1; index++) {
    const [x1, y1] = ring[index]; const [x2, y2] = ring[index + 1];
    sum += (x1 * scaleX) * (y2 * scaleY) - (x2 * scaleX) * (y1 * scaleY);
  }
  return Math.abs(sum) / 2;
}

export function createLiquidSpreadAnalyzer({ baseline = createThermalBaseline() } = {}) {
  return Object.freeze({
    analyze({ thermalSamples = [], liquidObservations = [], baselineSamples = thermalSamples.slice(0, 1), previous = null } = {}) {
      if (!Array.isArray(thermalSamples) || thermalSamples.length === 0) {
        return Object.freeze({ status: 'Unavailable', reason: 'no thermal data was supplied; no liquid area can be established', geometry: null, baseline: null, spread: null, assumptions: [] });
      }
      if (!Array.isArray(baselineSamples) || baselineSamples.length === 0) throw new TypeError('liquid baseline requires thermal samples');
      const baselineResult = baseline.estimate(baselineSamples);
      const baselineSource = baselineSamples.length === 1 && baselineSamples[0] === thermalSamples[0]
        ? 'earliest sample in this batch; not an independently established historical baseline'
        : 'explicit baseline sample set supplied by the caller';
      const assessments = thermalSamples.map((sample) => ({ sampleId: sample.id, capturedAt: sample.capturedAt, ...baseline.assess(sample, baselineResult) }));
      const current = assessments.at(-1);
      const observation = liquidObservations.find((candidate) => candidate.capturedAt === current.capturedAt) ?? liquidObservations.at(-1);
      const geometry = geometryFor(observation);
      const areaSqMeters = polygonAreaSqMeters(geometry.geometry);
      const previousArea = previous?.geometry ? polygonAreaSqMeters(previous.geometry) : null;
      const spread = areaSqMeters != null && previousArea != null
        ? Object.freeze({ previousAreaSqMeters: previousArea, currentAreaSqMeters: areaSqMeters, growthSqMeters: areaSqMeters - previousArea, growthPercent: previousArea === 0 ? null : ((areaSqMeters - previousArea) / previousArea) * 100, units: 'square meters and percent' })
        : Object.freeze({ status: 'Unavailable', reason: 'spread needs measured polygon footprints at two timestamps', units: 'square meters and percent' });
      const geometryReason = areaSqMeters == null
        ? (geometry.kind === 'point-observation'
          ? 'the source supplies a point observation, not a footprint polygon, so liquid area is unavailable'
          : 'the source supplies an observation footprint without polygon area, so liquid area is unavailable')
        : 'liquid area uses the supplied observation-footprint polygon';
      return Object.freeze({ status: current.flagged ? 'Possible liquid area' : 'Baseline', reason: `${current.flagged ? 'thermal deviation exceeds the baseline threshold' : 'thermal sample is within the established baseline'}; ${geometryReason}`, geometry: geometry.geometry, geometryKind: geometry.kind, geometryAssumed: geometry.assumed, areaSqMeters, baseline: Object.freeze({ temperatureCelsius: baselineResult.baseline, sampleCount: baselineResult.sampleCount, source: baselineSource, context: baselineResult.context }), current: Object.freeze(current), spread, assumptions: Object.freeze([{ name: 'sampling interval', value: null, appliesTo: 'this result', assumed: true, reason: 'the source does not provide a detection cadence; spread is only calculated when two measured footprints are supplied' }]) });
    },
  });
}

export { polygonAreaSqMeters };
