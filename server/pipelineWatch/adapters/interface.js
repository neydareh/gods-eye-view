import { createObservation } from '../../../src/pipelineWatch/contracts/observation.js';
import { createFixtureClock } from '../../../src/pipelineWatch/testing/clock.js';

export const SOURCE_ADAPTER_STATES = Object.freeze(['stopped', 'starting', 'healthy', 'degraded', 'unavailable']);

export class SourceAdapterError extends Error {
  constructor(code, message) { super(message); this.name = 'SourceAdapterError'; this.code = code; }
}

/**
 * Source boundary shared by camera, thermal, SCADA, and drone adapters.
 * Lifecycle is start/stop, health is independent from observation delivery,
 * and every delivered observation is validated before subscribers receive it.
 */
export function createSourceAdapter({ id, source, clock = createFixtureClock(), onObservation } = {}) {
  if (typeof id !== 'string' || id.trim() === '') throw new SourceAdapterError('id_required', 'adapter id is required');
  if (typeof source !== 'object' || source === null) throw new SourceAdapterError('source_required', 'adapter source metadata is required');
  let state = 'stopped'; let reason = null; let startedAt = null; let stoppedAt = null;
  const subscribers = new Set();
  if (onObservation !== undefined) {
    if (typeof onObservation !== 'function') throw new SourceAdapterError('handler_invalid', 'onObservation must be a function');
    subscribers.add(onObservation);
  }
  const health = () => ({ adapterId: id, sourceId: source.sourceId, state, reason, startedAt, stoppedAt, checkedAt: clock.timestamp() });
  const start = () => { state = 'healthy'; reason = null; startedAt = clock.timestamp(); stoppedAt = null; return health(); };
  const stop = () => { subscribers.clear(); state = 'stopped'; stoppedAt = clock.timestamp(); return health(); };
  const setHealth = (nextState, nextReason = null) => {
    if (!SOURCE_ADAPTER_STATES.includes(nextState) || nextState === 'starting' || nextState === 'stopped') throw new SourceAdapterError('health_state_invalid', 'health state must be healthy, degraded, or unavailable');
    state = nextState; reason = nextReason; return health();
  };
  const subscribe = (handler) => { if (typeof handler !== 'function') throw new SourceAdapterError('handler_invalid', 'observation subscriber must be a function'); subscribers.add(handler); return () => subscribers.delete(handler); };
  const emit = (input) => {
    if (state !== 'healthy' && state !== 'degraded') throw new SourceAdapterError('adapter_unavailable', `adapter ${id} is ${state}`);
    const observation = createObservation(input); subscribers.forEach((handler) => handler(observation)); return observation;
  };
  return Object.freeze({ id, source: Object.freeze({ ...source }), start, stop, health, setHealth, subscribe, emit });
}

export const createAdapter = createSourceAdapter;
