import { createDispatchApproval } from '../../../src/pipelineWatch/contracts/dispatch.js';
import { createPipelineWatchRuntime } from '../../../server/pipelineWatch/runtime.js';

export function createMockDispatchAdapter({ runtime = createPipelineWatchRuntime(), now = () => '2026-11-23T18:10:00.000Z' } = {}) {
  const jobsByKey = new Map();
  return Object.freeze({
    dispatch({ incidentId, operator = 'mock-operator', reason = 'Practice dispatch', idempotencyKey }) {
      if (!idempotencyKey || typeof idempotencyKey !== 'string')
        throw new TypeError('idempotencyKey is required');
      const previous = jobsByKey.get(idempotencyKey);
      if (previous) return previous;
      const approvedAt = now();
      const approval = createDispatchApproval({
        schemaVersion: 1,
        id: `approval-${idempotencyKey}`,
        incidentId,
        operator,
        approvedAt,
        reason,
      });
      const job = runtime.createDispatchJob({
        schemaVersion: 1,
        id: `job-${idempotencyKey}`,
        incidentId,
        approvalId: approval.id,
        idempotencyKey,
        state: 'queued',
        createdAt: approvedAt,
      }, approval);
      const result = Object.freeze({
        job,
        fieldUpdate: Object.freeze({ jobId: job.id, state: 'accepted', simulated: true }),
      });
      jobsByKey.set(idempotencyKey, result);
      return result;
    },
    auditEvents() { return runtime.auditStore.list(); },
  });
}
