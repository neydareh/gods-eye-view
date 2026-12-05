/** Resolve the one explicit standalone startup entitlement. Missing means deny. */
export function resolveStandaloneAuthorization(authorization) {
  if (typeof authorization === 'boolean') return authorization;
  if (typeof authorization === 'function') return authorization() === true;
  return false;
}
