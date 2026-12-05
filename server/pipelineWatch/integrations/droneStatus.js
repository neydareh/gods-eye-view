function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

export function createDroneStatusProcessor() {
  return Object.freeze({
    apply(state, callback) {
      if (!state || !Array.isArray(state.incidents)) throw new TypeError('incident state is required');
      if (!callback?.missionId || !callback.incidentId || !callback.state || !callback.id)
        throw new TypeError('mission callback requires missionId, incidentId, state, and id');
      const index = state.incidents.findIndex((incident) => incident.id === callback.incidentId);
      if (index < 0) throw new Error('incident not found');
      const incident = state.incidents[index];
      const timeline = incident.timeline ?? [];
      const callbackKey = callback.callbackId ?? callback.id;
      if (timeline.some((entry) => entry.callbackId === callbackKey)) return state;
      const entry = freeze({
        id: callback.id,
        callbackId: callbackKey,
        missionId: callback.missionId,
        state: callback.state,
        occurredAt: callback.occurredAt,
        source: callback.source ?? 'drone',
        media: callback.media,
      });
      const nextIncidents = state.incidents.slice();
      nextIncidents[index] = freeze({ ...incident, timeline: [...timeline, entry] });
      return { ...state, incidents: nextIncidents };
    },
  });
}
