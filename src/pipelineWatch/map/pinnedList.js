/**
 * Pinned cards as a fixed list instead of cards on the map.
 *
 * A pinned card is drawn for as long as its subject exists, so a cluster of
 * them ends up covering the map exactly where the operator is looking. This
 * renderer takes those same entries and lays them out as rows in one docked
 * list, and the row is the way back to the anchor: a row activates the entry
 * the card used to carry, and an entry that owns a form opens that form inside
 * the row.
 *
 * The module owns no global state and no timers. It builds DOM from the entries
 * it is handed and returns nothing, so the overlay can render it once per frame
 * behind a signature check.
 */

export const PINNED_LIST_ID = 'world-overlay-pinned-list';
export const PINNED_LIST_HEADER = 'PINNED';
export const PINNED_LIST_ARIA_LABEL = 'Pinned cards';

/** Detail lines one row shows before the rest are dropped. */
const MAX_ROW_DETAILS = 2;

function setClass(element, name) {
  element?.setAttribute?.('class', name);
}

function span(documentRef, className, text) {
  const element = documentRef.createElement('span');
  setClass(element, className);
  element.textContent = String(text ?? '');
  return element;
}

/**
 * A stable description of what a render would produce.
 *
 * The overlay paints every frame; rebuilding the list on each one would throw
 * away focus and typed form input, so an unchanged signature skips the render.
 * @param {ReadonlyArray<object>} rows
 * @param {(key: string) => boolean} isExpanded
 * @returns {string}
 */
export function pinnedListSignature(rows, isExpanded = () => false, collapsed = false) {
  if (!Array.isArray(rows) || rows.length === 0) return '0';
  return (collapsed ? 'c\u001c' : 'o\u001c') + rows
    .map((row) => {
      const expanded = row.form && isExpanded(row.key) ? '1' : '0';
      return [
        row.key,
        row.title,
        (row.details ?? []).join('\u001f'),
        expanded,
        row.form ? row.form.submitLabel : '',
      ].join('\u001e');
    })
    .join('\u001d');
}

function buildForm(documentRef, row) {
  const form = documentRef.createElement('div');
  setClass(form, 'pinned-row-form');
  const values = Object.fromEntries(
    row.form.fields.map((field) => [field.name, field.value]),
  );
  for (const field of row.form.fields) {
    const label = documentRef.createElement('label');
    setClass(label, 'pinned-row-field');
    label.textContent = field.label;
    const input = documentRef.createElement('input');
    input.setAttribute('type', field.type || 'text');
    input.setAttribute('name', field.name);
    input.value = field.value;
    input.addEventListener?.('input', () => {
      values[field.name] = input.value;
    });
    label.appendChild(input);
    form.appendChild(label);
  }
  const submit = documentRef.createElement('button');
  submit.setAttribute('type', 'button');
  setClass(submit, 'pinned-row-submit');
  submit.textContent = row.form.submitLabel;
  submit.setAttribute('aria-label', `${row.accessibilityLabel || row.title}: ${row.form.submitLabel}`);
  submit.addEventListener?.('click', () => row.form.submit({ ...values }));
  form.appendChild(submit);
  return form;
}

function buildRow(documentRef, row, isExpanded, onToggle, onActivate) {
  const wrapper = documentRef.createElement('div');
  setClass(wrapper, 'pinned-row');
  wrapper.dataset.key = row.key;

  const main = documentRef.createElement('button');
  main.setAttribute('type', 'button');
  setClass(main, 'pinned-row-main');
  main.setAttribute('aria-label', row.accessibilityLabel || row.title);
  if (row.selected) main.setAttribute('aria-current', 'true');
  main.appendChild(span(documentRef, 'pinned-row-dot', ''));
  const body = documentRef.createElement('span');
  setClass(body, 'pinned-row-body');
  body.appendChild(span(documentRef, 'pinned-row-title', row.title));
  for (const line of (row.details ?? []).slice(0, MAX_ROW_DETAILS)) {
    body.appendChild(span(documentRef, 'pinned-row-detail', line));
  }
  main.appendChild(body);
  const expanded = !!(row.form && isExpanded(row.key));
  if (row.form) main.setAttribute('aria-expanded', String(expanded));
  main.addEventListener?.('click', () => {
    if (row.form) {
      onToggle(row.key);
      return;
    }
    if (typeof onActivate === 'function') onActivate(row);
    else if (typeof row.activate === 'function') row.activate();
  });
  wrapper.appendChild(main);
  if (expanded) wrapper.appendChild(buildForm(documentRef, row));
  return wrapper;
}

/**
 * Draw the pinned list into `root`.
 *
 * An empty list hides the whole aside rather than leaving an empty frame behind.
 * @param {object} options
 * @param {HTMLElement} options.root Dock element created by the overlay.
 * @param {Document} options.documentRef
 * @param {ReadonlyArray<object>} options.rows
 * @param {(key: string) => boolean} [options.isExpanded]
 * @param {(key: string) => void} [options.onToggle]
 * @param {(row: object) => void} [options.onActivate] Runs the row's activation; the host uses it to announce the focus change.
 */
export function renderPinnedList({
  root,
  documentRef,
  rows = [],
  isExpanded = () => false,
  onToggle = () => {},
  onActivate = null,
  collapsed = false,
  onToggleCollapsed = null,
}) {
  if (!root || !documentRef) return;
  const list = Array.isArray(rows) ? rows : [];
  if (list.length === 0) {
    root.hidden = true;
    if (typeof root.replaceChildren === 'function') root.replaceChildren();
    else root.textContent = '';
    return;
  }
  root.hidden = false;

  // The dock sits over the right-hand panel rail, so it has to be able to fold
  // down to its header: a list that permanently hides DISPLAY, CCTV and CONTEXT
  // is not a dock, it is a wall.
  const header = documentRef.createElement(onToggleCollapsed ? 'button' : 'header');
  setClass(header, 'pinned-list-header');
  header.setAttribute('aria-label', `${PINNED_LIST_ARIA_LABEL} ${list.length}`);
  if (onToggleCollapsed) {
    header.setAttribute('type', 'button');
    header.setAttribute('aria-expanded', String(!collapsed));
    header.addEventListener?.('click', () => onToggleCollapsed(!collapsed));
    header.appendChild(
      span(documentRef, 'pinned-list-chevron', collapsed ? '▸' : '▾'),
    );
  }
  header.appendChild(span(documentRef, 'pinned-list-title', PINNED_LIST_HEADER));
  header.appendChild(span(documentRef, 'pinned-list-count', String(list.length)));

  const nodes = [header];
  if (!collapsed) {
    const body = documentRef.createElement('div');
    setClass(body, 'pinned-list-rows');
    for (const row of list) {
      body.appendChild(
        buildRow(documentRef, row, isExpanded, onToggle, onActivate),
      );
    }
    nodes.push(body);
  }

  if (typeof root.replaceChildren === 'function') root.replaceChildren(...nodes);
  else {
    while (root.firstChild) root.removeChild(root.firstChild);
    for (const node of nodes) root.appendChild(node);
  }
}
