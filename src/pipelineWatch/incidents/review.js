import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';
import { OPERATOR_BOUNDARY, resolveOperatorIdentity } from '../../../server/pipelineWatch/access/operator.js';

const ACTIONS = Object.freeze(['confirm', 'dismiss', 'escalate', 'more-review']);

export function createReviewActions({
  overlayHost = { setEntries: setOverlayEntries, setVisible: setOverlaySourceVisible, setRouteDetails: setOverlayRouteDetails },
  position,
  now = () => new Date().toISOString(),
} = {}) {
  const history = new Map();
  let incident = null;
  const boundary = Object.freeze({ history: 'process-lifetime memory', dispatch: 'no dispatch capability is exposed by review actions', responseState: 'independent of review decisions', idempotence: 'one decision per incident, action, and operator; a later operator is a separate decision', operator: OPERATOR_BOUNDARY });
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
          const identity = resolveOperatorIdentity({ operator, actor: values.actor });
          if (!identity.ok) {
            overlayHost.setRouteDetails?.({ kind: 'incident-review-error', lines: [`Review refused: ${identity.code}: ${identity.message}.`] });
            return false;
          }
          const key = `${incident.id}:${action}:${identity.identity.id}`;
          if (history.has(key)) {
            const existing = history.get(key);
            overlayHost.setRouteDetails?.({ kind: 'incident-review-error', lines: [`Review already exists for ${existing.operator}: ${existing.action}.`, `Existing reason: ${existing.reason}`] });
            return false;
          }
          const decision = Object.freeze({ key, incidentId: incident.id, action, operator: identity.identity.name, operatorId: identity.identity.id, reason, occurredAt: now() });
          history.set(key, decision);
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
    history() { return Object.freeze([...history.values()].filter((decision) => decision.incidentId === incident?.id)); },
  });
}

export { ACTIONS };
