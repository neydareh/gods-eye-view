import assert from 'node:assert/strict';
import test from 'node:test';
import { createEvidencePanel } from '../incidents/evidence.js';
import { createPrivacyMask, PRIVACY_BOUNDARY, PRIVACY_EVIDENCE_KINDS, privacyMaskLine } from '../privacy/masks.js';

test('one normalized mask is rendered consistently for every evidence path', () => {
  const result = createPrivacyMask({ id: 'mask-yard', region: { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }, appliesTo: 'all' });
  assert.equal(result.accepted, true);
  assert.deepEqual(result.mask.appliesTo, PRIVACY_EVIDENCE_KINDS);
  const records = [
    { id: 'visual-1', cameraId: 'camera-1' },
    { id: 'thermal-1', thermalSensorId: 'thermal-1' },
    { id: 'scada-1', alarmId: 'alarm-1' },
    { id: 'drone-1', missionId: 'mission-1' },
    { id: 'field-1', fieldReportId: 'report-1' },
  ];
  for (const record of records) assert.match(privacyMaskLine(record, [result]), /Privacy mask: mask-yard applied/);
  assert.match(privacyMaskLine(records[0], []), /Privacy mask: none applied/);
  const visualOnly = createPrivacyMask({ id: 'mask-visual', region: { x: 0, y: 0, width: 0.5, height: 0.5 }, appliesTo: 'visual' });
  assert.match(privacyMaskLine(records[1], [visualOnly]), /mask-visual covers visual; none covers thermal/);
  let details;
  createEvidencePanel({ overlayHost: { setRouteDetails(value) { details = value; } }, masks: [result] }).open({ id: 'incident-1', evidenceIds: records.map((record) => record.id) }, records);
  assert.equal(details.lines.filter((line) => line.startsWith('Privacy mask: mask-yard')).length, 5);
  assert.ok(details.lines.some((line) => line.includes('x=0.1, y=0.2, width=0.3, height=0.4')));
  assert.match(PRIVACY_BOUNDARY.limit, /not redacted/);
});

test('a missing or invalid region is refused instead of silently masking', () => {
  const missing = createPrivacyMask({ id: 'missing' });
  assert.equal(missing.accepted, false);
  assert.equal(missing.code, 'mask_region_required');
  const invalid = createPrivacyMask({ id: 'outside', region: { x: 0.9, y: 0, width: 0.2, height: 0.2 } });
  assert.equal(invalid.accepted, false);
  assert.equal(invalid.code, 'mask_region_invalid');
  for (const appliesTo of [[], ['thermals']]) {
    const refusal = createPrivacyMask({ id: 'bad-coverage', region: { x: 0, y: 0, width: 0.2, height: 0.2 }, appliesTo });
    assert.equal(refusal.accepted, false);
    assert.equal(refusal.code, appliesTo.length ? 'mask_kind_unknown' : 'mask_coverage_required');
  }
  const bareKind = createPrivacyMask({ id: 'thermal-only', region: { x: 0, y: 0, width: 0.2, height: 0.2 }, appliesTo: 'thermal' });
  assert.equal(bareKind.accepted, true);
  assert.deepEqual(bareKind.mask.appliesTo, ['thermal']);
});
