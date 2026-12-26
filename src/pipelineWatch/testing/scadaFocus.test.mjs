import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createScadaFocus } from '../integrations/scadaFocus.js';
import { createScadaMapper } from '../../../server/pipelineWatch/integrations/scadaMapping.js';
import { generateScadaReplay } from '../../../data/pipeline-fixtures/scada/scadaReplay.js';

const segment = { id: 'seg-practice-001-a', geometry: { type: 'LineString', coordinates: [[-96, 30], [-95.99, 30.01]] } };

test('real SCADA replay alarm maps to visible context and its source', () => {
  const replay = generateScadaReplay();
  const alarm = replay.find((point) => point.state === 'alarm');
  const events = [];
  const focus = createScadaFocus({ onMapContext: (value) => events.push(['map', value]), onEvidence: (value) => events.push(['evidence', value]) });
  const result = focus.focus(alarm, { visibleSegments: [segment] });
  assert.equal(result.focused, true);
  assert.equal(result.mapping.segmentId, segment.id);
  assert.equal(result.sources[0].id, 'scada-fixture-001');
  assert.equal(events.length, 2);
});

test('unmapped and hidden alarms fail closed without map or evidence callbacks', () => {
  let callbacks = 0;
  const focus = createScadaFocus({ mapper: createScadaMapper(), onMapContext: () => callbacks++, onEvidence: () => callbacks++ });
  const alarm = { id: 'unknown', tagId: 'not-approved', state: 'alarm' };
  assert.match(focus.focus(alarm, { visibleSegments: [segment] }).reason, /Cannot locate/);
  const mapped = { ...generateScadaReplay().find((point) => point.state === 'alarm') };
  assert.match(focus.focus(mapped, { visibleSegments: [] }).reason, /not visible/);
  assert.equal(callbacks, 0);
});
