import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';

const ACTIONS = Object.freeze(['confirm', 'dismiss', 'escalate', 'more-review']);

export function createReviewActions({
  overlayHost = { setEntries: setOverlayEntries, setVisible: setOverlaySourceVisible, setRouteDetails: setOverlayRouteDetails },
  position,
  dispatchWriter = null,
  now = () => new Date().toISOString(),
} = {}) {
  const history = new Map();
  let incident = null;
  const boundary = Object.freeze({ history: 'process-lifetime memory', dispatch: 'never invoked by review actions', responseState: 'independent of review decisions' });
  function render() {
    if (!incident?.id) return [];
    const entries = ACTIONS.map((action) => ({
      id: `incident-review-${incident.id}-${action}`,
      position,
      variant: 'card',
      title: `Review · ${action}`,
      details: ['Enter operator and reason; review does not dispatch.'],
      accessibilityLabel: `${action} incident ${incident.id}`,
      interactive: true,
      pinned: true,
      protected: true,
      form: {
        fields: [{ name: 'operator', label: 'Operator', value: '', type: 'text' }, { name: 'reason', label: 'Reason', value: '', type: 'text' }],
        submitLabel: 'Save review',
        submit(values) {
          const operator = String(values.operator ?? '').trim();
          const reason = String(values.reason ?? '').trim();
          if (!reason) {
            overlayHost.setRouteDetails?.({ kind: 'incident-review-error', lines: ['Review refused: reason is required.'] });
            return false;
          }
          if (!operator) {
            overlayHost.setRouteDetails?.({ kind: 'incident-review-error', lines: ['Review refused: operator is required.'] });
            return false;
          }
          const key = `${incident.id}:${action}`;
          if (!history.has(key)) history.set(key, Object.freeze({ key, incidentId: incident.id, action, operator, reason, occurredAt: now() }));
          const decision = history.get(key);
          overlayHost.setRouteDetails?.({ kind: 'incident-review', lines: ['REVIEW DECISION', `Incident: ${decision.incidentId}`, `Action: ${decision.action}`, `Operator: ${decision.operator}`, `Reason: ${decision.reason}`, `Time: ${decision.occurredAt}`, 'Dispatch: not invoked'] });
          return true;
        },
      },
    }));
    overlayHost.setEntries?.('pipeline-watch-incident-review', entries, { visible: true, collisionCapacity: entries.length });
    overlayHost.setVisible?.('pipeline-watch-incident-review', true);
    return entries;
  }
  return Object.freeze({
    boundary,
    open(nextIncident) { incident = nextIncident; return render(); },
    history() { return Object.freeze([...history.values()]); },
    dispatchWriter,
  });
}

export { ACTIONS };
