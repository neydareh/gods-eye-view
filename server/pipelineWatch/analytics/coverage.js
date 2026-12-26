const EARTH_RADIUS_METERS = 6_371_000;
const DEFAULT_REACH_METERS = 500;
const DEFAULT_FIELD_OF_VIEW_DEGREES = 90;
export const COVERAGE_STATES = Object.freeze([
  'Covered',
  'Limited',
  'Partial',
  'Uncovered',
  'Unavailable',
]);
export const COVERAGE_GAP_TYPES = Object.freeze([
  'configuration-fix',
  'new-camera-needed',
]);

function coordinatesFor(geometry) {
  const value = geometry?.type === 'Feature' ? geometry.geometry : geometry;
  if (value?.type === 'LineString') return [value.coordinates];
  if (value?.type === 'MultiLineString') return value.coordinates;
  return [];
}

function pointFor(value) {
  if (Array.isArray(value) && value.length >= 2)
    return [Number(value[0]), Number(value[1])];
  if (
    value &&
    Number.isFinite(value.longitude) &&
    Number.isFinite(value.latitude)
  ) {
    return [value.longitude, value.latitude];
  }
  if (value && Number.isFinite(value.lon) && Number.isFinite(value.lat))
    return [value.lon, value.lat];
  return null;
}

function cameraPoint(camera) {
  return pointFor(
    camera.position ??
      camera.location ??
      camera.coordinates ??
      camera.metadata?.location,
  );
}

function distanceMeters(left, right) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeOne = toRadians(left[1]);
  const latitudeTwo = toRadians(right[1]);
  const latitudeDelta = toRadians(right[1] - left[1]);
  const longitudeDelta = toRadians(right[0] - left[0]);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(latitudeOne) *
      Math.cos(latitudeTwo) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function bearingDegrees(from, to) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const toDegrees = (radians) => (radians * 180) / Math.PI;
  const latitudeOne = toRadians(from[1]);
  const latitudeTwo = toRadians(to[1]);
  const longitudeDelta = toRadians(to[0] - from[0]);
  const y = Math.sin(longitudeDelta) * Math.cos(latitudeTwo);
  const x =
    Math.cos(latitudeOne) * Math.sin(latitudeTwo) -
    Math.sin(latitudeOne) * Math.cos(latitudeTwo) * Math.cos(longitudeDelta);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function angularDifference(left, right) {
  return Math.abs(((left - right + 540) % 360) - 180);
}

function samplesFor(geometry) {
  return coordinatesFor(geometry).flatMap((line) =>
    line.flatMap((point, index) => {
      if (index === line.length - 1) return [point];
      const next = line[index + 1];
      return [point, [(point[0] + next[0]) / 2, (point[1] + next[1]) / 2]];
    }),
  );
}

function readinessFor(camera, readinessById) {
  return readinessById.get(camera.id) ?? camera.readiness ?? null;
}

function coverageCapability(camera, options) {
  const point = cameraPoint(camera);
  const reachMeters = Number(
    camera.reachMeters ?? camera.geometry?.reachMeters ?? options.reachMeters,
  );
  const fieldOfViewDegrees = Number(
    camera.fieldOfViewDegrees ??
      camera.geometry?.fieldOfViewDegrees ??
      options.fieldOfViewDegrees,
  );
  const heading = Number(
    camera.heading ?? camera.bearing ?? camera.orientation?.heading,
  );
  return {
    point,
    reachMeters,
    fieldOfViewDegrees,
    heading: Number.isFinite(heading) ? heading : null,
    usableGeometry:
      point !== null && Number.isFinite(reachMeters) && reachMeters > 0,
  };
}

function sees(camera, capability, point) {
  if (!capability.usableGeometry) return false;
  if (distanceMeters(capability.point, point) > capability.reachMeters)
    return false;
  if (capability.heading === null) return true;
  return (
    angularDifference(
      bearingDegrees(capability.point, point),
      capability.heading,
    ) <=
    capability.fieldOfViewDegrees / 2
  );
}

function freezeResult(result) {
  return Object.freeze({
    ...result,
    coveredBy: Object.freeze(result.coveredBy),
    reasons: Object.freeze(result.reasons),
    gaps: Object.freeze(result.gaps),
  });
}

function analyzeSegment(segment, cameras, readinessById, options) {
  const linkedCameras = cameras.filter(
    (camera) =>
      camera.segmentId === segment.id ||
      (Array.isArray(camera.segmentIds) &&
        camera.segmentIds.includes(segment.id)) ||
      (Array.isArray(segment.cameraIds) &&
        segment.cameraIds.includes(camera.id)),
  );
  const samples = samplesFor(segment.geometry);
  const readiness = linkedCameras.map((camera) => ({
    camera,
    score: readinessFor(camera, readinessById),
    capability: coverageCapability(camera, options),
  }));
  const visible = samples.map((point) =>
    readiness.filter(({ camera, capability }) =>
      sees(camera, capability, point),
    ),
  );
  const coveredSamples = visible.filter((camerasAtPoint) =>
    camerasAtPoint.some(({ score }) => score?.status === 'Ready'),
  );
  const limitedSamples = visible.filter((camerasAtPoint) =>
    camerasAtPoint.some(({ score }) => score?.status === 'Limited'),
  );
  const geometricallyReached = visible.filter(
    (camerasAtPoint) => camerasAtPoint.length > 0,
  );
  const reasons = [];
  const gaps = [];
  let state;
  if (linkedCameras.length === 0) {
    state = 'Unavailable';
    reasons.push('no linked camera can see this segment');
    gaps.push({
      type: 'new-camera-needed',
      reason:
        'No camera is linked to or reaches this segment, so a new camera is needed.',
    });
  } else if (samples.length === 0 || geometricallyReached.length === 0) {
    const unconfigured = readiness.filter(
      ({ capability }) => !capability.usableGeometry,
    );
    if (unconfigured.length === linkedCameras.length) {
      state = 'Unavailable';
      reasons.push('linked cameras have no usable location or reach geometry');
      for (const { camera } of unconfigured) {
        gaps.push({
          type: 'configuration-fix',
          cameraId: camera.id,
          reason: `${camera.name ?? camera.id} exists, but its location or reach is not configured, so it needs a configuration fix.`,
        });
      }
    } else {
      state = 'Uncovered';
      reasons.push('linked cameras do not reach this segment geometry');
      gaps.push({
        type: 'new-camera-needed',
        reason:
          'Existing cameras do not reach this stretch, so a new camera is needed.',
      });
      for (const { camera, score, capability } of readiness) {
        if (!capability.usableGeometry && score?.status !== 'Ready') {
          const detail = score?.gaps?.length
            ? score.gaps.join('; ')
            : 'camera location or reach is not configured';
          gaps.push({
            type: 'configuration-fix',
            cameraId: camera.id,
            reason: `${camera.name ?? camera.id} exists, but needs a configuration fix: ${detail}.`,
          });
        }
      }
    }
  } else {
    const missingSamples = samples.length - coveredSamples.length;
    const missingGeometrySamples = samples.length - geometricallyReached.length;
    const allGeometryReached = geometricallyReached.length === samples.length;
    const allSamplesLimited = limitedSamples.length === samples.length;
    state =
      missingSamples === 0
        ? 'Covered'
        : allGeometryReached && allSamplesLimited
          ? 'Limited'
          : coveredSamples.length === 0
            ? 'Uncovered'
            : 'Partial';
    if (missingGeometrySamples > 0) {
      gaps.push({
        type: 'new-camera-needed',
        reason:
          'A stretch of this segment is outside the reach of every usable camera, so a new camera is needed.',
      });
    }
    const configurationCameras = readiness.filter(
      ({ score, capability }) =>
        capability.usableGeometry && score?.status !== 'Ready',
    );
    for (const { camera, score } of configurationCameras) {
      const detail = score?.gaps?.length
        ? score.gaps.join('; ')
        : 'camera readiness is not Ready';
      gaps.push({
        type: 'configuration-fix',
        cameraId: camera.id,
        reason: `${camera.name ?? camera.id} exists and reaches this segment, but needs a configuration fix: ${detail}.`,
      });
    }
    if (state === 'Covered' && limitedSamples.length > 0) state = 'Limited';
    if (state === 'Uncovered' && configurationCameras.length > 0)
      reasons.push('cameras reach the geometry but are not Ready');
  }
  return freezeResult({
    type: 'segment_coverage',
    segmentId: segment.id,
    state,
    sampleCount: samples.length,
    coveredSampleCount: coveredSamples.length,
    linkedCameraIds: linkedCameras.map((camera) => camera.id),
    coveredBy: [
      ...new Set(
        coveredSamples.flatMap((atPoint) =>
          atPoint.map(({ camera }) => camera.id),
        ),
      ),
    ],
    reasons,
    gaps,
  });
}

export function createCoverageAnalyzer({
  reachMeters = DEFAULT_REACH_METERS,
  fieldOfViewDegrees = DEFAULT_FIELD_OF_VIEW_DEGREES,
} = {}) {
  const options = { reachMeters, fieldOfViewDegrees };
  return Object.freeze({
    analyze({ segments = [], cameras = [], readiness = [] } = {}) {
      const readinessById = new Map(
        readiness.map((score) => [score.cameraId, score]),
      );
      const coverage = segments.map((segment) =>
        analyzeSegment(segment, cameras, readinessById, options),
      );
      const gaps = coverage.flatMap((result) =>
        result.gaps.map((gap) => ({ ...gap, segmentId: result.segmentId })),
      );
      return Object.freeze({
        type: 'pipeline_coverage_report',
        geometry: Object.freeze({
          reachMeters,
          fieldOfViewDegrees,
          method:
            'sample segment vertices and midpoints using haversine distance and bearing',
        }),
        segments: Object.freeze(coverage),
        gaps: Object.freeze(gaps),
      });
    },
  });
}

export function computeSegmentCoverage(input, options) {
  return createCoverageAnalyzer(options).analyze({
    ...input,
    segments: [input.segment],
  }).segments[0];
}

export function buildCoverageGapReport(input, options) {
  return createCoverageAnalyzer(options).analyze(input).gaps;
}
