import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFixtureClock } from './clock.js';
import { createSourceAdapter, SourceAdapterError } from '../../../server/pipelineWatch/adapters/interface.js';

const observation = { schemaVersion: 1, id: 'adapter-observation-001', source: { kind: 'camera', sourceId: 'camera-practice-001' }, pipelineId: 'pipe-practice-001', segmentId: 'seg-practice-001-a', capturedAt: '2026-11-23T18:00:00.000Z', receivedAt: '2026-11-23T18:00:00.000Z', type: 'health', confidence: 1, location: { lat: 30.5, lon: -96.65 }, evidence: [], attributes: {}, provenance: { fixtureId: 'adapter-test' } };

test('supports repeated start/stop, health reporting, and valid observations', () => {
  const clock = createFixtureClock('2026-11-23T18:00:00.000Z'); const received = [];
  const adapter = createSourceAdapter({ id: 'camera-adapter-001', source: { kind: 'camera', sourceId: 'camera-practice-001' }, clock });
  const unsubscribe = adapter.subscribe((value) => received.push(value));
  assert.equal(adapter.health().state, 'stopped'); adapter.start(); clock.advance(1000); adapter.stop(); adapter.start();
  const emitted = adapter.emit(observation); unsubscribe();
  assert.equal(emitted.id, observation.id); assert.equal(received.length, 1); assert.equal(adapter.health().state, 'healthy'); assert.equal(adapter.health().startedAt, '2026-11-23T18:00:01.000Z');
});

test('reports unavailable sources without requiring an observation', () => {
  const adapter = createSourceAdapter({ id: 'thermal-adapter-001', source: { kind: 'thermal', sourceId: 'thermal-practice-001' } });
  assert.equal(adapter.setHealth('unavailable', 'sensor disconnected').state, 'unavailable');
  assert.throws(() => adapter.emit(observation), (error) => error instanceof SourceAdapterError && error.code === 'adapter_unavailable');
});
