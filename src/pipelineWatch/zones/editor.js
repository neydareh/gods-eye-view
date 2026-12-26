import { evaluateZoneSchedule } from '../../../server/pipelineWatch/analytics/schedules.js';

export const ZONE_EDITOR_STORAGE = 'memory-only';
const copy = (value) => structuredClone(value);

export function createZoneEditor({ zones = [], now = () => new Date().toISOString() } = {}) {
  const zonesById = new Map();
  let visibleSegmentIds = new Set();
  const list = () => Object.freeze([...zonesById.values()].map(copy));
  const read = (id) => {
    const zone = zonesById.get(id);
    if (!zone || !visibleSegmentIds.has(zone.segmentId)) throw new Error(`zone ${id} is not visible`);
    return zone;
  };
  const sync = (nextZones = [], visibleSegments = []) => {
    visibleSegmentIds = new Set(visibleSegments.map((segment) => segment.id));
    for (const [id, zone] of zonesById) if (!visibleSegmentIds.has(zone.segmentId)) zonesById.delete(id);
    for (const zone of nextZones) {
      if (visibleSegmentIds.has(zone.segmentId) && !zonesById.has(zone.id)) zonesById.set(zone.id, copy(zone));
    }
    return list();
  };
  const result = (zone, action) => Object.freeze({
    action,
    zone: Object.freeze(copy(zone)),
    storage: ZONE_EDITOR_STORAGE,
    message: `Zone ${zone.name ?? zone.id} ${action}. Changes live in memory only and will not survive a reload.`,
  });
  const create = (input = {}) => {
    if (!visibleSegmentIds.has(input.segmentId)) throw new Error(`segment ${input.segmentId} is not visible`);
    if (!input.id || zonesById.has(input.id)) throw new Error('zone id must be unique');
    if (!String(input.name ?? '').trim()) throw new Error('zone name is required');
    if (!input.geometry) throw new Error('zone geometry is required');
    const zone = { ...copy(input), enabled: input.enabled !== false };
    zonesById.set(zone.id, zone);
    return result(zone, 'created');
  };
  const edit = (id, changes = {}) => {
    const current = read(id);
    const next = { ...current, ...copy(changes), id: current.id, segmentId: current.segmentId };
    zonesById.set(id, next);
    return result(next, 'updated');
  };
  const disable = (id) => {
    const current = read(id);
    const next = { ...current, enabled: false };
    zonesById.set(id, next);
    return result(next, 'disabled');
  };
  const schedule = (id, scheduleDefinition) => {
    const current = read(id);
    const next = { ...current, schedule: copy(scheduleDefinition) };
    zonesById.set(id, next);
    return result(next, 'scheduled');
  };
  const snooze = (id, until) => {
    const current = read(id);
    const next = { ...current, snoozeUntil: until };
    zonesById.set(id, next);
    return result(next, 'snoozed');
  };
  const evaluate = (id) => evaluateZoneSchedule(read(id), new Date(now()));
  sync(zones, []);
  return Object.freeze({ sync, list, create, edit, disable, schedule, snooze, evaluate, storage: ZONE_EDITOR_STORAGE });
}
