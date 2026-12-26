import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildCoverageGapReport,
  computeSegmentCoverage,
  createCoverageAnalyzer,
} from '../../../server/pipelineWatch/analytics/coverage.js';
import practiceFixture from '../../../data/pipeline-fixtures/routes/practice-route.json' with { type: 'json' };

const segment = {
  id: 'segment-1',
  geometry: {
    type: 'LineString',
    coordinates: [
      [-96.7, 30.45],
      [-96.699, 30.45],
    ],
  },
};

function camera(overrides = {}) {
  return {
    id: 'camera-1',
    segmentId: segment.id,
    position: [-96.7, 30.45],
    reachMeters: 500,
    ...overrides,
  };
}

test('coverage state uses verified readiness and camera reach geometry', () => {
  const ready = {
    type: 'camera_readiness',
    cameraId: 'camera-1',
    status: 'Ready',
    gaps: [],
  };
  const result = computeSegmentCoverage({
    segment,
    cameras: [camera()],
    readiness: [ready],
  });
  assert.equal(result.state, 'Covered');
  assert.equal(result.coveredSampleCount, result.sampleCount);
  assert.deepEqual(result.coveredBy, ['camera-1']);
});

test('limited camera coverage is explicit and does not get rescored as Ready', () => {
  const limited = {
    type: 'camera_readiness',
    cameraId: 'camera-1',
    status: 'Limited',
    gaps: ['camera feed is stale'],
  };
  const result = computeSegmentCoverage({
    segment,
    cameras: [camera()],
    readiness: [limited],
  });
  assert.equal(result.state, 'Limited');
  assert.deepEqual(result.gaps[0], {
    type: 'configuration-fix',
    cameraId: 'camera-1',
    reason:
      'camera-1 exists and reaches this segment, but needs a configuration fix: camera feed is stale.',
  });
});

test('gap report distinguishes configuration fixes from new camera needs', () => {
  const cameraFix = camera({
    id: 'camera-fix',
    position: [-96.7, 30.45],
    segmentId: segment.id,
    reachMeters: 10,
  });
  const noReach = camera({
    id: 'camera-far',
    position: [-96.72, 30.45],
    segmentId: segment.id,
    reachMeters: 10,
  });
  const report = createCoverageAnalyzer().analyze({
    segments: [segment],
    cameras: [cameraFix, noReach],
    readiness: [
      {
        cameraId: 'camera-fix',
        status: 'Not usable',
        gaps: ['camera is offline'],
      },
      { cameraId: 'camera-far', status: 'Ready', gaps: [] },
    ],
  });
  assert.ok(
    report.gaps.some(
      (gap) => gap.type === 'configuration-fix' && /offline/.test(gap.reason),
    ),
  );
  assert.ok(
    report.gaps.some(
      (gap) =>
        gap.type === 'new-camera-needed' &&
        /new camera is needed/.test(gap.reason),
    ),
  );
});

test('camera-less segments are unavailable, with an honest new-camera reason', () => {
  const result = computeSegmentCoverage({
    segment,
    cameras: [],
    readiness: [],
  });
  assert.equal(result.state, 'Unavailable');
  assert.match(result.reasons[0], /no linked camera/i);
  assert.equal(result.gaps[0].type, 'new-camera-needed');
});

test('the practice fixture stays unavailable because it has no linked cameras', () => {
  const report = createCoverageAnalyzer().analyze({
    segments: practiceFixture.segments,
    cameras: [],
    readiness: [],
  });
  assert.equal(report.segments[0].state, 'Unavailable');
  assert.match(report.segments[0].reasons[0], /no linked camera/i);
  assert.equal(report.segments[0].geometryProvenance.source, 'unavailable');
  assert.match(
    report.segments[0].geometryProvenance.reason,
    /coverage is unavailable/i,
  );
});

test('a linked camera without location is a configuration fix, not a purchase need', () => {
  const result = computeSegmentCoverage({
    segment,
    cameras: [{ id: 'camera-misconfigured', segmentId: segment.id }],
    readiness: [
      {
        cameraId: 'camera-misconfigured',
        status: 'Not usable',
        gaps: ['camera location is missing'],
      },
    ],
  });
  assert.equal(result.state, 'Unavailable');
  assert.equal(result.gaps[0].type, 'configuration-fix');
  assert.match(result.gaps[0].reason, /configuration fix/i);
});

test('field of view follows the camera heading', () => {
  const eastSegment = {
    ...segment,
    geometry: {
      type: 'LineString',
      coordinates: [
        [-96.7, 30.45],
        [-96.699, 30.45],
      ],
    },
  };
  const result = computeSegmentCoverage({
    segment: eastSegment,
    cameras: [camera({ heading: 180, fieldOfViewDegrees: 30 })],
    readiness: [{ cameraId: 'camera-1', status: 'Ready', gaps: [] }],
  });
  assert.equal(result.state, 'Uncovered');
  assert.equal(result.gaps[0].type, 'new-camera-needed');
});

test('metadata geometry is measured and missing heading is explicit omnidirectional planning geometry', () => {
  const report = createCoverageAnalyzer().analyze({
    segments: [segment],
    cameras: [
      camera({ reachMeters: 1200, fieldOfViewDegrees: 40, heading: 90 }),
      camera({ id: 'camera-2', position: [-96.7, 30.45] }),
    ],
    readiness: [
      { cameraId: 'camera-1', status: 'Ready', gaps: [] },
      {
        cameraId: 'camera-2',
        status: 'Not usable',
        gaps: ['camera is offline'],
      },
    ],
  });
  const result = report.segments[0];
  assert.deepEqual(result.cameraContributions[0], {
    cameraId: 'camera-1',
    usableGeometry: true,
    reachMeters: 1200,
    fieldOfViewDegrees: 40,
    source: 'measured',
    assumed: false,
    reason: 'coverage uses camera reach and field of view metadata',
  });
  assert.equal(result.cameraContributions[1].fieldOfViewDegrees, 360);
  assert.equal(result.cameraContributions[1].assumed, true);
  assert.match(result.cameraContributions[1].reason, /omnidirectional/);
  assert.match(result.reasons[0], /planning estimate/);
});

test('segment readiness exposes counts when linked cameras disagree', () => {
  const report = createCoverageAnalyzer().analyze({
    segments: [segment],
    cameras: [camera(), camera({ id: 'camera-2' })],
    readiness: [
      { cameraId: 'camera-1', status: 'Ready', gaps: [] },
      { cameraId: 'camera-2', status: 'Not usable', gaps: ['offline'] },
    ],
  });
  assert.equal(report.segments[0].readiness.status, 'Ready');
  assert.deepEqual(report.segments[0].readiness.counts, {
    ready: 1,
    limited: 0,
    notUsable: 1,
  });
  assert.match(
    report.segments[0].readiness.reason,
    /1 Ready, 0 Limited, 1 Not usable/,
  );
});

test('gap helper returns only explicit classified gaps', () => {
  const gaps = buildCoverageGapReport({
    segments: [segment],
    cameras: [],
    readiness: [],
  });
  assert.deepEqual(
    gaps.map(({ type, segmentId }) => ({ type, segmentId })),
    [{ type: 'new-camera-needed', segmentId: 'segment-1' }],
  );
});
