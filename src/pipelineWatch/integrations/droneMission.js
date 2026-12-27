import {
  setOverlayEntries,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';
import { createDroneAdapter } from '../../../server/pipelineWatch/adapters/drone.js';
import { createDroneMissionLayer, DRONE_MISSIONS_LAYER_ID } from '../map/droneMissions.js';

/** Headless mission-request composition. It creates a reviewable request card, not a flight. */
export function createDroneMissionRequester({
  overlayHost = { setEntries: setOverlayEntries, setVisible: setOverlaySourceVisible },
  now = () => new Date().toISOString(),
} = {}) {
  const requests = new Map();
  const boundary = Object.freeze({
    confirmation: 'only an incident record with state=confirmed may create a request; caller booleans are ignored',
    idempotency: 'incident id plus mission id is the request key, so a repeated confirmation returns the same request while two named missions for one incident remain distinct',
    reviewable: `publishes one card on the existing ${DRONE_MISSIONS_LAYER_ID} layer`,
    transport: 'the W3-005 drone adapter is an in-process adapter only; no mission is flown, tasked, or accepted by a real drone',
  });

  function request(incident, { missionId: requestedMissionId, segment, position, media } = {}) {
    const incidentId = String(incident?.id ?? '').trim();
    if (!incidentId) return Object.freeze({ created: false, code: 'incident_required', message: 'incident id is required' });
    if (incident?.state !== 'confirmed') {
      return Object.freeze({ created: false, code: 'incident_not_confirmed', actualState: incident?.state ?? 'not reported', message: `mission request requires a confirmed incident; received ${incident?.state ?? 'not reported'}` });
    }
    const segmentId = String(segment?.id ?? incident.segmentId ?? '').trim();
    if (!segmentId) return Object.freeze({ created: false, code: 'segment_required', message: 'mission request requires a segment' });
    const missionId = String(requestedMissionId ?? `mission-${incidentId}`).trim();
    if (!missionId) return Object.freeze({ created: false, code: 'mission_id_required', message: 'mission id is required' });
    const key = `${incidentId}:${missionId}`;
    if (requests.has(key)) return Object.freeze({ created: false, duplicate: true, request: requests.get(key) });
    const source = createDroneAdapter({ missionId, incidentId, segmentId, media });
    const layer = createDroneMissionLayer({ source });
    source.request();
    const entries = layer.entries({ visibleSegments: [{ id: segmentId }], positionFor: () => position });
    overlayHost.setEntries?.(DRONE_MISSIONS_LAYER_ID, entries, { visible: true, collisionCapacity: 1 });
    overlayHost.setVisible?.(DRONE_MISSIONS_LAYER_ID, true);
    const record = Object.freeze({
      id: `mission-request-${incidentId}-${missionId}`,
      incidentId,
      missionId,
      segmentId,
      state: 'requested',
      requestedAt: now(),
      layerId: DRONE_MISSIONS_LAYER_ID,
      entryIds: Object.freeze(entries.map((entry) => entry.id)),
      adapter: source,
      layer,
    });
    requests.set(key, record);
    return Object.freeze({ created: true, duplicate: false, request: record });
  }

  return Object.freeze({ boundary, request, audit: () => Object.freeze([...requests.values()].map(({ adapter, layer, ...record }) => record)) });
}

export { DRONE_MISSIONS_LAYER_ID };
