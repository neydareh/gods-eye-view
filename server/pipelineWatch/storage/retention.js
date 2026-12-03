export function withRetention(evidence, { policy = 'standard', expiresAt, state = 'active' } = {}) {
  if (!evidence?.id || !expiresAt || !Number.isFinite(Date.parse(expiresAt))) throw new TypeError('evidence id and valid expiry are required');
  return Object.freeze({ ...evidence, retention: Object.freeze({ policy, expiresAt, state }) });
}

export function cleanupExpired(records, now) {
  const instant = Date.parse(now); if (!Number.isFinite(instant)) throw new TypeError('valid cleanup time is required');
  return records.map((record) => record.retention && record.retention.state !== 'expired' && Date.parse(record.retention.expiresAt) <= instant
    ? Object.freeze({ ...record, retention: Object.freeze({ ...record.retention, state: 'expired', processedAt: new Date(instant).toISOString() }) })
    : record);
}
