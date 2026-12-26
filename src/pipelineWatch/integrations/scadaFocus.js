import { createScadaMapper } from '../../../server/pipelineWatch/integrations/scadaMapping.js';

/** Resolve an alarm through the approved tag map and focus only visible context. */
export function createScadaFocus({ mapper = createScadaMapper(), onMapContext = () => {}, onEvidence = () => {} } = {}) {
  const focus = (alarm, { visibleSegments = [] } = {}) => {
    const mapping = mapper.resolve(alarm);
    if (!mapping.mapped) return Object.freeze({ focused: false, mapping, reason: `Cannot locate alarm: ${mapping.reason}` });
    const segment = visibleSegments.find((candidate) => candidate.id === mapping.segmentId);
    if (!segment) return Object.freeze({ focused: false, mapping, reason: 'Cannot focus alarm: its segment is not visible to this caller' });
    const sources = Object.freeze([Object.freeze({ id: alarm.source ?? 'unknown', kind: 'SCADA source', alarmId: alarm.id })]);
    onMapContext({ mapping, segment });
    onEvidence({ alarm, mapping, segment, sources });
    return Object.freeze({ focused: true, mapping, segment, sources, reason: 'alarm_context_selected' });
  };
  return Object.freeze({ focus });
}
