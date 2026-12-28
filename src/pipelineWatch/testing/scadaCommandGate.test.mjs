import assert from 'node:assert/strict';
import test from 'node:test';
import { createScadaCommandGate } from '../../../server/pipelineWatch/integrations/scadaCommandGate.js';
import { createScadaMapper } from '../../../server/pipelineWatch/integrations/scadaMapping.js';

const alarm = { id: 'scada-alarm-001', tagId: 'scada-practice-pressure-001', pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a' };
const segment = { id: alarm.segmentId };

test('refuses control writes by default through the gate entry point', () => {
  let writes = 0;
  const gate = createScadaCommandGate({ mapper: createScadaMapper(), commandWriter: { write() { writes++; } } });
  const result = gate.write(alarm, { value: 'close' }, { actor: 'operator-1', authorized: true, visibleSegments: [segment] });
  assert.equal(gate.enabled, false);
  assert.equal(result.written, false);
  assert.equal(result.writes, 0);
  assert.equal(writes, 0);
  assert.match(result.reason, /disabled/);
  assert.match(gate.boundary.disabledReason, /no explicit safety gate/);
});

test('each missing gate requirement keeps the boundary disabled', () => {
  const writer = { write() { throw new Error('must not write'); } };
  const complete = { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true, canViewSegment: () => true };
  for (const [label, safetyGate, commandWriter] of [
    ['enabled', { ...complete, enabled: false }, writer],
    ['marker', { ...complete, authorizedBy: 'wrong-boundary' }, writer],
    ['authorizer', { enabled: true, authorizedBy: complete.authorizedBy }, writer],
    ['writer', complete, null],
  ]) {
    const gate = createScadaCommandGate({ safetyGate, commandWriter });
    const result = gate.write(alarm, { value: 'close', authorizationProof: { actor: 'operator-1', alarmId: alarm.id, value: 'close' } }, { actor: 'operator-1', visibleSegments: [segment] });
    assert.equal(gate.enabled, false, `${label} requirement must disable the gate`);
    assert.equal(result.writes, 0);
  }
});

test('requires the deliberate safety configuration before a command can cross the boundary', () => {
  let writes = 0;
  const gate = createScadaCommandGate({
    mapper: createScadaMapper(),
    safetyGate: { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: ({ proof }) => proof.actor === 'operator-1', canViewSegment: () => true },
    commandWriter: { write(command) { writes++; return { accepted: true, tag: command.mapping.tagId }; } },
  });
  const result = gate.write(alarm, { value: 'close', authorizationProof: { actor: 'operator-1', alarmId: alarm.id, value: 'close' } }, { actor: 'operator-1', authorized: false, visibleSegments: [segment] });
  assert.equal(gate.enabled, true);
  assert.equal(result.written, true);
  assert.equal(writes, 1);
  assert.equal(result.mapping.segmentId, segment.id);
});

test('configured boundary still refuses unmapped or hidden targets', () => {
  let writes = 0;
  const gate = createScadaCommandGate({
    safetyGate: { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true, canViewSegment: () => false },
    commandWriter: { write() { writes += 1; throw new Error('must not write'); } },
  });
  const proof = { actor: 'operator-1', alarmId: alarm.id, value: 'close' };
  const unmapped = gate.write({ ...alarm, tagId: 'unknown-tag' }, { value: 'close', authorizationProof: proof }, { actor: 'operator-1', authorized: true, visibleSegments: [segment] });
  const hidden = gate.write(alarm, { value: 'close', authorizationProof: proof }, { actor: 'operator-1', authorized: true, visibleSegments: [] });
  assert.equal(unmapped.written, false);
  assert.equal(hidden.written, false);
  assert.match(unmapped.reason, /Cannot locate/);
  assert.match(hidden.reason, /not visible/);
  assert.equal(unmapped.writes, 0);
  assert.equal(hidden.writes, 0);
  assert.equal(writes, 0);
});

test('caller boolean alone is refused without a write', () => {
  let writes = 0;
  const gate = createScadaCommandGate({
    safetyGate: { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true, canViewSegment: () => true },
    commandWriter: { write() { writes += 1; } },
  });
  const result = gate.write(alarm, { value: 'close' }, { actor: 'operator-1', authorized: true, visibleSegments: [segment] });
  assert.equal(result.written, false);
  assert.equal(result.writes, 0);
  assert.match(result.reason, /explicit authorization proof/);
  assert.equal(writes, 0);
});

test('proof is bound to actor, alarm, and command value', () => {
  let writes = 0;
  const proof = { actor: 'operator-1', alarmId: alarm.id, value: 'close' };
  const gate = createScadaCommandGate({ safetyGate: { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true, canViewSegment: () => true }, commandWriter: { write() { writes += 1; } } });
  assert.equal(gate.write(alarm, { value: 'close', authorizationProof: proof }, { actor: 'operator-1' }).written, true);
  for (const request of [
    [alarm, { value: 'close', authorizationProof: proof }, { actor: 'operator-2' }],
    [{ ...alarm, id: 'scada-alarm-002' }, { value: 'close', authorizationProof: proof }, { actor: 'operator-1' }],
    [alarm, { value: 'open', authorizationProof: proof }, { actor: 'operator-1' }],
  ]) {
    const result = gate.write(...request);
    assert.equal(result.written, false);
    assert.equal(result.writes, 0);
  }
  assert.equal(writes, 1);
});

test('caller visibility claims do not grant commands, while safety gate visibility does', () => {
  let writes = 0;
  let visible = false;
  const safetyGate = { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true, canViewSegment: () => visible };
  const gate = createScadaCommandGate({ safetyGate, commandWriter: { write() { writes += 1; } } });
  const proof = { actor: 'operator-1', alarmId: alarm.id, value: 'close' };
  assert.equal(gate.write(alarm, { value: 'close', authorizationProof: proof }, { actor: 'operator-1', visibleSegments: [segment] }).writes, 0);
  visible = true;
  assert.equal(gate.write(alarm, { value: 'close', authorizationProof: proof }, { actor: 'operator-1', visibleSegments: [] }).written, true);
  assert.equal(writes, 1);
});
