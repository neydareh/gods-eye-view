import { normalizeSourceHealth } from '../../../server/pipelineWatch/adapters/health.js';
import { createDispatchStatusProcessor } from '../../../server/pipelineWatch/integrations/dispatchStatus.js';
import { createDispatchAdapter } from '../../../server/pipelineWatch/adapters/dispatch.js';

export const FAILURE_SWITCHES = Object.freeze([
  'latency',
  'disconnect',
  'duplicate-callback',
  'stale-source',
  'unavailable-source',
  'dispatch-outcomes',
  'retryable-failure',
]);

function sourceFailure(failure, health, code, retryable) {
  return Object.freeze({ failure, code, retryable, state: health.state, reason: health.reason, observed: true });
}

export function runFailureScenario(failure) {
  if (!FAILURE_SWITCHES.includes(failure)) throw new RangeError(`unknown failure switch ${failure}; expected ${FAILURE_SWITCHES.join(', ')}`);
  if (failure === 'latency') {
    const latencyMs = 250;
    return Object.freeze({ failure, code: 'source_latency', retryable: true, state: 'delayed', latencyMs, observed: latencyMs > 0, message: `source response delayed by ${latencyMs}ms` });
  }
  if (failure === 'disconnect') return sourceFailure(failure, normalizeSourceHealth({ sourceId: 'camera-1', connected: false, lastValidAt: '2026-12-26T18:00:00Z', now: '2026-12-26T18:00:01Z' }), 'source_disconnected', true);
  if (failure === 'stale-source') return sourceFailure(failure, normalizeSourceHealth({ sourceId: 'camera-1', lastValidAt: '2026-12-26T17:58:00Z', now: '2026-12-26T18:00:00Z', staleAfterMs: 60_000 }), 'source_stale', true);
  if (failure === 'unavailable-source') return sourceFailure(failure, normalizeSourceHealth({ sourceId: 'camera-1', enabled: false, lastValidAt: '2026-12-26T18:00:00Z', now: '2026-12-26T18:00:01Z' }), 'source_unavailable', true);
  if (failure === 'duplicate-callback') {
    const processor = createDispatchStatusProcessor();
    const state = { jobs: [{ id: 'job-1', incidentId: 'incident-1', state: 'sent' }], incidents: [{ id: 'incident-1', state: 'new' }] };
    const callback = { id: 'callback-1', providerEventId: 'provider-event-1', jobId: 'job-1', status: 'accepted', receivedAt: '2026-12-26T18:00:00Z' };
    const first = processor.apply(state, callback);
    const second = processor.apply(first, { ...callback, id: 'callback-retry' });
    return Object.freeze({ failure, code: 'duplicate_callback_ignored', retryable: false, state: second.jobs[0].state, callbackCount: second.jobs[0].statusCallbacks.length, idempotent: second === first, observed: second === first });
  }
  let sends = 0;
  const adapter = createDispatchAdapter({ transport: { send: () => { sends += 1; return { accepted: true }; } }, now: () => '2026-12-26T18:00:00Z' });
  const first = adapter.dispatch({ incidentId: 'incident-1', idempotencyKey: 'failure-dispatch', payload: { source: 'pilot' } });
  const acknowledged = adapter.acknowledge({ jobId: first.job.id, receivedAt: '2026-12-26T18:00:01Z', providerEventId: 'provider-ack' });
  const completed = adapter.updateResponse({ jobId: first.job.id, state: 'completed', providerEventId: 'provider-complete' });
  if (failure === 'dispatch-outcomes') return Object.freeze({ failure, code: 'dispatch_outcomes_observed', retryable: false, states: [first.job.state, acknowledged.state, completed.state], sends, observed: true });
  let attempts = 0;
  const retryable = createDispatchAdapter({ transport: { send: () => { attempts += 1; if (attempts === 1) throw new Error('temporary transport outage'); return { accepted: true }; } }, now: () => '2026-12-26T18:00:00Z' });
  const failed = retryable.dispatch({ incidentId: 'incident-1', idempotencyKey: 'retry-dispatch' });
  const retried = retryable.retry('retry-dispatch');
  return Object.freeze({ failure, code: 'dispatch_retryable_failure', retryable: failed.job.state === 'failed', firstState: failed.job.state, retryState: retried.job.state, attempts, observed: failed.job.state === 'failed' && retried.job.state === 'sent' });
}

export const FAILURE_BOUNDARY = Object.freeze({
  latency: 'latency returns a visible delay marker; this helper does not sleep the process',
  retryable: 'retryable is true only for a transient source/transport condition and a retry changes failed to sent',
  duplicate: 'duplicate callback identity is delegated to the existing dispatch-status processor and leaves state unchanged',
  limit: 'these are deterministic fixture switches; they do not test provider timing, network loss, or live control systems',
});
