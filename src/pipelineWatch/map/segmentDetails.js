function listValue(items, empty) {
  if (!Array.isArray(items) || items.length === 0) return empty;
  return items.map((item) => {
    if (typeof item === 'string') return item;
    const name = item.name ?? item.id ?? 'Unnamed source';
    const state = item.state ?? item.status ?? item.health?.state;
    return state ? `${name} (${state})` : name;
  }).join(', ');
}

function coverageValue(coverage) {
  if (!coverage) return 'Coverage unavailable: no coverage source is connected';
  if (typeof coverage === 'string') return coverage;
  return [coverage.status ?? 'Coverage available', coverage.reason].filter(Boolean).join(': ');
}

function readinessValue(readiness) {
  if (!readiness) return 'Readiness unavailable: no readiness source is connected';
  if (typeof readiness === 'string') return readiness;
  return [readiness.status ?? 'Readiness available', readiness.reason ?? readiness.gaps?.join(', ')].filter(Boolean).join(': ');
}

export function detailsForSegment(segment) {
  if (!segment || typeof segment !== 'object') throw new TypeError('segment details require a segment record');
  const details = Object.freeze({
    kind: 'segment',
    id: segment.id,
    name: segment.name ?? segment.id,
    cameras: listValue(segment.cameras ?? segment.linkedCameras, 'No linked cameras'),
    sensors: listValue(segment.sensors ?? segment.linkedSensors, 'No linked sensors'),
    coverage: coverageValue(segment.coverage),
    incidents: listValue(segment.incidents, 'No linked incidents'),
    readiness: readinessValue(segment.readiness),
  });
  return Object.freeze({
    ...details,
    lines: Object.freeze([
      'PIPELINE SEGMENT',
      `Segment: ${details.name}`,
      `Cameras: ${details.cameras}`,
      `Sensors: ${details.sensors}`,
      `Coverage: ${details.coverage}`,
      `Incidents: ${details.incidents}`,
      `Readiness: ${details.readiness}`,
    ]),
  });
}

export function createSegmentDetailsPanel({ onSelect } = {}) {
  let selected = null;
  return Object.freeze({
    select(segment) {
      selected = detailsForSegment(segment);
      onSelect?.(selected);
      return selected;
    },
    clear() { selected = null; },
    getSelected() { return selected; },
  });
}
