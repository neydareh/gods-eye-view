const SECRET_NAMES = Object.freeze(new Set([
  'apiKey', 'authorization', 'clientSecret', 'credentials', 'password', 'secret', 'token',
]));

const SOURCE_SECRET_FIELDS = Object.freeze({
  camera: 'nested source configuration fields: apiKey, authorization, credentials, password, secret, token',
  scada: 'nested source configuration fields: apiKey, authorization, credentials, password, secret, token',
  drone: 'nested source configuration fields: apiKey, authorization, credentials, password, secret, token',
  dispatch: 'nested source configuration fields: apiKey, authorization, credentials, password, secret, token',
});

function strip(value) {
  if (Array.isArray(value)) return value.map(strip);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !SECRET_NAMES.has(key) && !/(api[_-]?key|authorization|client[_-]?secret|credential|password|secret|token)/i.test(key))
    .map(([key, child]) => [key, strip(child)]));
}

/**
 * Browser configuration boundary. It sanitizes the actual source record that
 * a caller is about to serialize for the browser. This does not inspect or
 * protect other outbound paths.
 */
export function browserPayloadForSource(kind, sourceRecord) {
  const sourceKind = String(kind ?? '').trim().toLowerCase();
  if (!Object.hasOwn(SOURCE_SECRET_FIELDS, sourceKind)) throw new TypeError(`unknown source kind: ${kind}`);
  return Object.freeze(strip(sourceRecord));
}

export function secretBoundary() {
  return Object.freeze({
    fields: SOURCE_SECRET_FIELDS,
    currentRecords: 'the pipeline fixtures currently carry identifiers and public status, not provider credentials; no camera, SCADA, drone, or dispatch source configuration is currently sent to the browser, so this is a preventive boundary',
    behavior: 'secret-bearing fields are omitted recursively by field name, not by scanning values; a secret under an unexpected field name can pass through, and this boundary does not protect other paths',
    browserDefine: 'the build browser payload contains only the three existing define names: GOOGLE_MAPS_API_KEY, CESIUM_ION_TOKEN, and PIPELINE_WATCH_AUTHORIZED; source secrets are not added',
    evidence: 'the returned object is the payload to serialize, not a boolean cleanliness guess',
  });
}

export { SOURCE_SECRET_FIELDS };
