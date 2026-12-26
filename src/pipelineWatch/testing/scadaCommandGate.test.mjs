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

test('requires the deliberate safety configuration before a command can cross the boundary', () => {
  let writes = 0;
  const gate = createScadaCommandGate({
    mapper: createScadaMapper(),
    safetyGate: { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true },
    commandWriter: { write(command) { writes++; return { accepted: true, tag: command.mapping.tagId }; } },
  });
  const result = gate.write(alarm, { value: 'close' }, { actor: 'operator-1', authorized: true, visibleSegments: [segment] });
  assert.equal(gate.enabled, true);
  assert.equal(result.written, true);
  assert.equal(writes, 1);
  assert.equal(result.mapping.segmentId, segment.id);
});

test('configured boundary still refuses unmapped or hidden targets', () => {
  const gate = createScadaCommandGate({
    safetyGate: { enabled: true, authorizedBy: 'separately-authorized-command-boundary', authorize: () => true },
    commandWriter: { write() { throw new Error('must not write'); } },
  });
  const unmapped = gate.write({ ...alarm, tagId: 'unknown-tag' }, { value: 'close' }, { actor: 'operator-1', authorized: true, visibleSegments: [segment] });
  const hidden = gate.write(alarm, { value: 'close' }, { actor: 'operator-1', authorized: true, visibleSegments: [] });
  assert.equal(unmapped.written, false);
  assert.equal(hidden.written, false);
  assert.match(unmapped.reason, /Cannot locate/);
  assert.match(hidden.reason, /not visible/);
});
