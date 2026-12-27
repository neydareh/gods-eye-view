import assert from 'node:assert/strict';
import test from 'node:test';
import { browserPayloadForSource, secretBoundary, SOURCE_SECRET_FIELDS } from '../../../server/pipelineWatch/security/secrets.js';
import { createBrowserViteConfig } from '../../../build/vite.js';

test('all four source boundaries name their secret fields and preserve clean payload values', () => {
  for (const kind of ['camera', 'scada', 'drone', 'dispatch']) {
    const payload = browserPayloadForSource(kind, { id: `${kind}-1`, name: `${kind} source`, status: 'ready' });
    assert.equal(payload.name, `${kind} source`);
    assert.match(SOURCE_SECRET_FIELDS[kind], /apiKey/);
  }
  assert.match(secretBoundary().currentRecords, /not provider credentials/);
  assert.match(secretBoundary().behavior, /by field name/);
  assert.match(secretBoundary().behavior, /omitted recursively/);
});

test('the real browser build define payload has only its three public names', () => {
  const config = createBrowserViteConfig({
    googleApiKey: 'dummy-browser-key',
    cesiumToken: 'dummy-cesium-token',
    pipelineWatchAuthorized: 'true',
    cameraSecret: 'dummy-camera-secret',
    scadaSecret: 'dummy-scada-secret',
    droneSecret: 'dummy-drone-secret',
    dispatchSecret: 'dummy-dispatch-secret',
  });
  const define = config.define;
  assert.deepEqual(Object.keys(define).sort(), [
    'import.meta.env.CESIUM_ION_TOKEN',
    'import.meta.env.GOOGLE_MAPS_API_KEY',
    'import.meta.env.PIPELINE_WATCH_AUTHORIZED',
  ]);
  const payload = JSON.stringify(define);
  for (const secret of ['dummy-camera-secret', 'dummy-scada-secret', 'dummy-drone-secret', 'dummy-dispatch-secret'])
    assert.doesNotMatch(payload, new RegExp(secret));
  assert.match(secretBoundary().browserDefine, /three existing define names/);
});

test('nested and array secrets are absent from the actual browser payload', () => {
  const dummy = 'dummy-secret-not-a-credential';
  const sourceRecord = {
    id: 'camera-1',
    url: 'https://camera.example.test/frame.jpg',
    config: { token: dummy, credentials: { password: dummy }, nested: [{ apiKey: dummy, value: 'keep-me' }] },
    sources: [{ authorization: `Bearer ${dummy}`, label: 'camera' }],
  };
  const payload = browserPayloadForSource('camera', sourceRecord);
  assert.equal(payload.id, 'camera-1');
  assert.equal(payload.config.nested[0].value, 'keep-me');
  assert.doesNotMatch(JSON.stringify(payload), /dummy-secret-not-a-credential/);
  assert.equal(Object.hasOwn(payload.config, 'token'), false);
  assert.equal(Object.hasOwn(payload.config, 'credentials'), false);
  assert.equal(Object.hasOwn(payload.sources[0], 'authorization'), false);
});

test('unknown source kinds fail closed instead of silently producing a payload', () => {
  assert.throws(() => browserPayloadForSource('unknown', { token: 'dummy' }), /unknown source kind/);
});
