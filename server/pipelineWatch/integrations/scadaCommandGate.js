import { createScadaMapper } from './scadaMapping.js';
import { canViewScadaSegment } from './scadaVisibility.js';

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

function matchingProof(proof, { alarm, command, actor }) {
  if (!proof || typeof proof !== 'object' || Array.isArray(proof)) return false;
  if (typeof proof.actor !== 'string' || !proof.actor.trim()) return false;
  if (typeof proof.alarmId !== 'string' || !proof.alarmId.trim()) return false;
  if (!Object.prototype.hasOwnProperty.call(proof, 'value') || command?.value === undefined || command?.value === null) return false;
  return Object.is(proof.actor, actor)
    && Object.is(proof.alarmId, alarm?.id)
    && Object.is(proof.value, command.value);
}

export function createScadaCommandGate({ mapper = createScadaMapper(), safetyGate = null, commandWriter = null } = {}) {
  const configured = explicitGate(safetyGate) && typeof commandWriter?.write === 'function';
  return Object.freeze({
    enabled: configured,
    boundary: Object.freeze({
      name: 'SCADA command boundary',
      enabled: configured,
      authorization: 'separate safety gate must explicitly authorize each command; authorizationProof must be { actor, alarmId, value } and match the request exactly',
      command: 'mapped SCADA tag, route, segment, command value, actor, alarm ID, and bound authorization evidence',
      disabledReason: configured ? null : DEFAULT_REASON,
    }),
    write(alarm, command, { actor, authorized = false, visibleSegments = [] } = {}) {
      if (!configured) return Object.freeze({ written: false, writes: 0, reason: DEFAULT_REASON });
      const mapping = mapper.resolve(alarm);
      if (!mapping.mapped) return Object.freeze({ written: false, writes: 0, mapping, reason: `Cannot locate command target: ${mapping.reason}` });
      const proof = command?.authorizationProof;
      if (!proof) return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: an explicit authorization proof is required' });
      if (!matchingProof(proof, { alarm, command, actor })) return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: proof must match actor, alarm ID, and command value' });
      let permitted = false;
      try { permitted = safetyGate.authorize({ alarm, command, mapping, actor, proof }) === true; } catch { permitted = false; }
      if (!permitted)
        return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: separate safety authorization is required' });
      if (!canViewScadaSegment(safetyGate, actor, mapping))
        return Object.freeze({ written: false, writes: 0, mapping, reason: 'SCADA command refused: target segment is not visible to this caller' });
      const result = commandWriter.write(Object.freeze({ alarm, command, mapping, actor }));
      return Object.freeze({ written: true, writes: 1, mapping, result, reason: 'SCADA command passed the separately authorized boundary' });
    },
  });
}

export { DEFAULT_REASON };
