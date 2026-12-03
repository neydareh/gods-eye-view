export function detectLoitering(observations, { durationMs = 60_000, maxDisplacement = 0.001 } = {}, tracks = new Map()) {
  const events = [];
  for (const observation of observations) {
    const position = observation.location ?? { lon: observation.lon, lat: observation.lat };
    const key = observation.trackId ?? observation.id; const prior = tracks.get(key);
    if (!prior) {
      tracks.set(key, {
        firstSeen: Date.parse(observation.capturedAt),
        origin: position,
        evidence: [...new Set(observation.evidence ?? [])],
      });
    }
    else {
      for (const evidenceId of observation.evidence ?? []) {
        if (!prior.evidence.includes(evidenceId)) prior.evidence.push(evidenceId);
      }
      const elapsed = Date.parse(observation.capturedAt) - prior.firstSeen;
      const displacement = Math.hypot(position.lon - prior.origin.lon, position.lat - prior.origin.lat);
      if (elapsed >= durationMs && displacement <= maxDisplacement) events.push({ type: 'loitering', trackId: key, durationMs: elapsed, displacement, observedAt: observation.capturedAt, evidence: [...prior.evidence] });
    }
  }
  return events;
}
