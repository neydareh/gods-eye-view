function detailsFor(pipeline) {
  return Object.freeze({
    id: pipeline.id,
    operator: pipeline.operator ?? 'Unknown operator',
    product: pipeline.product ?? 'Unknown product',
    region: pipeline.regions?.join(', ') ?? pipeline.region ?? 'Unknown region',
    source: pipeline.source?.id ?? pipeline.source ?? 'Unknown source',
    freshness: pipeline.updatedAt ?? null,
    confidence: pipeline.confidence ?? null,
    visibility: pipeline.visibilityPolicy ?? 'Unknown visibility',
  });
}

export function createRouteDetailsPanel({ onSelect } = {}) {
  let selected = null;
  return Object.freeze({
    select(pipeline) {
      selected = detailsFor(pipeline);
      onSelect?.(selected);
      return selected;
    },
    clear() { selected = null; },
    getSelected() { return selected; },
  });
}
