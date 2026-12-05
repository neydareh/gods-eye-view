import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveStandaloneAuthorization } from './authorization.js';

test('standalone authorization is explicit and fail-closed', () => {
  assert.equal(resolveStandaloneAuthorization(true), true);
  assert.equal(resolveStandaloneAuthorization(false), false);
  assert.equal(resolveStandaloneAuthorization(undefined), false);
  assert.equal(resolveStandaloneAuthorization(() => true), true);
  assert.equal(resolveStandaloneAuthorization(() => false), false);
});
