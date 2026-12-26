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
      const readiness = coverage.readiness;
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
