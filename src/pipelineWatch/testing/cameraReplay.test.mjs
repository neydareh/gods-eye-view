import assert from 'node:assert/strict';
import { test } from 'node:test';
import fixture from '../../../data/pipeline-fixtures/cameras/visual-replay.json' with { type: 'json' };
import { createCameraReplayAdapter } from '../../../server/pipelineWatch/adapters/cameraReplay.js';

test('replays camera scenes as validated observations with evidence references', () => {
  const received = [];
  const adapter = createCameraReplayAdapter(fixture, { onObservation: (observation) => received.push(observation) });
  const observations = adapter.play();
  adapter.stop();
  const replayed = adapter.play();
  assert.deepEqual(replayed.map((observation) => observation.id), observations.map((observation) => observation.id));
  assert.deepEqual(replayed.map((observation) => observation.evidence), observations.map((observation) => observation.evidence));
  assert.deepEqual(observations.map((observation) => observation.id), fixture.scenes.map((scene) => `obs-${scene.id}`));
  assert.deepEqual(observations.map((observation) => observation.evidence[0]), fixture.scenes.map((scene) => scene.evidenceId));
  assert.equal(received.length, fixture.scenes.length);
  adapter.stop(); assert.throws(() => adapter.emit(observations[0]), /adapter .* is stopped/);
});
