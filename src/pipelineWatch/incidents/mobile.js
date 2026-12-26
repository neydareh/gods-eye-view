import {
  setOverlayEntries,
  setOverlayRouteDetails,
  setOverlaySourceVisible,
} from '../../overlays/worldOverlay.js';
import { createResponsePanel } from './response.js';

export const MOBILE_RESPONSE_BREAKPOINT_PX = 600;
export const MOBILE_RESPONSE_LAYER_ID = 'pipeline-watch-mobile-response';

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
    entry.id = `${MOBILE_RESPONSE_LAYER_ID}-${incident.id}`;
    entry.title = `Mobile dispatch response · ${incident.id}`;
    entry.details = [
      `Viewport: ${viewportWidth}px`,
      `Layout: ${isNarrow ? 'phone-sized' : 'desktop-width'}`,
      'Controls: no hover, drag, multi-select, keyboard shortcut, or second panel required',
      ...entry.details,
    ];
    entry.mobile = true;
    entry.controls = Object.freeze({ hover: false, drag: false, multiSelect: false, keyboardShortcut: false, secondPanel: false });
    overlayHost.setEntries?.(MOBILE_RESPONSE_LAYER_ID, [entry], { visible: true, collisionCapacity: 1 });
    overlayHost.setVisible?.(MOBILE_RESPONSE_LAYER_ID, true);
    overlayHost.setRouteDetails?.({ kind: 'mobile-incident-response', lines: entry.details });
    return Object.freeze({ ...result, entry });
  }

  return Object.freeze({
    boundary,
    viewportWidth,
    breakpoint,
    isNarrow,
    open,
    recordFieldUpdate: response.recordFieldUpdate,
    current: response.current,
    approvalStore: response.approvalStore,
  });
}
