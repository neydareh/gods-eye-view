/** Shared validation primitives for every Pipeline Watch contract. */
export const VALIDATION_ERROR_CODES = Object.freeze([
  'record_required', 'id_required', 'text_required', 'list_required',
  'list_strings_required', 'enum_invalid', 'timestamp_invalid',
  'confidence_invalid', 'schema_version_invalid', 'incident_mismatch',
  'approval_required', 'approval_mismatch', 'transition_invalid',
]);

export class PipelineWatchContractError extends TypeError {
  constructor(code, field, message) {
    super(message);
    this.name = 'PipelineWatchContractError';
    this.code = code;
    this.field = field;
  }
}

export function fail(code, field, message) {
  throw new PipelineWatchContractError(code, field, message);
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function clone(value) {
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) return value.map(clone);
  if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, clone(entry)]));
  return value;
}

export function deepFreeze(value) {
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;
  for (const entry of Object.values(value)) deepFreeze(entry);
  return Object.freeze(value);
}

export function requireRecord(value, field = 'record') {
  if (!isPlainObject(value)) fail('record_required', field, `${field} must be an object`);
}

export function requireId(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail('id_required', field, `${field} must be a non-empty string`);
  return value;
}

export function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') fail('text_required', field, `${field} must be a non-empty string`);
  return value;
}

export function requireStringList(value, field, required = true) {
  if (!Array.isArray(value) || (required && value.length === 0)) fail('list_required', field, `${field} must be a non-empty array`);
  if (value.some((entry) => typeof entry !== 'string' || entry.trim() === '')) fail('list_strings_required', field, `${field} must contain non-empty strings`);
}

export function requireEnum(value, field, values) {
  if (typeof value !== 'string' || !values.includes(value)) fail('enum_invalid', field, `${field} must be one of ${values.join(', ')}`);
}

export function validateTimestamp(value, field = 'timestamp', message = `${field} must be a valid timestamp`) {
  if (!((value instanceof Date && Number.isFinite(value.getTime())) || (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Date.parse(value))))) fail('timestamp_invalid', field, message);
}

export function requireConfidence(value, field = 'confidence') {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) fail('confidence_invalid', field, `${field} must be a number in [0, 1]`);
}

export const object = isPlainObject;
export const record = requireRecord;
export const id = requireId;
export const text = requireText;
export const list = requireStringList;
export const enumValue = requireEnum;
export const timestamp = validateTimestamp;
export const confidence = requireConfidence;
export const freeze = deepFreeze;
