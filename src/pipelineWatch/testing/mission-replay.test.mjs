import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const fixture = JSON.parse(readFileSync(new URL('../../../data/pipeline-fixtures/drones/mission-replay.json', import.meta.url)));

test('covers requested, accepted, launched, failed, completed, and duplicate callback states chronologically', () => {
  const states = fixture.events.map((event) => event.state);
  assert.deepEqual(states, ['requested', 'accepted', 'launched', 'failed', 'requested', 'accepted', 'launched', 'completed', 'completed']);
  assert.ok(fixture.events.every((event, index, events) => index === 0 || event.occurredAt >= events[index - 1].occurredAt));
  const duplicate = fixture.events.at(-1);
  assert.equal(duplicate.callbackId, fixture.events.at(-2).callbackId);
  assert.equal(duplicate.duplicateOf, fixture.events.at(-2).id);
  assert.equal(fixture.events.at(-2).state, 'completed');
});

test('keeps stable mission, incident, segment, and media references', () => {
  assert.equal(fixture.missionId, 'mission-practice-001');
  assert.equal(fixture.incidentId, 'incident-practice-spill-001');
  assert.equal(fixture.segmentId, 'seg-practice-001-a');
  assert.match(fixture.media.locator, /^fixture:\/\//);
});
