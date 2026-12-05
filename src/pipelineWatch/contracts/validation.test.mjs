import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  VALIDATION_ERROR_CODES,
  PipelineWatchContractError,
  clone,
  deepFreeze,
  requireId,
  requireEnum,
  validateTimestamp,
} from './validation.js';

test('shared helpers preserve values, freeze records, and expose stable errors', () => {
  const value = clone({ nested: { id: 'one' } });
  deepFreeze(value);
  assert.equal(Object.isFrozen(value.nested), true);
  assert.equal(requireId('stable', 'id'), 'stable');
  assert.throws(() => requireId('', 'id'), (error) => error instanceof PipelineWatchContractError && error.code === 'id_required' && error.field === 'id');
  assert.throws(() => requireEnum('bad', 'state', ['good']), (error) => error.code === 'enum_invalid');
  assert.throws(() => validateTimestamp('bad', 'createdAt'), (error) => error.code === 'timestamp_invalid');
  assert.ok(VALIDATION_ERROR_CODES.includes('id_required'));
});

test('timestamps accept valid Dates and reject Invalid Dates deliberately', () => {
  assert.doesNotThrow(() => validateTimestamp(new Date('2026-11-23T18:00:00.000Z'), 'capturedAt'));
  assert.throws(() => validateTimestamp(new Date('invalid'), 'capturedAt'), (error) => error.code === 'timestamp_invalid' && error.field === 'capturedAt');
});
