export const SCADA_TAG_MAPPINGS = Object.freeze({
  'scada-practice-pressure-001': Object.freeze({ routeId: 'pipe-practice-001', stationId: 'station-practice-001', segmentId: 'seg-practice-001-a' }),
  'scada-practice-flow-001': Object.freeze({ routeId: 'pipe-practice-001', stationId: 'station-practice-001', segmentId: 'seg-practice-001-a' }),
});

export function createScadaMapper({ mappings = SCADA_TAG_MAPPINGS, approvedTags = Object.keys(mappings) } = {}) {
  const approved = new Set(approvedTags);
  return Object.freeze({
    resolve(point) {
      const tagId = point?.tagId;
      if (!approved.has(tagId)) return Object.freeze({ mapped: false, tagId, reason: 'tag_not_approved' });
      const mapping = mappings[tagId];
      if (!mapping) return Object.freeze({ mapped: false, tagId, reason: 'tag_unmapped' });
      if (point.pipelineId && point.pipelineId !== mapping.routeId)
        return Object.freeze({ mapped: false, tagId, reason: 'route_mismatch' });
      if (point.segmentId && point.segmentId !== mapping.segmentId)
        return Object.freeze({ mapped: false, tagId, reason: 'segment_mismatch' });
      if (!mapping.segmentId) return Object.freeze({ mapped: false, tagId, reason: 'segment_missing' });
      return Object.freeze({
        mapped: true,
        tagId,
        routeId: mapping.routeId,
        stationId: mapping.stationId,
        segmentId: mapping.segmentId,
        sourceId: point.id ?? null,
        reason: 'approved_mapping',
      });
    },
  });
}
