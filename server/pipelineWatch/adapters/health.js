export const SOURCE_HEALTH_STATES = Object.freeze(['healthy', 'stale', 'offline', 'unavailable', 'unsupported']);

export function normalizeSourceHealth({ sourceId, enabled = true, connected = true, supported = true, lastValidAt, now = lastValidAt, staleAfterMs = 60_000 } = {}) {
  if (!sourceId) throw new TypeError('sourceId is required');
  let state = 'healthy'; let reason = 'fresh sample';
  if (!supported) { state = 'unsupported'; reason = 'source capability is unsupported'; }
  else if (!enabled) { state = 'unavailable'; reason = 'source is disabled'; }
  else if (!connected) { state = 'offline'; reason = 'source is disconnected'; }
  else if (!lastValidAt || !now || Date.parse(now) - Date.parse(lastValidAt) > staleAfterMs) { state = 'stale'; reason = 'no fresh sample within threshold'; }
  return Object.freeze({ sourceId, state, reason, lastValidAt: lastValidAt ?? null });
}
