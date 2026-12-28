import { createScadaMapper } from './scadaMapping.js';
import { createAuditEventWriter } from '../audit/events.js';
import { canViewScadaSegment } from './scadaVisibility.js';

export function createScadaAcknowledgement({ mapper = createScadaMapper(), audit = createAuditEventWriter(), controlWriter = null, authorizationSource = null } = {}) {
  const canAuthorize = typeof authorizationSource?.authorize === 'function';
  return Object.freeze({
    acknowledge(alarm, { actor, occurredAt, authorized = false, visibleSegments = [] } = {}) {
      const mapping = mapper.resolve(alarm);
      if (!mapping.mapped) return Object.freeze({ acknowledged: false, mapping, reason: `Cannot locate alarm: ${mapping.reason}` });
      if (!canAuthorize) return Object.freeze({ acknowledged: false, mapping, reason: 'Cannot acknowledge alarm: no explicit authorization source is configured' });
      let permitted = false;
      try { permitted = authorizationSource.authorize({ actor, alarm, mapping }) === true; } catch { permitted = false; }
      if (!permitted) return Object.freeze({ acknowledged: false, mapping, reason: 'Cannot acknowledge alarm: authorization source denied this alarm' });
      if (!canViewScadaSegment(authorizationSource, actor, mapping)) return Object.freeze({ acknowledged: false, mapping, reason: 'Cannot acknowledge alarm: its segment is not visible to this caller' });
      const auditEvent = audit.append({ actor, action: 'scada_alarm_acknowledged', entityType: 'scada_alarm', entityId: alarm.id, incidentId: alarm.incidentId, occurredAt });
      return Object.freeze({ acknowledged: true, mapping, auditEvent, controlWrites: 0, reason: 'alarm_acknowledged_without_scada_control_write' });
    },
    controlWriter,
    controlBoundary: Object.freeze({ used: false, reason: 'future SCADA command boundary is deliberately unused by acknowledgements' }),
  });
}

