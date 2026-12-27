const ANONYMOUS_NAMES = new Set(['anonymous', 'anon', 'unknown', 'system']);

/**
 * Resolve the identity claimed by a consequential Pipeline Watch action.
 * This is an identity-shaped record, not authentication or authorization.
 */
export function resolveOperatorIdentity(input) {
  const value = typeof input === 'string' ? { operator: input } : (input ?? {});
  const name = String(value.operator ?? value.name ?? '').trim();
  const id = String(value.operatorId ?? value.id ?? name).trim();
  const actor = String(value.actor ?? '').trim();
  if (!name || !id || ANONYMOUS_NAMES.has(name.toLowerCase()) || ANONYMOUS_NAMES.has(id.toLowerCase())) {
    return Object.freeze({ ok: false, code: 'operator_identity_required', field: 'operator', message: 'a named operator identity is required' });
  }
  if (actor && actor !== id && actor !== name) {
    return Object.freeze({ ok: false, code: 'operator_identity_conflict', field: 'actor', message: 'actor does not match the named operator identity' });
  }
  return Object.freeze({ ok: true, identity: Object.freeze({ id, name }) });
}

export const OPERATOR_BOUNDARY = Object.freeze({
  identity: 'each review action carries and stores operator id and name',
  identifier: 'when no separate operator id is supplied, the claimed name is used as the id; it is not a directory identifier',
  refusal: 'missing, anonymous, or conflicting identities are refused before the action is stored',
  trust: 'the identity is caller-claimed, not authenticated or independently verified; callers can still lie',
  authorization: 'this is not an entitlement check and does not replace W6-010 or W6-012 authorized flags',
});
