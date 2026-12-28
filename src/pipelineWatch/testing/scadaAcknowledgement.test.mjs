import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuditEventStore, createAuditEventWriter } from '../../../server/pipelineWatch/audit/events.js';
import { createScadaAcknowledgement } from '../../../server/pipelineWatch/integrations/scadaAcknowledgement.js';
import { createScadaMapper } from '../../../server/pipelineWatch/integrations/scadaMapping.js';

const alarm = { id: 'scada-alarm-001', tagId: 'scada-practice-pressure-001', pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a', source: 'scada-fixture-001' };
const segment = { id: 'seg-practice-001-a' };

test('acknowledgement resolves mapping, audits actor/time, and performs zero control writes', () => {
  let writes = 0;
  const store = createAuditEventStore();
  const acknowledgement = createScadaAcknowledgement({ mapper: createScadaMapper(), audit: createAuditEventWriter({ store }), controlWriter: { write() { writes++; } }, authorizationSource: { authorize({ actor, alarm, mapping }) { return actor === 'operator-7' && alarm.id === 'scada-alarm-001' && mapping.segmentId === segment.id; }, canViewSegment({ actor, segmentId }) { return actor === 'operator-7' && segmentId === segment.id; } } });
  const result = acknowledgement.acknowledge(alarm, { actor: 'operator-7', occurredAt: '2026-12-26T18:00:00.000Z', authorized: true, visibleSegments: [segment] });
  assert.equal(result.acknowledged, true);
  assert.equal(result.mapping.segmentId, segment.id);
  assert.equal(result.auditEvent.actor, 'operator-7');
  assert.equal(result.auditEvent.occurredAt, '2026-12-26T18:00:00.000Z');
  assert.equal(writes, 0);
  assert.equal(result.controlWrites, 0);
  assert.equal(result.reason, 'alarm_acknowledged_without_scada_control_write');
  assert.equal(result.auditEvent.sequence, 1);
  assert.equal(acknowledgement.controlBoundary.used, false);
  assert.equal(store.list().length, 1);
});

test('unmapped and protected alarms fail closed without audit or control writes', () => {
  let writes = 0;
  const store = createAuditEventStore();
  const acknowledgement = createScadaAcknowledgement({ audit: createAuditEventWriter({ store }), controlWriter: { write() { writes++; } }, authorizationSource: { authorize: () => false, canViewSegment: () => true } });
  const unmapped = acknowledgement.acknowledge({ ...alarm, tagId: 'unknown-tag' }, { actor: 'operator-7', authorized: true, visibleSegments: [segment] });
  assert.equal(unmapped.acknowledged, false);
  const protectedAlarm = acknowledgement.acknowledge(alarm, { actor: 'operator-7', authorized: false, visibleSegments: [segment] });
  assert.equal(protectedAlarm.acknowledged, false);
  assert.equal(protectedAlarm.mapping.segmentId, segment.id);
  const hidden = createScadaAcknowledgement({ audit: createAuditEventWriter({ store }), authorizationSource: { authorize: () => true, canViewSegment: () => false } }).acknowledge(alarm, { actor: 'operator-7', authorized: true, visibleSegments: [segment] });
  assert.equal(hidden.acknowledged, false);
  assert.equal(hidden.mapping.segmentId, segment.id);
  assert.equal(store.list().length, 0);
  assert.equal(writes, 0);
});

test('caller visibility claims do not grant access, while the source grant does', () => {
  const store = createAuditEventStore();
  const source = { authorize: () => true, canViewSegment: ({ actor, segmentId }) => actor === 'operator-7' && segmentId === segment.id };
  const acknowledgement = createScadaAcknowledgement({ audit: createAuditEventWriter({ store }), authorizationSource: source });
  const denied = acknowledgement.acknowledge(alarm, { actor: 'operator-8', visibleSegments: [segment] });
  assert.equal(denied.acknowledged, false);
  assert.equal(store.list().length, 0);
  const allowed = acknowledgement.acknowledge(alarm, { actor: 'operator-7', visibleSegments: [] });
  assert.equal(allowed.acknowledged, true);
  assert.equal(store.list().length, 1);
});

test('caller authorization boolean alone cannot acknowledge without a source', () => {
  const store = createAuditEventStore();
  const result = createScadaAcknowledgement({ audit: createAuditEventWriter({ store }) }).acknowledge(alarm, { actor: 'operator-7', authorized: true, visibleSegments: [segment] });
  assert.equal(result.acknowledged, false);
  assert.match(result.reason, /no explicit authorization source/);
  assert.equal(result.mapping.segmentId, segment.id);
  assert.equal(store.list().length, 0);
});

