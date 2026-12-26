import { createScadaMapper } from './scadaMapping.js';
import { createAuditEventWriter } from '../audit/events.js';

export function createScadaAcknowledgement({ mapper = createScadaMapper(), audit = createAuditEventWriter(), controlWriter = null } = {}) {
  return Object.freeze({
    acknowledge(alarm, { actor, occurredAt, authorized = false, visibleSegments = [] } = {}) {
      const mapping = mapper.resolve(alarm);
      if (!mapping.mapped) return Object.freeze({ acknowledged: false, mapping, reason: `Cannot locate alarm: ${mapping.reason}` });
      if (!authorized) return Object.freeze({ acknowledged: false, mapping, reason: 'Cannot acknowledge alarm: caller is not authorized' });
      if (!visibleSegments.some((segment) => segment.id === mapping.segmentId)) return Object.freeze({ acknowledged: false, mapping, reason: 'Cannot acknowledge alarm: its segment is not visible to this caller' });
      const auditEvent = audit.append({ actor, action: 'scada_alarm_acknowledged', entityType: 'scada_alarm', entityId: alarm.id, incidentId: alarm.incidentId, occurredAt });
      return Object.freeze({ acknowledged: true, mapping, auditEvent, controlWrites: 0, reason: 'alarm_acknowledged_without_scada_control_write' });
    },
    controlWriter,
    controlBoundary: Object.freeze({ used: false, reason: 'future SCADA command boundary is deliberately unused by acknowledgements' }),
  });
}

