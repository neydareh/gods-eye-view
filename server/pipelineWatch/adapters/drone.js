export function createDroneAdapter({ missionId, incidentId, segmentId, media } = {}) {
  if (!missionId || !incidentId) throw new TypeError('missionId and incidentId are required');
  let state = 'requested'; let callbacks = new Set(); const history = [];
  const record = (next, details = {}) => { state = next; const event = Object.freeze({ missionId, incidentId, segmentId, state: next, occurredAt: details.occurredAt ?? '2026-11-23T18:00:00.000Z', media, ...details }); history.push(event); callbacks.forEach((handler) => handler(event)); return event; };
  const request = () => record('requested');
  const update = (event) => record(event.state, event);
  const subscribe = (handler) => { callbacks.add(handler); return () => callbacks.delete(handler); };
  return Object.freeze({ missionId, incidentId, segmentId, media, request, update, subscribe, history: () => history.slice(), get state() { return state; } });
}
