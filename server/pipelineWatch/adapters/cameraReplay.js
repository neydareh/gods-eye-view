import { createSourceAdapter } from './interface.js';

const TYPE_BY_SCENE = Object.freeze({ normal: 'health', intrusion: 'person', loitering: 'person', nuisance: 'vehicle' });

export function createCameraReplayAdapter(fixture, options = {}) {
  if (!fixture?.source || !Array.isArray(fixture.scenes)) throw new TypeError('camera replay fixture is required');
  const adapter = createSourceAdapter({ id: fixture.fixtureId, source: fixture.source, ...options });
  const play = () => {
    adapter.start();
    return fixture.scenes.map((scene) => adapter.emit({
      schemaVersion: 1, id: `obs-${scene.id}`, source: fixture.source,
      pipelineId: fixture.pipelineId, segmentId: fixture.segmentId, capturedAt: scene.capturedAt,
      receivedAt: scene.capturedAt, type: TYPE_BY_SCENE[scene.label] ?? 'health', confidence: scene.confidence,
      location: { lat: 30.45, lon: -96.7 }, evidence: [scene.evidenceId],
      attributes: { label: scene.label, fixtureId: fixture.fixtureId, sceneType: scene.type },
      provenance: { fixtureId: fixture.fixtureId },
    }));
  };
  return Object.freeze({ ...adapter, play });
}
