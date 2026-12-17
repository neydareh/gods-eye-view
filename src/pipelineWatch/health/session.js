import { SOURCE_HEALTH_STATES } from '../../../server/pipelineWatch/adapters/health.js';

export const SESSION_HEALTH_STATES = Object.freeze(['active', 'paused', 'stale', 'offline', 'unavailable']);

const PRESENTATION = Object.freeze({
  active: ['Session health: Active. Sources are delivering fresh data. Action: Refresh health.', 'Refresh health'],
  paused: ['Session health: Paused. Monitoring is suspended. Action: Resume session.', 'Resume session'],
  stale: ['Session health: Stale. No source has delivered a fresh sample. Action: Retry sources.', 'Retry sources'],
  offline: ['Session health: Offline. A source is disconnected. Action: Retry connection.', 'Retry connection'],
  unavailable: ['Session health: Unavailable. No source data exists. Action: Wait for source data.', 'Wait for source data'],
});

/** Compose a supervised session state from the W3-007 source-health vocabulary. */
export function composeSessionHealth({ sources = [], paused = false } = {}) {
  if (!Array.isArray(sources)) throw new TypeError('session health sources must be an array');
  const states = sources.map((source) => source?.state);
  const known = states.filter((state) => SOURCE_HEALTH_STATES.includes(state));
  let state = 'unavailable';
  if (known.includes('offline')) state = 'offline';
  else if (known.includes('stale')) state = 'stale';
  else if (known.includes('healthy')) state = paused ? 'paused' : 'active';
  const [label, actionLabel] = PRESENTATION[state];
  return Object.freeze({ state, label, actionLabel, reason: state === 'unavailable' ? 'no source data exists' : null });
}

/** Build an actionable entry for the real world-overlay accessibility mirror. */
export function createSessionHealthEntry({ health, position, onAction } = {}) {
  if (!health || !SESSION_HEALTH_STATES.includes(health.state)) throw new TypeError('valid session health is required');
  if (!position) throw new TypeError('session health position is required');
  return {
    id: 'pipeline-watch-session-health', position, variant: 'card', title: health.label,
    details: [health.label], accessibilityLabel: health.label, interactive: true, protected: true,
    collisionGroup: 'pipeline-watch-session-health',
    activate: () => { onAction?.(health.state); return true; },
  };
}
