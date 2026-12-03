import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDispatchApproval, createDispatchJob, PIPELINE_WATCH_DISPATCH_JOB_STATES } from './dispatch.js';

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
  const createdJob = createDispatchJob(job, createdApproval);
  assert.deepEqual(createdApproval, approval);
  assert.deepEqual(createdJob, job);
  assert.equal(Object.isFrozen(createdApproval), true);
  assert.equal(Object.isFrozen(createdJob), true);
  assert.deepEqual(PIPELINE_WATCH_DISPATCH_JOB_STATES, ['queued', 'sent', 'acknowledged', 'failed', 'completed']);
});

test('rejects missing, mismatched, and repeated dispatch references', () => {
  const createdApproval = createDispatchApproval(approval);
  const firstJob = createDispatchJob(job, createdApproval);
  const repeatedJob = createDispatchJob({ ...job }, createdApproval);
  assert.deepEqual(repeatedJob, firstJob);
  assert.equal(repeatedJob.idempotencyKey, job.idempotencyKey);
  assert.throws(() => createDispatchJob(job), /requires an approval reference/);
  assert.throws(() => createDispatchJob({ ...job, approvalId: 'approval-other' }, createdApproval), /approvalId must reference/);
  assert.throws(() => createDispatchJob({ ...job, incidentId: 'incident-other' }, createdApproval), /job incidentId must match/);
  assert.throws(() => createDispatchApproval({ ...approval, reason: '' }), /reason must be a non-empty string/);
  assert.throws(() => createDispatchJob({ ...job, idempotencyKey: '' }, createdApproval), /idempotencyKey must be a non-empty string/);
});
