import { matchObservationToZone } from './zones.js';

export function detectIntrusions(observations, zones, previous = new Map()) {
  const events = [];
  for (const observation of observations) {
    if (!['person', 'vehicle', 'motorcycle', 'boat'].includes(observation.type)) continue;
    const match = matchObservationToZone(observation, zones);
    const key = observation.trackId ?? observation.id;
    const prior = previous.get(key);
    if (match && (!prior || prior.zoneId !== match.zoneId)) {
      events.push({ type: 'intrusion', objectType: observation.type, trackId: key, zoneId: match.zoneId, segmentId: match.segmentId, observedAt: observation.capturedAt, evidence: observation.evidence });
    }
    previous.set(key, match);
  }
  return events;
}
