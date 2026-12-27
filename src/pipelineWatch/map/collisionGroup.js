/**
 * One collision domain for every Pipeline Watch overlay entry.
 *
 * The world overlay separates entries that share a collision group and lets
 * entries in different groups overlap freely. A session-health card, a drone
 * mission, a zone form and a segment label anchored to the same practice
 * segment therefore printed on top of each other: same place on the map, four
 * different domains, no separation. Sharing this one group is what makes the
 * renderer stack them instead.
 */
export const PIPELINE_WATCH_COLLISION_GROUP = 'pipeline-watch';
