const MODULES = Object.freeze([
  { id: 'god-eye', label: "God's Eye View", elementId: 'god-eye-module' },
  { id: 'cctv-watch', label: 'CCTV Watch', elementId: 'cctv-watch-module' },
  { id: 'coming-soon', label: 'Coming Soon', elementId: 'coming-soon-module' },
  // No element: the pane is removed from the layout so the other side gets the
  // whole width. The split drops to one column in CSS from the shell data
  // attribute, so Cesium receives a real resize rather than a hidden pane.
  { id: 'hidden', label: 'Hidden' },
]);

function createEmptyModule(documentRef, side) {
  const surface = documentRef.createElement('section');
  surface.className = 'module-surface empty-module';
  surface.setAttribute('aria-label', `${side} module empty`);
  surface.innerHTML = `
    <div class="coming-soon-panel">
      <span class="coming-soon-kicker">UNASSIGNED</span>
      <h2>NO MODULE</h2>
      <p>Select a module from the command bar.</p>
    </div>
  `;
  return surface;
}

function populateSelector(documentRef, select, selectedId) {
  select.replaceChildren(
    ...MODULES.map((module) => {
      const option = documentRef.createElement('option');
      option.value = module.id;
      option.textContent = module.label;
      option.selected = module.id === selectedId;
      return option;
    }),
  );
}

function moduleById(moduleId) {
  return MODULES.find((module) => module.id === moduleId) || MODULES[1];
}

function isHiddenModule(moduleId) {
  return moduleId === 'hidden';
}

function createModuleChangeEvent(windowRef, detail) {
  const EventCtor =
    windowRef?.CustomEvent ||
    (typeof CustomEvent === 'function' ? CustomEvent : null);
  if (EventCtor) return new EventCtor('gev:modules-changed', { detail });
  const event = new Event('gev:modules-changed');
  event.detail = detail;
  return event;
}

function dispatchResize(windowRef) {
  windowRef.dispatchEvent(new Event('resize'));
}

function scheduleResizeFrames(windowRef) {
  dispatchResize(windowRef);
  const requestFrame =
    windowRef?.requestAnimationFrame ||
    (typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame
      : null);
  if (!requestFrame) return;
  requestFrame(() => {
    dispatchResize(windowRef);
    requestFrame(() => dispatchResize(windowRef));
  });
}

export function initializeParentShell({
  documentRef = document,
  windowRef = window,
  onModulesChanged,
} = {}) {
  const shell = documentRef.getElementById('parent-app-shell');
  const leftPane = documentRef.getElementById('left-module-pane');
  const rightPane = documentRef.getElementById('right-module-pane');
  const leftSelect = documentRef.getElementById('left-module-select');
  const rightSelect = documentRef.getElementById('right-module-select');
  if (!shell || !leftPane || !rightPane || !leftSelect || !rightSelect)
    return null;

  const emptyLeft = createEmptyModule(documentRef, 'Left');
  const emptyRight = createEmptyModule(documentRef, 'Right');
  const state = {
    left: 'god-eye',
    right: 'hidden',
  };

  populateSelector(documentRef, leftSelect, state.left);
  populateSelector(documentRef, rightSelect, state.right);

  function selectedFor(side, nextId) {
    if (nextId !== 'god-eye') return nextId;
    const opposite = side === 'left' ? 'right' : 'left';
    if (state[opposite] === 'god-eye') state[opposite] = 'coming-soon';
    return nextId;
  }

  // Hiding both panes would leave nothing on screen, so the left side is the
  // one that comes back. Hiding the right side alone is the supported case.
  function keepOnePaneVisible() {
    if (isHiddenModule(state.left) && isHiddenModule(state.right))
      state.left = 'god-eye';
  }

  function mountPane(pane, side, moduleId) {
    if (isHiddenModule(moduleId)) {
      pane.replaceChildren();
      pane.dataset.module = 'hidden';
      return;
    }
    const module = moduleById(moduleId);
    const element = documentRef.getElementById(module.elementId);
    pane.replaceChildren(element || (side === 'left' ? emptyLeft : emptyRight));
    pane.dataset.module = module.id;
  }

  function sync() {
    mountPane(leftPane, 'left', state.left);
    mountPane(rightPane, 'right', state.right);
    leftSelect.value = state.left;
    rightSelect.value = state.right;
    shell.dataset.leftModule = state.left;
    shell.dataset.rightModule = state.right;
    for (const pane of [leftPane, rightPane]) {
      pane.hidden = isHiddenModule(pane === leftPane ? state.left : state.right);
      pane.toggleAttribute?.('inert', pane.hidden);
    }
    const detail = Object.freeze({ ...state });
    onModulesChanged?.(detail);
    windowRef.dispatchEvent(createModuleChangeEvent(windowRef, detail));
    scheduleResizeFrames(windowRef);
  }

  leftSelect.addEventListener('change', () => {
    state.left = selectedFor('left', leftSelect.value);
    keepOnePaneVisible();
    sync();
  });
  rightSelect.addEventListener('change', () => {
    state.right = selectedFor('right', rightSelect.value);
    keepOnePaneVisible();
    sync();
  });

  sync();
  return Object.freeze({
    getState: () => Object.freeze({ ...state }),
    setModules({ left = state.left, right = state.right } = {}) {
      state.left = selectedFor('left', left);
      state.right = selectedFor('right', right);
      if (state.left === 'god-eye' && state.right === 'god-eye')
        state.right = 'hidden';
      keepOnePaneVisible();
      sync();
    },
  });
}
