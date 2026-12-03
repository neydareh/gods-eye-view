import { generateScadaReplay } from '../../../data/pipeline-fixtures/scada/scadaReplay.js';

export function createScadaAdapter({ clock, readings = generateScadaReplay(clock) } = {}) {
  const subscribers = new Set();
  const subscribe = (handler) => { if (typeof handler !== 'function') throw new TypeError('subscriber must be a function'); subscribers.add(handler); return () => subscribers.delete(handler); };
  const read = () => readings.map((reading) => ({ ...reading }));
  const replay = () => { const values = read(); values.forEach((reading) => subscribers.forEach((handler) => handler(reading))); return values; };
  const disconnect = () => subscribers.clear();
  return Object.freeze({ read, replay, subscribe, disconnect, sourceId: 'scada-fixture-001' });
}
