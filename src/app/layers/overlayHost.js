import {
  clearOverlaySource,
  getWorldOverlayDiagnostics,
  setOverlayEntries,
  setOverlaySourceVisible,
  setOverlayRouteDetails,
} from '../../overlays/worldOverlay.js';
export const overlayHost = Object.freeze({
  clearSource: clearOverlaySource,
  getDiagnostics: getWorldOverlayDiagnostics,
  setEntries: setOverlayEntries,
  setVisible: setOverlaySourceVisible,
  setRouteDetails: setOverlayRouteDetails,
});
