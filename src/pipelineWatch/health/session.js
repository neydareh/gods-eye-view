import { SOURCE_HEALTH_STATES } from '../../../server/pipelineWatch/adapters/health.js';
import { PIPELINE_WATCH_COLLISION_GROUP } from '../map/collisionGroup.js';

export const SESSION_HEALTH_STATES = Object.freeze(['active', 'paused', 'stale', 'offline', 'unavailable']);

/**
 * Session health measures feed liveness: a source counts as fresh only if it
 * delivered a sample in the last 60 seconds. Route freshness in map/models.js
 * measures record age, one day by default. The two thresholds are deliberately
 * different, so a route can be a current record whose live feed has stopped and
 * the card reads Stale while route details still read fresh. With only the dated
 * practice fixture, Stale is the honest answer and both readings are true.
 */
export const SESSION_HEALTH_STALE_AFTER_MS = 60_000;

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

/** Derive health from facts the route source actually supplied. */
export function deriveSessionHealth({ pipelines = [], enabled = true, now = new Date(), staleAfterMs = SESSION_HEALTH_STALE_AFTER_MS } = {}) {
  if (!enabled) return composeSessionHealth({ sources: [{ state: 'healthy' }], paused: true });
  if (!Array.isArray(pipelines)) throw new TypeError('session health pipelines must be an array');
  const instant = new Date(now);
  if (!Number.isFinite(instant.getTime())) throw new TypeError('session health now must be a valid instant');
  const sources = pipelines.map((pipeline) => {
    const updated = Date.parse(pipeline?.updatedAt ?? '');
    return { state: Number.isFinite(updated) && instant.getTime() - updated <= staleAfterMs ? 'healthy' : 'stale' };
  });
  return composeSessionHealth({ sources });
}

/** Build an actionable entry for the real world-overlay accessibility mirror. */
export function createSessionHealthEntry({ health, position, onAction } = {}) {
  if (!health || !SESSION_HEALTH_STATES.includes(health.state)) throw new TypeError('valid session health is required');
  if (!position) throw new TypeError('session health position is required');
  return {
    id: 'pipeline-watch-session-health', position, variant: 'card', title: health.label,
    // The title already carries the full sentence. Repeating it in the body
    // printed the same line twice inside one card, so the body names the action
    // instead.
    details: [`Action: ${health.actionLabel}`], accessibilityLabel: health.label, interactive: true, pinned: true, protected: true, listCard: true,
    collisionGroup: PIPELINE_WATCH_COLLISION_GROUP,
    activate: () => { onAction?.(health.state); return true; },
  };
}
