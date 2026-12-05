import { PIPELINE_WATCH_SCHEMA_VERSION } from './version.js';
import { clone, deepFreeze, fail, requireId, requireRecord, requireText, validateTimestamp } from './validation.js';

export const PIPELINE_WATCH_DISPATCH_JOB_STATES = Object.freeze([
  'queued', 'sent', 'acknowledged', 'failed', 'completed',
]);

const freeze = deepFreeze;
const id = requireId;
const text = requireText;
const timestamp = validateTimestamp;
const record = requireRecord;

export function validateDispatchApproval(approval) {
  record(approval, 'approval');
  if (approval.schemaVersion !== PIPELINE_WATCH_SCHEMA_VERSION) fail('schema_version_invalid', 'schemaVersion', `schemaVersion must be ${PIPELINE_WATCH_SCHEMA_VERSION}`);
  id(approval.id, 'id'); id(approval.incidentId, 'incidentId'); id(approval.operator, 'operator');
  timestamp(approval.approvedAt, 'approvedAt'); text(approval.reason, 'reason');
  return approval;
}

export function validateDispatchJob(job) {
  record(job, 'job');
  if (job.schemaVersion !== PIPELINE_WATCH_SCHEMA_VERSION) fail('schema_version_invalid', 'schemaVersion', `schemaVersion must be ${PIPELINE_WATCH_SCHEMA_VERSION}`);
  id(job.id, 'id'); id(job.incidentId, 'incidentId'); id(job.approvalId, 'approvalId'); id(job.idempotencyKey, 'idempotencyKey');
  if (!PIPELINE_WATCH_DISPATCH_JOB_STATES.includes(job.state)) fail('state_invalid', 'state', `state must be one of ${PIPELINE_WATCH_DISPATCH_JOB_STATES.join(', ')}`);
  timestamp(job.createdAt, 'createdAt');
  return job;
}

export function createDispatchApproval(input) {
  const approval = clone(input); validateDispatchApproval(approval); return freeze(approval);
}

export function createDispatchJob(input, approval, { auditWriter } = {}) {
  if (typeof auditWriter?.append !== 'function') throw new TypeError('createDispatchJob requires an auditWriter');
  const job = clone(input); validateDispatchJob(job);
  if (!approval) fail('approval_required', 'approvalId', 'dispatch job requires an approval reference');
  validateDispatchApproval(approval);
  if (job.approvalId !== approval.id) fail('approval_mismatch', 'approvalId', 'approvalId must reference the supplied approval');
  if (job.incidentId !== approval.incidentId) fail('incident_mismatch', 'incidentId', 'job incidentId must match approval incidentId');
  auditWriter.append({ action: 'dispatch_created', entityType: 'dispatch', entityId: job.id, incidentId: job.incidentId, actor: approval.operator, occurredAt: job.createdAt });
  return freeze(job);
}

export const createDispatchApprovalRecord = createDispatchApproval;
export const createDispatchJobRecord = createDispatchJob;
export const validateDispatchApprovalRecord = validateDispatchApproval;
export const validateDispatchJobRecord = validateDispatchJob;
