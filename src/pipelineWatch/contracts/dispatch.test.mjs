import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDispatchApproval, createDispatchJob, PIPELINE_WATCH_DISPATCH_JOB_STATES } from './dispatch.js';
import { createAuditEventWriter } from '../../../server/pipelineWatch/audit/events.js';

const dispatchJob = (input, approval) => createDispatchJob(input, approval, { auditWriter: createAuditEventWriter() });

const approval = {
  schemaVersion: 1, id: 'approval-001', incidentId: 'incident-001', operator: 'operator-1',
  approvedAt: '2026-11-23T18:05:00.000Z', reason: 'Dispatch field response',
};
const job = {
  schemaVersion: 1, id: 'job-001', incidentId: 'incident-001', approvalId: 'approval-001',
  idempotencyKey: 'incident-001-dispatch-1', state: 'queued', createdAt: '2026-11-23T18:05:01.000Z',
};

test('creates immutable approval and job records', () => {
  const createdApproval = createDispatchApproval(approval);
  const createdJob = dispatchJob(job, createdApproval);
  assert.deepEqual(createdApproval, approval);
  assert.deepEqual(createdJob, job);
  assert.equal(Object.isFrozen(createdApproval), true);
  assert.equal(Object.isFrozen(createdJob), true);
  assert.deepEqual(PIPELINE_WATCH_DISPATCH_JOB_STATES, ['queued', 'sent', 'acknowledged', 'failed', 'completed']);
});

test('rejects missing, mismatched, and repeated dispatch references', () => {
  const createdApproval = createDispatchApproval(approval);
  const firstJob = dispatchJob(job, createdApproval);
  const repeatedJob = dispatchJob({ ...job }, createdApproval);
  assert.deepEqual(repeatedJob, firstJob);
  assert.equal(repeatedJob.idempotencyKey, job.idempotencyKey);
  assert.throws(() => createDispatchJob(job, undefined, { auditWriter: createAuditEventWriter() }), /requires an approval reference/);
  assert.throws(() => dispatchJob({ ...job, approvalId: 'approval-other' }, createdApproval), /approvalId must reference/);
  assert.throws(() => dispatchJob({ ...job, incidentId: 'incident-other' }, createdApproval), /job incidentId must match/);
  assert.throws(() => createDispatchApproval({ ...approval, reason: '' }), /reason must be a non-empty string/);
  assert.throws(() => dispatchJob({ ...job, idempotencyKey: '' }, createdApproval), /idempotencyKey must be a non-empty string/);
});
