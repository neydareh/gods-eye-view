export class ThermalReplayError extends Error {
  constructor(code, message) { super(message); this.name = 'ThermalReplayError'; this.code = code; }
}

export function createThermalReplayAdapter(fixture) {
  if (!fixture?.source || !fixture.calibration || !Array.isArray(fixture.scenarios)) throw new ThermalReplayError('fixture_invalid', 'thermal replay fixture is incomplete');
  const scenarios = fixture.scenarios.map((scenario) => Object.freeze({
    ...scenario, source: Object.freeze({ ...fixture.source }), pipelineId: fixture.pipelineId, segmentId: fixture.segmentId,
    calibration: Object.freeze({ ...fixture.calibration }), pairedVisual: Object.freeze({ ...fixture.pairedVisual }),
  }));
  return Object.freeze({
    source: Object.freeze({ ...fixture.source }), calibration: Object.freeze({ ...fixture.calibration }),
    pairedVisual: Object.freeze({ ...fixture.pairedVisual }),
    read: () => scenarios.map((scenario) => ({ ...scenario, matrix: scenario.matrix.map((row) => row.slice()) })),
    findPair: (observationId) => observationId === fixture.pairedVisual.observationId ? fixture.pairedVisual : null,
  });
}
