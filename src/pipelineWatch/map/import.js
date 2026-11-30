import {
  createPipeline,
  createSegment,
} from '../contracts/pipeline.js';

export class PipelineWatchGeometryImportError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'PipelineWatchGeometryImportError';
    this.code = code;
  }
}

function fail(code, message) {
  throw new PipelineWatchGeometryImportError(code, message);
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseJson(value) {
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      fail('source_malformed', 'GeoJSON source must contain valid JSON');
    }
  }
  return value;
}

function number(value, field) {
  const result = Number(value);
  if (!Number.isFinite(result)) fail('geometry_malformed', `${field} must contain numeric coordinates`);
  return result;
}

function lineCoordinates(value, field) {
  if (!Array.isArray(value) || value.length < 2) {
    fail('geometry_malformed', `${field} must contain at least two positions`);
  }
  return value.map((position, index) => {
    if (!Array.isArray(position) || position.length < 2 || position.length > 3) {
      fail('geometry_malformed', `${field}[${index}] must be a coordinate pair or triplet`);
    }
    return position.map((coordinate, coordinateIndex) => number(coordinate, `${field}[${index}][${coordinateIndex}]`));
  });
}

function geoJsonGeometry(source) {
  const parsed = parseJson(source);
  if (!record(parsed)) fail('source_malformed', 'GeoJSON source must be an object');
  const feature = parsed.type === 'Feature' ? parsed : null;
  const geometry = feature ? feature.geometry : parsed.type === 'FeatureCollection' ? parsed.features?.[0]?.geometry : parsed;
  if (!record(geometry)) fail('geometry_malformed', 'GeoJSON source must contain a feature geometry');
  if (geometry.type === 'LineString') {
    return { geometry: { type: 'LineString', coordinates: lineCoordinates(geometry.coordinates, 'coordinates') }, properties: feature?.properties ?? {} };
  }
  if (geometry.type === 'MultiLineString') {
    if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
      fail('geometry_malformed', 'MultiLineString must contain line coordinates');
    }
    return {
      geometry: {
        type: 'MultiLineString',
        coordinates: geometry.coordinates.map((line, index) => lineCoordinates(line, `coordinates[${index}]`)),
      },
      properties: feature?.properties ?? {},
    };
  }
  fail('geometry_unsupported', 'GeoJSON geometry must be a LineString or MultiLineString');
}

function kmlGeometry(source) {
  if (typeof source !== 'string') fail('source_malformed', 'KML source must be XML text');
  const matches = [...source.matchAll(/<coordinates(?:\s[^>]*)?>([\s\S]*?)<\/coordinates>/gi)];
  if (matches.length === 0) fail('geometry_malformed', 'KML source must contain a LineString coordinates element');
  const lines = matches.map((match, lineIndex) => {
    const coordinates = match[1].trim().split(/\s+/).filter(Boolean).map((token, index) => {
      const parts = token.split(',');
      if (parts.length < 2 || parts.length > 3) fail('geometry_malformed', `KML coordinates[${lineIndex}][${index}] must be lon,lat[,alt]`);
      return parts.map((coordinate, coordinateIndex) => number(coordinate, `KML coordinates[${lineIndex}][${index}][${coordinateIndex}]`));
    });
    return lineCoordinates(coordinates, `KML coordinates[${lineIndex}]`);
  });
  return {
    geometry: lines.length === 1 ? { type: 'LineString', coordinates: lines[0] } : { type: 'MultiLineString', coordinates: lines },
    properties: {},
  };
}

function formatOf(source) {
  const format = String(source.format ?? source.type ?? '').toLowerCase().replace('.', '');
  if (format === 'geojson' || format === 'json') return 'geojson';
  if (format === 'kml' || format === 'xml') return 'kml';
  fail('format_unsupported', 'source format must be GeoJSON or KML');
}

function approved(source, options) {
  if (source.approved === true) return true;
  const sourceId = source.sourceId ?? source.source?.id ?? source.source?.sourceId;
  const allowed = options.approvedSources ?? options.approvedSourceIds;
  return typeof sourceId === 'string' && Array.isArray(allowed) && allowed.includes(sourceId);
}

function coordinateReference(source, parsed) {
  return source.coordinateReference
    ?? source.crs
    ?? parsed?.crs?.properties?.name
    ?? parsed?.crs?.name
    ?? 'EPSG:4326';
}

/** Import an approved GeoJSON or KML route into validated Pipeline and Segment records. */
export function importRouteGeometry(source, options = {}) {
  if (!record(source)) fail('source_required', 'an approved GeoJSON or KML source is required');
  if (!approved(source, options)) fail('source_not_approved', 'route geometry source is not approved');
  const format = formatOf(source);
  const parsed = format === 'geojson' ? parseJson(source.data ?? source.content ?? source.geometry ?? source) : source.data ?? source.content;
  const extracted = format === 'geojson' ? geoJsonGeometry(parsed) : kmlGeometry(parsed);
  const properties = extracted.properties;
  const pipelineInput = { ...(source.pipeline ?? {}), ...(options.pipeline ?? {}) };
  const segmentInput = { ...(source.segment ?? {}), ...(options.segment ?? {}) };
  const pipelineId = source.routeId ?? source.pipelineId ?? pipelineInput.id ?? properties.routeId ?? properties.pipelineId;
  const segmentId = source.segmentId ?? segmentInput.id ?? properties.segmentId;
  if (!pipelineId) fail('route_id_required', 'routeId is required to import a route');
  if (!segmentId) fail('segment_id_required', 'segmentId is required to import a segment');
  const reference = coordinateReference(source, parsed);
  const pipeline = createPipeline({
    ...pipelineInput,
    id: pipelineId,
    route: extracted.geometry,
    source: pipelineInput.source ?? { kind: 'import', id: source.sourceId ?? 'approved-route-source' },
    coordinateReference: reference,
  });
  const segment = createSegment({
    ...segmentInput,
    id: segmentId,
    pipelineId,
    geometry: extracted.geometry,
    coordinateReference: reference,
  }, pipeline);
  return { pipeline, segment, coordinateReference: reference, format };
}

export const importRoute = importRouteGeometry;
