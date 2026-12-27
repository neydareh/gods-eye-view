import { PIPELINE_WATCH_COLLISION_GROUP } from './collisionGroup.js';

export const DRONE_MISSIONS_LAYER_ID = 'pipeline-watch-drone-missions';

const labels = Object.freeze({
  requested: 'Requested',
  accepted: 'Active',
  launched: 'Active',
  completed: 'Completed',
  failed: 'Failed',
});

export function createDroneMissionLayer({ source, onChange } = {}) {
  if (!source?.missionId || !source?.segmentId || typeof source.subscribe !== 'function')
    throw new TypeError('drone mission source must expose missionId, segmentId and subscribe');
  let lastEvent = { state: source.state ?? 'requested' };
  const unsubscribe = source.subscribe((event) => {
    lastEvent = event;
    onChange?.(event);
  });
  const entries = ({ visibleSegments = [], positionFor } = {}) => {
    const segment = visibleSegments.find((candidate) => candidate.id === source.segmentId);
    if (!segment) return [];
    const state = labels[lastEvent.state] ? lastEvent.state : 'requested';
    return [{
      id: `drone-mission-${source.missionId}`,
      position: positionFor?.(segment),
      variant: 'card',
      title: `Drone mission · ${labels[state]}`,
      details: [`Mission: ${source.missionId}`, `Status: ${labels[state]}`, `Source: ${source.media?.locator ?? 'drone adapter'}`],
      accessibilityLabel: `Drone mission ${labels[state]}`,
      interactive: true,
      pinned: true,
      protected: true,
      listCard: true,
      collisionGroup: PIPELINE_WATCH_COLLISION_GROUP,
      activate: () => true,
    }];
  };
  return Object.freeze({
    id: DRONE_MISSIONS_LAYER_ID,
    entries,
    status: () => labels[lastEvent.state] ?? 'Requested',
    destroy: unsubscribe,
  });
}

export { labels as DRONE_MISSION_STATUS_LABELS };
