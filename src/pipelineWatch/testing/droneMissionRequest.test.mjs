import assert from 'node:assert/strict';
import test from 'node:test';
import { createDroneMissionRequester, DRONE_MISSIONS_LAYER_ID } from '../integrations/droneMission.js';

test('only a confirmed incident creates one reviewable mission card', () => {
  const published = [];
  const requester = createDroneMissionRequester({
    overlayHost: { setEntries(layerId, entries) { published.push({ layerId, entries }); }, setVisible() {} },
    now: () => '2026-12-26T12:00:00.000Z',
  });
  const refused = requester.request({ id: 'incident-open', state: 'escalated', segmentId: 'segment-1' }, { position: [1, 2] });
  assert.equal(refused.created, false);
  assert.equal(refused.code, 'incident_not_confirmed');
  assert.equal(refused.actualState, 'escalated');
  const first = requester.request({ id: 'incident-confirmed', state: 'confirmed', segmentId: 'segment-1' }, { missionId: 'mission-alpha', position: [1, 2], media: { locator: 'fixture://drone/mission.mp4' } });
  assert.equal(first.created, true);
  assert.equal(first.request.layerId, DRONE_MISSIONS_LAYER_ID);
  assert.deepEqual(first.request.entryIds, ['drone-mission-mission-alpha']);
  assert.equal(published.length, 1);
  assert.equal(published[0].layerId, 'pipeline-watch-drone-missions');
  assert.equal(published[0].entries.length, 1);
  assert.match(published[0].entries[0].title, /Drone mission · Requested/);
  const repeat = requester.request({ id: 'incident-confirmed', state: 'confirmed', segmentId: 'segment-1' }, { missionId: 'mission-alpha', position: [1, 2] });
  assert.equal(repeat.duplicate, true);
  assert.equal(repeat.request.id, first.request.id);
  assert.equal(published.length, 1);
  const secondMission = requester.request({ id: 'incident-confirmed', state: 'confirmed', segmentId: 'segment-1' }, { missionId: 'mission-beta', position: [1, 2] });
  assert.equal(secondMission.created, true);
  assert.notEqual(secondMission.request.id, first.request.id);
  assert.equal(published.length, 2);
  assert.match(requester.boundary.transport, /no mission is flown/);
});

test('missing and unresolved incident states create no mission request', () => {
  const requester = createDroneMissionRequester({ overlayHost: { setEntries() { throw new Error('must not publish'); }, setVisible() {} } });
  for (const state of [undefined, 'acknowledged', 'dismissed']) {
    const result = requester.request({ id: `incident-${state ?? 'missing'}`, state }, { segment: { id: 'segment-1' }, position: [1, 2] });
    assert.equal(result.created, false);
    assert.equal(result.code, 'incident_not_confirmed');
  }
  assert.deepEqual(requester.audit(), []);
});
