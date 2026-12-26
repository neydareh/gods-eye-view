import { createCoverageAnalyzer } from '../../../server/pipelineWatch/analytics/coverage.js';

export const PIPELINE_COVERAGE_LAYER_ID = 'pipeline-watch-coverage';

function cameraInputs(snapshot, segments) {
  const cameras = [...(snapshot.cameras ?? [])];
  for (const segment of segments) {
    for (const camera of segment.cameras ?? segment.linkedCameras ?? []) {
      cameras.push({ ...camera, segmentId: camera.segmentId ?? segment.id });
    }
  }
  return cameras;
}

function readinessInputs(snapshot, cameras) {
  const scores = [...(snapshot.readiness ?? [])];
  for (const camera of cameras) {
    if (camera.readiness?.type === 'camera_readiness')
      scores.push(camera.readiness);
  }
  return scores;
}

function readinessFor(segment, cameras, scores) {
  const byId = new Map(scores.map((score) => [score.cameraId, score]));
  const linked = cameras.filter(
    (camera) =>
      camera.segmentId === segment.id ||
      camera.segmentIds?.includes(segment.id),
  );
  const linkedScores = linked
    .map((camera) => byId.get(camera.id) ?? camera.readiness)
    .filter(Boolean);
  if (linkedScores.length === 0)
    return (
      segment.readiness ?? {
        status: 'Unavailable',
        reason: 'no linked camera readiness score is available',
      }
    );
  if (linkedScores.some((score) => score.status === 'Ready'))
    return { status: 'Ready', reason: 'at least one linked camera is Ready' };
  if (linkedScores.some((score) => score.status === 'Limited')) {
    const gaps = linkedScores
      .flatMap((score) => score.gaps ?? [])
      .filter(Boolean);
    return {
      status: 'Limited',
      reason: gaps.join('; ') || 'linked camera readiness is Limited',
    };
  }
  const gaps = linkedScores
    .flatMap((score) => score.gaps ?? [])
    .filter(Boolean);
  return {
    status: 'Not usable',
    reason: gaps.join('; ') || 'linked cameras are not usable',
  };
}

function segmentView(segment, coverage, readiness) {
  return {
    ...segment,
    coverage: {
      status: coverage.state,
      reason: coverage.reasons[0] ?? 'coverage computed from camera geometry',
    },
    readiness,
  };
}

function gapReportDetails(report) {
  const configuration = report.gaps.filter(
    (gap) => gap.type === 'configuration-fix',
  );
  const newCamera = report.gaps.filter(
    (gap) => gap.type === 'new-camera-needed',
  );
  const lines = [
    'PIPELINE CAMERA GAP REPORT',
    `Segments reviewed: ${report.segments.length}`,
    `Configuration fixes: ${configuration.length}`,
    `New cameras needed: ${newCamera.length}`,
  ];
  if (report.gaps.length === 0) lines.push('No camera gaps reported.');
  for (const gap of configuration)
    lines.push(`Configuration fix: Segment ${gap.segmentId}. ${gap.reason}`);
  for (const gap of newCamera)
    lines.push(`New camera needed: Segment ${gap.segmentId}. ${gap.reason}`);
  return Object.freeze({
    kind: 'coverage-gap-report',
    lines: Object.freeze(lines),
  });
}

export function createCoverageLayer({
  analyzer = createCoverageAnalyzer(),
} = {}) {
  let lastReport = null;
  let lastSnapshot = { cameras: [], readiness: [] };
  let lastSegments = new Map();
  return Object.freeze({
    analyze(snapshot, visibleSegments = snapshot.segments ?? []) {
      const cameras = cameraInputs(snapshot, visibleSegments);
      const readiness = readinessInputs(snapshot, cameras);
      const report = analyzer.analyze({
        segments: visibleSegments,
        cameras,
        readiness,
      });
      lastSnapshot = { cameras, readiness };
      lastReport = report;
      lastSegments = new Map(
        report.segments.map((coverage) => [coverage.segmentId, coverage]),
      );
      return report;
    },
    segmentDetails(segment) {
      const coverage = lastSegments.get(segment.id) ?? {
        state: 'Unavailable',
        reasons: ['coverage has not been computed'],
      };
      const readiness = readinessFor(
        segment,
        lastSnapshot.cameras,
        lastSnapshot.readiness,
      );
      return segmentView(segment, coverage, readiness);
    },
    gapReport() {
      return gapReportDetails(lastReport ?? { segments: [], gaps: [] });
    },
    getReport() {
      return lastReport;
    },
  });
}

export { gapReportDetails };
