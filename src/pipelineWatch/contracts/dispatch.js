import { PIPELINE_WATCH_SCHEMA_VERSION } from './version.js';
import { PipelineWatchContractError } from './pipeline.js';

export const PIPELINE_WATCH_DISPATCH_JOB_STATES = Object.freeze([
  'queued', 'sent', 'acknowledged', 'failed', 'completed',
]);

function fail(code, field, message) {
  throw new PipelineWatchContractError(code, field, message);
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (object(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
  return value;
}

function freeze(value) {
  if (value === null || typeof value !== 'object') return value;
  for (const entry of Object.values(value)) freeze(entry);
  return Object.freeze(value);
}

function id(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail('id_required', field, `${field} must be a non-empty string`);
}

function text(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail('text_required', field, `${field} must be a non-empty string`);
}

function timestamp(value, field) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) fail('timestamp_invalid', field, `${field} must be a valid timestamp`);
}

function record(value, field) {
  if (!object(value)) fail('record_required', field, `${field} must be an object`);
}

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

export function createDispatchJob(input, approval) {
  const job = clone(input); validateDispatchJob(job);
  if (!approval) fail('approval_required', 'approvalId', 'dispatch job requires an approval reference');
  validateDispatchApproval(approval);
  if (job.approvalId !== approval.id) fail('approval_mismatch', 'approvalId', 'approvalId must reference the supplied approval');
  if (job.incidentId !== approval.incidentId) fail('incident_mismatch', 'incidentId', 'job incidentId must match approval incidentId');
  return freeze(job);
}

export const createDispatchApprovalRecord = createDispatchApproval;
export const createDispatchJobRecord = createDispatchJob;
export const validateDispatchApprovalRecord = validateDispatchApproval;
export const validateDispatchJobRecord = validateDispatchJob;
