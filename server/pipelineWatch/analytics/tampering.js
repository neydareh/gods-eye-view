const PATTERNS = Object.freeze({ digging: ['ground_disturbance', 'heavy_equipment'], tampering: ['barrier_open', 'person'] });

export function detectTampering(detections, { pattern = 'digging' } = {}) {
  const required = PATTERNS[pattern]; if (!required) throw new RangeError(`unknown tampering pattern: ${pattern}`);
  const found = new Map(detections.map((detection) => [detection.kind, detection]));
  if (required.some((kind) => !found.has(kind))) return null;
  return { type: 'tampering', pattern, detectedAt: detections.map((detection) => detection.detectedAt).sort()[0], evidence: detections.flatMap((detection) => detection.evidence ?? []), sourceDetections: required.map((kind) => found.get(kind).id) };
}
