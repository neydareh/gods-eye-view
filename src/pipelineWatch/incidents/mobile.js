import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';
import { createResponsePanel, RESPONSE_LAYER_ID } from './response.js';

export const MOBILE_RESPONSE_BREAKPOINT_PX = 600;
// The mobile view takes over the response panel's source instead of creating a
// second visible layer for the same incident.
export const MOBILE_RESPONSE_LAYER_ID = RESPONSE_LAYER_ID;

/**
 * A narrow viewport composition of the existing response panel. The 600px
 * breakpoint is a chosen layout policy, not a measured device capability.
 * Approval and closure remain delegated to W5-011 and W6-007.
 */
export function createMobileResponseView({
  viewportWidth,
  breakpoint = MOBILE_RESPONSE_BREAKPOINT_PX,
  overlayHost = { setEntries: setOverlayEntries, setVisible: setOverlaySourceVisible, setRouteDetails: setOverlayRouteDetails },
  evidenceRegistry,
  now,
} = {}) {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) throw new TypeError('mobile response requires viewportWidth');
  const response = createResponsePanel({ overlayHost, evidenceRegistry, now });
  const isNarrow = viewportWidth <= breakpoint;
  const boundary = Object.freeze({
    viewport: `explicit viewportWidth=${viewportWidth}px; ${breakpoint}px is a chosen breakpoint policy, not a measurement`,
    controls: 'one response card; no hover, drag, multi-select, keyboard shortcut, or second panel is required',
    delegation: 'approval and field closure delegate to W5-011 response and W6-007 recordFieldClosure',
  });

  function open(incident, options) {
    const result = response.open(incident, options);
    const entry = result.entry;
    const decorate = () => {
      entry.id = `${MOBILE_RESPONSE_LAYER_ID}-${incident.id}`;
      entry.title = `Mobile dispatch response · ${incident.id}`;
      entry.details = [
      `Viewport: ${viewportWidth}px`,
      `Layout: ${isNarrow ? 'phone-sized' : 'desktop-width'}`,
      'Controls: no hover, drag, multi-select, keyboard shortcut, or second panel required',
        ...response.current().lines.slice(1),
      ];
      entry.mobile = true;
      entry.controls = Object.freeze({ hover: false, drag: false, multiSelect: false, keyboardShortcut: false, secondPanel: false });
    };
    const sync = () => {
      decorate();
      overlayHost.setEntries?.(MOBILE_RESPONSE_LAYER_ID, [entry], { visible: true, collisionCapacity: 1 });
      overlayHost.setVisible?.(MOBILE_RESPONSE_LAYER_ID, true);
      overlayHost.setRouteDetails?.({ kind: 'mobile-incident-response', lines: entry.details });
    };
    const submit = entry.form.submit;
    entry.form.submit = (values) => {
      const accepted = submit(values);
      sync();
      return accepted;
    };
    decorate();
    overlayHost.setEntries?.(MOBILE_RESPONSE_LAYER_ID, [entry], { visible: true, collisionCapacity: 1 });
    overlayHost.setVisible?.(MOBILE_RESPONSE_LAYER_ID, true);
    overlayHost.setRouteDetails?.({ kind: 'mobile-incident-response', lines: entry.details });
    return Object.freeze({ ...result, entry });
  }

  function recordFieldUpdate(update) {
    const result = response.recordFieldUpdate(update);
    const current = response.current();
    overlayHost.setRouteDetails?.({ kind: 'mobile-incident-response', lines: [
      `Viewport: ${viewportWidth}px`,
      `Layout: ${isNarrow ? 'phone-sized' : 'desktop-width'}`,
      'Controls: no hover, drag, multi-select, keyboard shortcut, or second panel required',
      ...current.lines.slice(1),
    ] });
    return result;
  }

  return Object.freeze({
    boundary,
    viewportWidth,
    breakpoint,
    isNarrow,
    open,
    recordFieldUpdate,
    current: response.current,
    approvalStore: response.approvalStore,
  });
}
