export const PRIVACY_EVIDENCE_KINDS = Object.freeze(['visual', 'thermal', 'SCADA', 'drone', 'field']);

function validNumber(value) { return Number.isFinite(value); }

export function createPrivacyMask({ id, region, appliesTo = PRIVACY_EVIDENCE_KINDS } = {}) {
  if (!region || !['x', 'y', 'width', 'height'].every((key) => validNumber(region[key]))) {
    return Object.freeze({ accepted: false, code: 'mask_region_required', message: 'privacy mask requires x, y, width, and height in normalized view coordinates' });
  }
  if (region.x < 0 || region.y < 0 || region.width <= 0 || region.height <= 0 || region.x + region.width > 1 || region.y + region.height > 1) {
    return Object.freeze({ accepted: false, code: 'mask_region_invalid', message: 'privacy mask region must fit normalized view coordinates from 0 to 1' });
  }
  const requestedKinds = appliesTo === 'all' ? [...PRIVACY_EVIDENCE_KINDS] : typeof appliesTo === 'string' ? [appliesTo] : Array.isArray(appliesTo) ? appliesTo : [];
  if (!requestedKinds.length) return Object.freeze({ accepted: false, code: 'mask_coverage_required', message: 'privacy mask requires at least one evidence kind' });
  const unknownKind = requestedKinds.find((kind) => !PRIVACY_EVIDENCE_KINDS.includes(kind));
  if (unknownKind) return Object.freeze({ accepted: false, code: 'mask_kind_unknown', message: `privacy mask does not cover unknown evidence kind ${unknownKind}` });
  const kinds = [...new Set(requestedKinds)];
  return Object.freeze({ accepted: true, mask: Object.freeze({ id: String(id ?? 'mask-1'), region: Object.freeze({ ...region }), appliesTo: Object.freeze(kinds) }) });
}

function evidenceKind(record) {
  if (record?.thermalSensorId || record?.thermalId || record?.sourceKind === 'thermal') return 'thermal';
  if (record?.alarmId || record?.tag || record?.scadaTag || record?.sourceKind === 'scada') return 'SCADA';
  if (record?.cameraId || record?.camera || record?.frameId || record?.sourceKind === 'camera') return 'visual';
  if (record?.missionId || record?.flightId || record?.sourceKind === 'drone') return 'drone';
  if (record?.reportId || record?.fieldReportId || record?.sourceKind === 'field') return 'field';
  return 'unknown';
}

export function privacyMaskLine(record, masks = []) {
  const kind = evidenceKind(record);
  const match = masks.find((candidate) => candidate?.accepted ? candidate.mask.appliesTo.includes(kind) : candidate?.appliesTo?.includes(kind));
  if (!match) {
    const acceptedMasks = masks.filter((candidate) => candidate?.accepted && candidate.mask?.appliesTo?.length).map((candidate) => candidate.mask);
    if (!acceptedMasks.length) return 'Privacy mask: none applied';
    const names = acceptedMasks.map((mask) => `${mask.id} covers ${mask.appliesTo.join(', ')}`).join('; ');
    return `Privacy mask: ${names}; none covers ${kind}`;
  }
  const mask = match.mask ?? match;
  const { x, y, width, height } = mask.region;
  return `Privacy mask: ${mask.id} applied to ${kind} region x=${x}, y=${y}, width=${width}, height=${height}`;
}

export const PRIVACY_BOUNDARY = Object.freeze({
  model: 'a mask is a normalized-view rectangle with x, y, width, and height from 0 to 1',
  coverage: 'the policy covers visual, thermal, SCADA, drone, and field evidence when appliesTo is all',
  empty: 'a missing or invalid region, empty coverage, or unknown evidence kind is refused; it never becomes a full-screen mask or a silent no-op',
  limit: 'this is a rendering policy only; underlying evidence payloads and coordinates are not redacted server-side',
});
