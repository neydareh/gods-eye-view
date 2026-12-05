import { createAuditEventStore, createAuditEventWriter } from './audit/events.js';
import { applyReview } from '../../src/pipelineWatch/contracts/incident.js';
import { createDispatchJob } from '../../src/pipelineWatch/contracts/dispatch.js';

/** Composition root for one Pipeline Watch operation scope. The store is volatile in-memory state, not durable audit storage. */
export function createPipelineWatchRuntime({ store = createAuditEventStore() } = {}) {
  const auditWriter = createAuditEventWriter({ store });
  return Object.freeze({
    auditStore: store,
    applyReview(incident, review) { return applyReview(incident, review, { auditWriter }); },
    createDispatchJob(job, approval) { return createDispatchJob(job, approval, { auditWriter }); },
  });
}
