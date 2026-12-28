import { createScadaMapper } from './scadaMapping.js';

const DEFAULT_REASON = 'SCADA control writes are disabled: no explicit safety gate is configured';

/**
 * Read-only by default. A future command integration must provide all three
 * explicit pieces: enabled=true, a separately authorized boundary marker, and
 * a per-command authorize function plus a real writer. Commands carry the
 * mapped tag, route/segment, requested value, actor, and authorization proof.
 * This module does not itself command a PLC or other plant controller.
 */

function explicitGate(config) {
  return config?.enabled === true && config?.authorizedBy === 'separately-authorized-command-boundary' && typeof config?.authorize === 'function';
}

export function createScadaCommandGate({ mapper = createScadaMapper(), safetyGate = null, commandWriter = null } = {}) {
  const configured = explicitGate(safetyGate) && typeof commandWriter?.write === 'function';
  return Object.freeze({
    enabled: configured,
    boundary: Object.freeze({
      name: 'SCADA command boundary',
      enabled: configured,
      authorization: 'separate safety gate must explicitly authorize each command and the request must carry its authorizationProof',
      command: 'mapped SCADA tag, route, segment, command value, actor, and authorization evidence',
      disabledReason: configured ? null : DEFAULT_REASON,
    }),
    write(alarm, command, { actor, authorized = false, visibleSegments = [] } = {}) {
      if (!configured) return Object.freeze({ written: false, writes: 0, reason: DEFAULT_REASON });
      const mapping = mapper.resolve(alarm);
      if (!mapping.mapped) return Object.freeze({ written: false, writes: 0, mapping, reason: `Cannot locate command target: ${mapping.reason}` });
      const proof = command?.authorizationProof;
      if (!proof) return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: an explicit authorization proof is required' });
      let permitted = false;
      try { permitted = safetyGate.authorize({ alarm, command, mapping, actor, proof }) === true; } catch { permitted = false; }
      if (!permitted)
        return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: separate safety authorization is required' });
      if (!visibleSegments.some((segment) => segment.id === mapping.segmentId))
        return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: target segment is not visible to this caller' });
      const result = commandWriter.write(Object.freeze({ alarm, command, mapping, actor }));
      return Object.freeze({ written: true, writes: 1, mapping, result, reason: 'SCADA command passed the separately authorized boundary' });
    },
  });
}

export { DEFAULT_REASON };
