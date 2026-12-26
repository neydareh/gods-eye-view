import {
  createDispatchApproval,
  PIPELINE_WATCH_DISPATCH_JOB_STATES,
} from '../../../src/pipelineWatch/contracts/dispatch.js';
import { createPipelineWatchRuntime } from '../runtime.js';

const states = new Set(PIPELINE_WATCH_DISPATCH_JOB_STATES);

function fingerprint(input) {
  return JSON.stringify({
    incidentId: input.incidentId,
    operator: input.operator ?? 'dispatch-operator',
    reason: input.reason ?? 'Dispatch approved',
    payload: input.payload ?? null,
  });
}

function transportResult(result, job) {
  return result && typeof result === 'object'
    ? { ...result, job }
    : { result, job };
}

export function createDispatchAdapter({
  transport = {},
  runtime = createPipelineWatchRuntime(),
  now = () => new Date().toISOString(),
} = {}) {
  if (
    typeof transport.send !== 'function' &&
    typeof transport.dispatch !== 'function'
  )
    throw new TypeError('dispatch transport requires send or dispatch');
  if (typeof now !== 'function')
    throw new TypeError('dispatch clock must be a function');
  const jobsByKey = new Map();
  const jobsById = new Map();

  const saveJob = (job, metadata) => {
    const record = { ...metadata, job: Object.freeze({ ...job }) };
    jobsByKey.set(job.idempotencyKey, record);
    jobsById.set(job.id, record);
    return record;
  };

  const send = (record) => {
    try {
      const result =
        typeof transport.send === 'function'
          ? transport.send(record.job)
          : transport.dispatch(record.input);
      const carrierJob =
        result?.job && typeof result.job === 'object' ? result.job : record.job;
      const sent = { ...carrierJob, ...record.job, state: 'sent' };
      saveJob(sent, record);
      return transportResult(result, sent);
    } catch (error) {
      const failed = { ...record.job, state: 'failed' };
      saveJob(failed, { ...record, error });
      return { job: failed, error };
    }
  };

  const dispatch = (input = {}) => {
    if (!input.idempotencyKey || typeof input.idempotencyKey !== 'string')
      throw new TypeError('idempotencyKey is required');
    const key = input.idempotencyKey;
    const existing = jobsByKey.get(key);
    const nextFingerprint = fingerprint(input);
    if (existing) {
      if (existing.fingerprint !== nextFingerprint)
        throw new Error(
          `idempotency key ${key} was reused with different content`,
        );
      return { job: existing.job, reused: true };
    }
    const approvedAt = now();
    const approval = createDispatchApproval({
      schemaVersion: 1,
      id: `approval-${key}`,
      incidentId: input.incidentId,
      operator: input.operator ?? 'dispatch-operator',
      approvedAt,
      reason: input.reason ?? 'Dispatch approved',
    });
    const job = runtime.createDispatchJob(
      {
        schemaVersion: 1,
        id: `job-${key}`,
        incidentId: input.incidentId,
        approvalId: approval.id,
        idempotencyKey: key,
        state: 'queued',
        createdAt: approvedAt,
        payload: input.payload ?? null,
      },
      approval,
    );
    return send(
      saveJob(job, {
        fingerprint: nextFingerprint,
        approval,
        input: { ...input },
      }),
    );
  };

  const retry = (idempotencyKey) => {
    const record = jobsByKey.get(idempotencyKey);
    if (!record)
      throw new Error(`dispatch job not found for ${idempotencyKey}`);
    if (record.job.state !== 'failed') return { job: record.job, reused: true };
    return send(record);
  };

  const acknowledge = ({ jobId, receivedAt = now(), ...details } = {}) => {
    const record = jobsById.get(jobId);
    if (!record) throw new Error(`dispatch job not found for ${jobId}`);
    const job = {
      ...record.job,
      state: 'acknowledged',
      acknowledgement: { receivedAt, ...details },
    };
    saveJob(job, record);
    return job;
  };

  const updateResponse = ({ jobId, state = 'completed', ...response } = {}) => {
    const record = jobsById.get(jobId);
    if (!record) throw new Error(`dispatch job not found for ${jobId}`);
    if (!states.has(state))
      throw new Error(
        `response state must be one of ${[...states].join(', ')}`,
      );
    const job = {
      ...record.job,
      state,
      response: Object.freeze({ ...response }),
    };
    saveJob(job, record);
    return job;
  };

  return Object.freeze({ dispatch, retry, acknowledge, updateResponse });
}

export const createAdapter = createDispatchAdapter;
