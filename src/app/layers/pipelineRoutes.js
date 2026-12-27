import * as Cesium from 'cesium';
import practiceRoute from '../../../data/pipeline-fixtures/routes/practice-route.json' with { type: 'json' };
import { createRouteLayer } from '../../pipelineWatch/map/routes.js';
import { createPipelineMarkers } from '../../pipelineWatch/map/markers.js';
import { createRouteDetailsPanel } from '../../pipelineWatch/map/routeDetails.js';
import { createSegmentDetailsPanel } from '../../pipelineWatch/map/segmentDetails.js';
import { createCoverageLayer, PIPELINE_COVERAGE_LAYER_ID } from '../../pipelineWatch/map/coverage.js';
import { createZoneEditor, ZONE_EDITOR_STORAGE } from '../../pipelineWatch/zones/editor.js';
import { createScadaFocus } from '../../pipelineWatch/integrations/scadaFocus.js';
import { createDroneMissionLayer, DRONE_MISSIONS_LAYER_ID } from '../../pipelineWatch/map/droneMissions.js';
import { createScadaAdapter } from '../../../server/pipelineWatch/adapters/scada.js';
import { createDroneAdapter } from '../../../server/pipelineWatch/adapters/drone.js';
import droneMissionFixture from '../../../data/pipeline-fixtures/drones/mission-replay.json' with { type: 'json' };
import { PIPELINE_LOD_LEVELS, resolvePipelineLod } from '../../pipelineWatch/map/lod.js';
import { filterVisiblePipelineData } from '../../pipelineWatch/access/visibility.js';
import { composeSessionHealth, createSessionHealthEntry, deriveSessionHealth } from '../../pipelineWatch/health/session.js';
import { validatePipeline, validateSegment } from '../../pipelineWatch/contracts/pipeline.js';
import { PIPELINE_WATCH_COLLISION_GROUP } from '../../pipelineWatch/map/collisionGroup.js';
import { overlayHost as defaultOverlayHost } from './overlayHost.js';

export const PIPELINE_ROUTES_LAYER_ID = 'pipeline-watch-routes';
export const PIPELINE_SESSION_HEALTH_LAYER_ID = 'pipeline-watch-session-health';
export const PIPELINE_ZONES_LAYER_ID = 'pipeline-watch-zones';
export const PIPELINE_SCADA_LAYER_ID = 'pipeline-watch-scada';

function practiceRouteSource() {
  const pipeline = Object.freeze({ ...practiceRoute.pipeline });
  const segments = Object.freeze(practiceRoute.segments.map((segment) => Object.freeze({ ...segment })));
  validatePipeline(pipeline);
  for (const segment of segments) validateSegment(segment, pipeline);
  return Object.freeze({
    label: 'Pipeline Watch practice route',
    getSnapshot: async () => ({ pipelines: [pipeline], segments }),
  });
}

function positionsForGeometry(geometry) {
  const lines = geometry.type === 'MultiLineString' ? geometry.coordinates : [geometry.coordinates];
  return lines.flatMap((line) => Cesium.Cartesian3.fromDegreesArray(line.flat()));
}

function firstCoordinate(geometry) {
  return geometry.type === 'MultiLineString'
    ? geometry.coordinates[0][0]
    : geometry.coordinates[0];
}

/** Register Pipeline Watch route geometry with the application's real layer lifecycle. */
export function createApplicationPipelineRoutes({
  source = practiceRouteSource(),
  callerContext,
  overlayHost = defaultOverlayHost,
  routeDetails,
  scadaSource = createScadaAdapter(),
  droneSource = createDroneAdapter(droneMissionFixture),
} = {}) {
  if (typeof source?.getSnapshot !== 'function')
    throw new TypeError('Pipeline routes require a snapshot source');
  // Application callers must opt in explicitly; missing context is fail-closed.
  const resolvedCallerContext = callerContext ?? { authorization: false };
  let viewer = null;
  let dataSource = null;
  let routeLayer = null;
  let enabled = false;
  let count = 0;
  let lastUpdate = null;
  let error = null;
  let lastVisiblePipelines = [];
  let lastVisibleSegments = [];
  // A layer can be enabled before Cesium has published a camera height. Keep
  // the established route representation until the first measured frame.
  let lodLevel = PIPELINE_LOD_LEVELS.ROUTE;
  let selectedId = null;
  let selectedPipelineId = null;
  let lastOverlaySignature = null;
  const detailsPanel = routeDetails ?? createRouteDetailsPanel({
    onSelect: (details) => overlayHost.setRouteDetails?.(details),
  });
  const segmentDetailsPanel = createSegmentDetailsPanel({
    onSelect: (details) => overlayHost.setRouteDetails?.(details),
  });
  const coverageLayer = createCoverageLayer();
  const zoneEditor = createZoneEditor();
  const scadaFocus = createScadaFocus({
    onMapContext: ({ mapping, segment }) => {
      selectedId = segment.id;
      selectedPipelineId = mapping.routeId;
      const coordinate = firstCoordinate(segment.geometry);
      viewer?.camera?.flyTo?.({ destination: Cesium.Cartesian3.fromDegrees(...coordinate) });
    },
    onEvidence: ({ alarm, mapping, sources }) => overlayHost.setRouteDetails?.({ kind: 'scada-alarm', lines: ['SCADA ALARM EVIDENCE', `Alarm: ${alarm.id}`, `Tag: ${alarm.tagId}`, `Mapped segment: ${mapping.segmentId}`, `Evidence source: ${sources.map((source) => source.id).join(', ')}`] }),
  });
  function publishDroneMissions(segments) {
    const entries = droneMissionLayer.entries({
      visibleSegments: segments,
      positionFor: (segment) => Cesium.Cartesian3.fromDegrees(...firstCoordinate(segment.geometry)),
    });
    if (!entries.length) {
      overlayHost.clearSource(DRONE_MISSIONS_LAYER_ID);
      overlayHost.setVisible(DRONE_MISSIONS_LAYER_ID, false);
      return;
    }
    overlayHost.setEntries(DRONE_MISSIONS_LAYER_ID, entries, { visible: enabled, collisionCapacity: 1 });
    overlayHost.setVisible(DRONE_MISSIONS_LAYER_ID, enabled);
  }
  const droneMissionLayer = createDroneMissionLayer({
    source: droneSource,
    onChange: () => publishDroneMissions(lastVisibleSegments),
  });

  const healthPosition = (pipelines) => {
    const first = pipelines[0]?.route?.coordinates?.[0];
    return first ? Cesium.Cartesian3.fromDegrees(...first) : Cesium.Cartesian3.fromDegrees(0, 0);
  };

  const publishHealth = (health, pipelines = []) => {
    overlayHost.setEntries(PIPELINE_SESSION_HEALTH_LAYER_ID, [createSessionHealthEntry({
      health,
      position: healthPosition(pipelines),
      onAction: (state) => {
        if (state === 'paused') return layer.enable(viewer);
        if (state === 'active' || state === 'stale' || state === 'offline') return layer.update(viewer);
        return layer.update(viewer);
      },
    })], { visible: true, collisionCapacity: 1 });
    overlayHost.setVisible(PIPELINE_SESSION_HEALTH_LAYER_ID, true);
  };

  const publishZoneEditor = (segments, pipelines) => {
    const anchor = pipelines[0]?.route?.coordinates?.[0];
    if (!anchor) {
      overlayHost.clearSource(PIPELINE_ZONES_LAYER_ID);
      overlayHost.setVisible(PIPELINE_ZONES_LAYER_ID, false);
      return;
    }
    const position = Cesium.Cartesian3.fromDegrees(...anchor);
    const visibleSegment = segments[0];
    if (!visibleSegment) {
      overlayHost.clearSource(PIPELINE_ZONES_LAYER_ID);
      overlayHost.setVisible(PIPELINE_ZONES_LAYER_ID, false);
      return;
    }
    const geometryFrom = (values) => ({ type: 'Polygon', coordinates: [[[Number(values.west), Number(values.south)], [Number(values.east), Number(values.south)], [Number(values.east), Number(values.north)], [Number(values.west), Number(values.north)], [Number(values.west), Number(values.south)]]] });
    const bounds = { west: anchor[0] - 0.001, south: anchor[1] - 0.001, east: anchor[0] + 0.001, north: anchor[1] + 0.001 };
    const fields = (value = {}) => Object.entries({ name: value.name ?? '', west: value.west ?? bounds.west, south: value.south ?? bounds.south, east: value.east ?? bounds.east, north: value.north ?? bounds.north }).map(([name, fieldValue]) => ({ name, label: name[0].toUpperCase() + name.slice(1), value: fieldValue }));
    const addForm = (label, value, submit) => ({ fields: fields(value), submitLabel: label, submit });
    const zones = zoneEditor.list();
    const publishDetails = (lines) => overlayHost.setRouteDetails?.({ kind: 'zone-editor', lines });
    const controls = [{ id: 'pipeline-zone-create', position, variant: 'card', title: 'Create zone', details: [zones.length ? 'Create another zone on the visible segment.' : 'No zones configured for visible segments.', 'Enter a name and polygon bounds.', 'Storage: memory-only; changes will not survive a reload.'], accessibilityLabel: 'Create zone', interactive: true, pinned: true, protected: true, listCard: true, collisionGroup: PIPELINE_WATCH_COLLISION_GROUP, form: addForm('Create zone', { name: 'New zone' }, (values) => { const created = zoneEditor.create({ id: `zone-${Date.now()}-${zones.length}`, name: values.name, segmentId: visibleSegment.id, geometry: geometryFrom(values) }); publishDetails(['ZONE EDITOR', created.message]); publishZoneEditor(segments, pipelines); }) }];
    for (const zone of zones) {
      const currentRing = zone.geometry?.coordinates?.[0] ?? [];
      const current = { name: zone.name, west: currentRing[0]?.[0] ?? bounds.west, south: currentRing[0]?.[1] ?? bounds.south, east: currentRing[2]?.[0] ?? bounds.east, north: currentRing[2]?.[1] ?? bounds.north };
      controls.push({ id: `pipeline-zone-${zone.id}-edit`, position, variant: 'card', title: 'Edit zone', details: [`Zone: ${zone.name ?? zone.id}`, `Segment: ${zone.segmentId}`, `Storage: ${ZONE_EDITOR_STORAGE}`], accessibilityLabel: `Edit zone ${zone.name ?? zone.id}`, interactive: true, pinned: true, protected: true, listCard: true, collisionGroup: PIPELINE_WATCH_COLLISION_GROUP, form: addForm('Save edit', current, (values) => { const changed = zoneEditor.edit(zone.id, { name: values.name, geometry: geometryFrom(values) }); publishDetails(['ZONE EDITOR', changed.message]); publishZoneEditor(segments, pipelines); }) });
      controls.push({ id: `pipeline-zone-${zone.id}-disable`, position, variant: 'card', title: 'Disable zone', details: [`Zone: ${zone.name ?? zone.id}`], accessibilityLabel: `Disable zone ${zone.name ?? zone.id}`, interactive: true, pinned: true, protected: true, listCard: true, collisionGroup: PIPELINE_WATCH_COLLISION_GROUP, activate: () => { const changed = zoneEditor.disable(zone.id); publishDetails(['ZONE EDITOR', changed.message]); publishZoneEditor(segments, pipelines); return true; } });
      controls.push({ id: `pipeline-zone-${zone.id}-schedule`, position, variant: 'card', title: 'Schedule zone', details: ['Enter the schedule window.'], accessibilityLabel: `Schedule zone ${zone.name ?? zone.id}`, interactive: true, pinned: true, protected: true, listCard: true, collisionGroup: PIPELINE_WATCH_COLLISION_GROUP, form: { fields: [{ name: 'days', label: 'Days', value: 'Mon,Tue,Wed,Thu,Fri' }, { name: 'start', label: 'Start', value: '08:00' }, { name: 'end', label: 'End', value: '18:00' }, { name: 'timezone', label: 'Timezone', value: 'UTC' }], submitLabel: 'Save schedule', submit: (values) => { const changed = zoneEditor.schedule(zone.id, { days: values.days.split(',').map((day) => day.trim()), start: values.start, end: values.end, timezone: values.timezone }); publishDetails(['ZONE EDITOR', changed.message]); publishZoneEditor(segments, pipelines); } } });
      controls.push({ id: `pipeline-zone-${zone.id}-snooze`, position, variant: 'card', title: 'Snooze zone', details: ['Enter when the snooze ends.'], accessibilityLabel: `Snooze zone ${zone.name ?? zone.id}`, interactive: true, pinned: true, protected: true, listCard: true, collisionGroup: PIPELINE_WATCH_COLLISION_GROUP, form: { fields: [{ name: 'until', label: 'Snooze until', value: new Date(Date.now() + 3_600_000).toISOString().slice(0, 16), type: 'datetime-local' }], submitLabel: 'Save snooze', submit: (values) => { const changed = zoneEditor.snooze(zone.id, new Date(values.until).toISOString()); publishDetails(['ZONE EDITOR', changed.message]); publishZoneEditor(segments, pipelines); } } });
    }
    overlayHost.setEntries(PIPELINE_ZONES_LAYER_ID, controls, { visible: enabled, collisionCapacity: 8 });
    overlayHost.setVisible(PIPELINE_ZONES_LAYER_ID, enabled);
  };

  const publishScadaFocus = (segments, pipelines) => {
    const anchor = pipelines[0]?.route?.coordinates?.[0];
    const alarm = scadaSource?.read?.().find((point) => point.state === 'alarm');
    if (!anchor || !alarm || !segments.some((segment) => segment.id === alarm.segmentId)) {
      overlayHost.clearSource(PIPELINE_SCADA_LAYER_ID);
      overlayHost.setVisible(PIPELINE_SCADA_LAYER_ID, false);
      return;
    }
    const result = scadaFocus.focus(alarm, { visibleSegments: segments });
    if (!result.mapping.mapped || !result.focused) {
      overlayHost.clearSource(PIPELINE_SCADA_LAYER_ID);
      overlayHost.setVisible(PIPELINE_SCADA_LAYER_ID, false);
      return;
    }
    overlayHost.setEntries(PIPELINE_SCADA_LAYER_ID, [{
      id: `scada-alarm-${alarm.id}`, position: Cesium.Cartesian3.fromDegrees(...anchor), variant: 'card',
      title: 'SCADA alarm', details: [`${alarm.tagId}: ${alarm.value} ${alarm.unit}`, 'Focus map and open alarm evidence'],
      accessibilityLabel: `Focus SCADA alarm ${alarm.id}`, interactive: true, pinned: true, protected: true, listCard: true, collisionGroup: PIPELINE_WATCH_COLLISION_GROUP,
      activate: () => scadaFocus.focus(alarm, { visibleSegments: segments }).focused,
    }], { visible: enabled, collisionCapacity: 1 });
    overlayHost.setVisible(PIPELINE_SCADA_LAYER_ID, enabled);
  };

  const publishOverlay = (level, entities, markers, pipelines, segments) => {
    const pipelineById = new Map(pipelines.map((pipeline) => [pipeline.id, pipeline]));
    const segmentById = new Map(segments.map((segment) => [segment.id, segment]));
    const visiblePipelineIds = new Set(markers.map((marker) => marker.pipelineId));
    const routeEntries = pipelines.filter((pipeline) => visiblePipelineIds.has(pipeline.id)).map((pipeline) => ({
      id: pipeline.id,
      geometry: pipeline.route,
      pipelineId: pipeline.id,
      source: pipeline.source,
      visibilityPolicy: pipeline.visibilityPolicy,
    }));
    const activeEntities = level === PIPELINE_LOD_LEVELS.LOCAL
      ? entities.map((entity) => ({
        ...entity,
        visibilityPolicy: pipelineById.get(entity.pipelineId)?.visibilityPolicy,
      }))
      : level === PIPELINE_LOD_LEVELS.ROUTE
        ? routeEntries
        : [];
    const activeMarkers = level === PIPELINE_LOD_LEVELS.WORLD ? markers : [];
    const segmentViews = new Map(segments.map((segment) => [segment.id, coverageLayer.segmentDetails(segment)]));
    const entries = activeEntities.map((entity) => ({
      id: entity.id,
      position: Cesium.Cartesian3.fromDegrees(...firstCoordinate(entity.geometry)),
      variant: 'label',
      title: entity.pipelineId,
      details: [entity.source?.id || 'pipeline geometry'],
      accessibilityLabel: segmentViews.has(entity.id)
        ? `Segment ${entity.pipelineId} ${segmentViews.get(entity.id).name}: Coverage ${segmentViews.get(entity.id).coverage.status}; Readiness ${segmentViews.get(entity.id).readiness.status}`
        : `${entity.pipelineId} pipeline route`,
      protected: entity.visibilityPolicy === 'private',
      collisionGroup: PIPELINE_WATCH_COLLISION_GROUP,
      selected: entity.id === selectedId || entity.pipelineId === selectedPipelineId,
      interactive: true,
      activate: () => {
        selectedId = entity.id;
        selectedPipelineId = entity.pipelineId;
        const segment = segmentById.get(entity.id);
        if (segment) segmentDetailsPanel.select(segmentViews.get(segment.id) ?? segment);
        else detailsPanel.select(pipelineById.get(entity.pipelineId));
      },
    })).concat(activeMarkers.map((marker) => ({
      id: marker.id,
      position: Cesium.Cartesian3.fromDegrees(...marker.position),
      variant: 'label',
      title: marker.label,
      details: ['Pipeline Watch route'],
      accessibilityLabel: `${marker.label} pipeline marker`,
      protected: marker.visibilityPolicy === 'private',
      collisionGroup: PIPELINE_WATCH_COLLISION_GROUP,
      selected: marker.id === selectedId || marker.pipelineId === selectedPipelineId,
      interactive: true,
      activate: () => {
        selectedId = marker.id;
        selectedPipelineId = marker.pipelineId;
        detailsPanel.select(pipelineById.get(marker.pipelineId));
      },
    })));
    const anchor = pipelines[0]?.route?.coordinates?.[0];
    if (!anchor) {
      overlayHost.clearSource(PIPELINE_COVERAGE_LAYER_ID);
      overlayHost.clearSource(PIPELINE_ZONES_LAYER_ID);
      overlayHost.clearSource(PIPELINE_SCADA_LAYER_ID);
      overlayHost.setVisible(PIPELINE_ZONES_LAYER_ID, false);
      overlayHost.setVisible(PIPELINE_COVERAGE_LAYER_ID, false);
    } else {
      const report = coverageLayer.gapReport();
      overlayHost.setEntries(PIPELINE_COVERAGE_LAYER_ID, [{
        id: 'pipeline-camera-gap-report',
        position: Cesium.Cartesian3.fromDegrees(anchor[0] + 0.001, anchor[1] + 0.001),
        variant: 'card',
        title: 'Camera gap report',
        details: report.lines.slice(1),
        accessibilityLabel: 'Open camera gap report',
        interactive: true,
        pinned: true,
        protected: true,
        listCard: true,
        collisionGroup: PIPELINE_WATCH_COLLISION_GROUP,
        tracked: true,
        activate: () => {
          overlayHost.setRouteDetails?.(report);
          return true;
        },
      }], { visible: enabled, collisionCapacity: 1 });
      overlayHost.setVisible(PIPELINE_COVERAGE_LAYER_ID, enabled);
    }
    publishZoneEditor(segments, pipelines);
    publishScadaFocus(segments, pipelines);
    publishDroneMissions(segments);
    overlayHost.setEntries(PIPELINE_ROUTES_LAYER_ID, entries, {
      visible: enabled,
      collisionCapacity: 32,
    });
    overlayHost.setVisible(PIPELINE_ROUTES_LAYER_ID, enabled);
  };

  const layer = {
    id: PIPELINE_ROUTES_LAYER_ID,
    name: 'Pipeline Watch Routes',
    icon: '⌁',
    source: source.label,
    updateInterval: 0,

    init(nextViewer) {
      viewer = nextViewer;
      dataSource = new Cesium.CustomDataSource(PIPELINE_ROUTES_LAYER_ID);
      dataSource.show = false;
      viewer.dataSources.add(dataSource);
    },

    enable(nextViewer = viewer) {
      enabled = true;
      if (dataSource) dataSource.show = true;
      return this.update(nextViewer);
    },

    disable() {
      enabled = false;
      if (dataSource) dataSource.show = false;
      overlayHost.clearSource(PIPELINE_ROUTES_LAYER_ID);
      overlayHost.clearSource(PIPELINE_COVERAGE_LAYER_ID);
      overlayHost.clearSource(PIPELINE_SCADA_LAYER_ID);
      overlayHost.clearSource(DRONE_MISSIONS_LAYER_ID);
      overlayHost.setVisible(PIPELINE_COVERAGE_LAYER_ID, false);
      overlayHost.setVisible(PIPELINE_ROUTES_LAYER_ID, false);
      overlayHost.setVisible(DRONE_MISSIONS_LAYER_ID, false);
      publishHealth(composeSessionHealth({ sources: [{ state: 'healthy' }], paused: true }));
    },

    async update(nextViewer = viewer) {
      if (!dataSource || !enabled) return false;
      try {
        const snapshot = await source.getSnapshot();
        const visibleSnapshot = filterVisiblePipelineData({
          pipelines: snapshot.pipelines,
          segments: snapshot.segments,
          callerContext: resolvedCallerContext,
        });
        coverageLayer.analyze(snapshot, visibleSnapshot.segments);
        const zonesBeforeSync = zoneEditor.list();
        zoneEditor.sync(snapshot.zones ?? [], visibleSnapshot.segments);
        const removedZones = zonesBeforeSync.filter((zone) => !zoneEditor.list().some((current) => current.id === zone.id));
        if (removedZones.length) overlayHost.setRouteDetails?.({ kind: 'zone-editor', lines: ['ZONE EDITOR', `${removedZones.length} zone(s) removed because its segment is no longer visible to this caller.`, 'Zone edits are memory-only and are not persisted.'] });
        lastVisiblePipelines = visibleSnapshot.pipelines;
        lastVisibleSegments = visibleSnapshot.segments;
        if (visibleSnapshot.pipelines.length > 0 || snapshot.pipelines.length === 0) {
          publishHealth(deriveSessionHealth({ pipelines: snapshot.pipelines, enabled, now: snapshot.now }), lastVisiblePipelines);
        } else {
          overlayHost.clearSource(PIPELINE_SESSION_HEALTH_LAYER_ID);
          overlayHost.setVisible(PIPELINE_SESSION_HEALTH_LAYER_ID, false);
        }
        routeLayer = createRouteLayer({
          pipelines: visibleSnapshot.pipelines,
          segments: visibleSnapshot.segments,
          callerContext: resolvedCallerContext,
        });
        dataSource.entities.removeAll();
        const entities = routeLayer.entities();
        const markers = createPipelineMarkers({ pipelines: visibleSnapshot.pipelines, segments: visibleSnapshot.segments, callerContext: resolvedCallerContext });
        lodLevel = resolvePipelineLod(nextViewer?.camera?.positionCartographic?.height, lodLevel);
        const visiblePipelineIds = new Set(markers.map((marker) => marker.pipelineId));
        const routeEntityIds = new Set(visibleSnapshot.pipelines.filter((pipeline) => visiblePipelineIds.has(pipeline.id)).map((pipeline) => `pipeline-route-${pipeline.id}`));
        for (const pipeline of visibleSnapshot.pipelines) {
          if (!visiblePipelineIds.has(pipeline.id)) continue;
          if (lodLevel !== PIPELINE_LOD_LEVELS.ROUTE) continue;
          dataSource.entities.add({
            id: `pipeline-route-${pipeline.id}`,
            pipelineId: pipeline.id,
            polyline: {
              positions: positionsForGeometry(pipeline.route),
              width: 3,
              clampToGround: true,
              material: Cesium.Color.CYAN,
            },
          });
        }
        for (const entity of entities) {
          if (lodLevel !== PIPELINE_LOD_LEVELS.LOCAL) continue;
          dataSource.entities.add({
            id: entity.id,
            pipelineId: entity.pipelineId,
            polyline: {
              positions: positionsForGeometry(entity.geometry),
              width: 3,
              clampToGround: true,
              material: Cesium.Color.CYAN,
            },
          });
        }
        count = lodLevel === PIPELINE_LOD_LEVELS.WORLD
          ? markers.length
          : lodLevel === PIPELINE_LOD_LEVELS.ROUTE
            ? routeEntityIds.size
            : entities.length;
        lastUpdate = new Date().toISOString();
        error = null;
        const activeIds = lodLevel === PIPELINE_LOD_LEVELS.WORLD
          ? markers.map((marker) => marker.id)
          : lodLevel === PIPELINE_LOD_LEVELS.ROUTE
            ? visibleSnapshot.pipelines.map((pipeline) => pipeline.id)
            : entities.map((entity) => entity.id);
        const overlaySignature = `${lodLevel}:${activeIds.join(',')}:${selectedId ?? ''}:${selectedPipelineId ?? ''}`;
        if (overlaySignature !== lastOverlaySignature) {
          publishOverlay(lodLevel, entities, markers, visibleSnapshot.pipelines, visibleSnapshot.segments);
          lastOverlaySignature = overlaySignature;
        }
        nextViewer?.scene?.requestRender?.();
        return true;
      } catch (caught) {
        error = caught;
        publishHealth(composeSessionHealth({ sources: [{ state: 'offline' }] }), lastVisiblePipelines);
        return false;
      }
    },

    destroy(nextViewer = viewer) {
      this.disable();
      if (dataSource) nextViewer?.dataSources?.remove(dataSource, true);
      dataSource = null;
      routeLayer = null;
      viewer = null;
      count = 0;
      lastUpdate = null;
      lodLevel = PIPELINE_LOD_LEVELS.WORLD;
      selectedId = null;
      selectedPipelineId = null;
      lastOverlaySignature = null;
      lastVisiblePipelines = [];
      lastVisibleSegments = [];
      overlayHost.clearSource(PIPELINE_SESSION_HEALTH_LAYER_ID);
      overlayHost.clearSource(PIPELINE_COVERAGE_LAYER_ID);
      overlayHost.clearSource(PIPELINE_ZONES_LAYER_ID);
      overlayHost.clearSource(PIPELINE_SCADA_LAYER_ID);
      overlayHost.clearSource(DRONE_MISSIONS_LAYER_ID);
      droneMissionLayer.destroy();
    },

    getStats() {
      return { count, lastUpdate, error, lodLevel };
    },
    getZoneSnapshot() { return zoneEditor.list(); },
    getSelectedRouteDetails() { return detailsPanel.getSelected(); },
  };
  return layer;
}
