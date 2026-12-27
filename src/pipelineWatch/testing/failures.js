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

function sourceFailure(failure, health, code, retryable, reason = health.reason) {
  return Object.freeze({ failure, code, retryable, state: health.state, reason, observed: true });
}

export function runFailureScenario(failure, { clock, wait } = {}) {
  if (!FAILURE_SWITCHES.includes(failure)) throw new RangeError(`unknown failure switch ${failure}; expected ${FAILURE_SWITCHES.join(', ')}`);
  if (failure === 'latency') {
    if ((clock === undefined) !== (wait === undefined)) {
      throw new TypeError('latency_seams_required: clock and wait must be supplied together');
    }
    const requestedLatencyMs = 250;
    let virtualTime = 0;
    const readClock = clock ?? (() => virtualTime);
    const applyWait = wait ?? ((ms) => { virtualTime += ms; });
    const startedAt = readClock();
    applyWait(requestedLatencyMs);
    const elapsedMs = Math.max(0, readClock() - startedAt);
    const observed = elapsedMs >= requestedLatencyMs;
    return Object.freeze({ failure, code: observed ? 'source_latency' : 'latency_not_observed', retryable: true, state: observed ? 'delayed' : 'instant', requestedLatencyMs, elapsedMs, observed, message: observed ? `source response delayed by ${elapsedMs}ms` : `latency switch requested ${requestedLatencyMs}ms but caller observed only ${elapsedMs}ms` });
  }
  if (failure === 'disconnect') return sourceFailure(failure, normalizeSourceHealth({ sourceId: 'camera-1', connected: false, lastValidAt: '2026-12-26T18:00:00Z', now: '2026-12-26T18:00:01Z' }), 'source_disconnected', true);
  if (failure === 'stale-source') return sourceFailure(failure, normalizeSourceHealth({ sourceId: 'camera-1', lastValidAt: '2026-12-26T17:58:00Z', now: '2026-12-26T18:00:00Z', staleAfterMs: 60_000 }), 'source_stale', true);
  if (failure === 'unavailable-source') return sourceFailure(failure, normalizeSourceHealth({ sourceId: 'camera-1', enabled: false, lastValidAt: '2026-12-26T18:00:00Z', now: '2026-12-26T18:00:01Z' }), 'source_unavailable', false, 'source is disabled; configuration change is required before retry');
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
  latency: 'latency returns a visible delay marker without claiming provider timing; default virtual time or injected clock and wait are measured together, and a lone seam is refused',
  retryable: 'retryable is true only for a transient source/transport condition; a disabled source is configuration-required and not retryable; a transport retry changes failed to sent',
  duplicate: 'duplicate callback identity is delegated to the existing dispatch-status processor and leaves state unchanged',
  limit: 'these are deterministic fixture switches; they do not test provider timing, network loss, or live control systems',
});
