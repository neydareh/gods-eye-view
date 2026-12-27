import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PINNED_LIST_ID,
  pinnedListSignature,
  renderPinnedList,
} from './pinnedList.js';

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.hidden = false;
    this.textContent = '';
    this.dataset = {};
    this.attributes = {};
    this._listeners = new Map();
  }

  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name.startsWith('data-')) this.dataset[name.slice(5)] = String(value);
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  replaceChildren(...children) {
    this.children = [...children];
  }

  removeChild(child) {
    this.children = this.children.filter((candidate) => candidate !== child);
  }

  addEventListener(name, listener) {
    if (!this._listeners.has(name)) this._listeners.set(name, new Set());
    this._listeners.get(name).add(listener);
  }

  raise(name) {
    for (const listener of [...(this._listeners.get(name) ?? [])]) {
      listener({ type: name, target: this });
    }
  }

  click() {
    this.raise('click');
  }
}

const fakeDocument = { createElement: (tagName) => new FakeElement(tagName) };

function rowFor(title, extra = {}) {
  return {
    key: `${title}-key`,
    title,
    details: extra.details ?? [],
    accessibilityLabel: extra.accessibilityLabel ?? title,
    ...extra,
  };
}

test('a row shows the title and at most two detail lines', () => {
  const root = new FakeElement('aside');
  renderPinnedList({
    root,
    documentRef: fakeDocument,
    rows: [
      rowFor('SCADA alarm', {
        details: ['scada-practice-pressure-001 · 910 kPa', 'Focus map and open alarm evidence', 'third line'],
      }),
    ],
  });

  assert.equal(root.hidden, false);
  const [header, body] = root.children;
  assert.equal(header.children[0].textContent, 'PINNED');
  assert.equal(header.children[1].textContent, '1', 'the header counts the listed cards');
  const [row] = body.children;
  const main = row.children[0];
  const texts = main.children[1].children.map((child) => child.textContent);
  assert.deepEqual(texts, [
    'SCADA alarm',
    'scada-practice-pressure-001 · 910 kPa',
    'Focus map and open alarm evidence',
  ]);
});

test('clicking a row runs the activation the map card had', () => {
  const root = new FakeElement('aside');
  const activated = [];
  renderPinnedList({
    root,
    documentRef: fakeDocument,
    rows: [rowFor('Session health: Stale.', { activate: () => activated.push('map') })],
    onActivate: (row) => {
      activated.push(row.title);
      row.activate();
    },
  });
  root.children[1].children[0].children[0].click();
  assert.deepEqual(activated, ['Session health: Stale.', 'map']);
});

test('a form row opens in place and submits the values that were typed', () => {
  const root = new FakeElement('aside');
  const submitted = [];
  const row = rowFor('Create zone', {
    form: {
      fields: [
        { name: 'name', label: 'Name', value: 'New zone' },
        { name: 'west', label: 'West', value: '-96.7' },
      ],
      submitLabel: 'Create zone',
      submit: (values) => submitted.push(values),
    },
  });
  let expanded = false;
  const draw = () =>
    renderPinnedList({
      root,
      documentRef: fakeDocument,
      rows: [row],
      isExpanded: () => expanded,
      onToggle: () => {
        expanded = !expanded;
        draw();
      },
    });

  draw();
  const closed = root.children[1].children[0];
  assert.equal(closed.children.length, 1, 'a closed form row is just the row');
  closed.children[0].click();

  const opened = root.children[1].children[0];
  const form = opened.children[1];
  assert.ok(form, 'the click opened the form inside the row');
  const nameInput = form.children[0].children[0];
  assert.equal(nameInput.attributes.name, 'name');
  nameInput.value = 'North valve';
  nameInput.raise('input');
  form.children[form.children.length - 1].click();

  assert.deepEqual(submitted, [{ name: 'North valve', west: '-96.7' }]);
});

test('the dock folds to its header so it cannot wall off the panel rail', () => {
  const root = new FakeElement('aside');
  const rows = [rowFor('SCADA alarm', { details: ['910 kPa'] })];
  let collapsed = false;
  let lastRequest = null;
  const draw = () =>
    renderPinnedList({
      root,
      documentRef: fakeDocument,
      rows,
      collapsed,
      onToggleCollapsed: (next) => {
        lastRequest = next;
        collapsed = next;
        draw();
      },
    });

  draw();
  const [openHeader, openBody] = root.children;
  assert.ok(openBody, 'an open dock lists its rows');
  assert.equal(openHeader.attributes['aria-expanded'], 'true');
  assert.equal(openHeader.children[0].textContent, '▾');

  openHeader.click();
  assert.equal(lastRequest, true, 'the header asks to fold');
  assert.equal(root.children.length, 1, 'a folded dock is just its header');
  assert.equal(root.children[0].attributes['aria-expanded'], 'false');
  assert.equal(root.children[0].children[0].textContent, '▸');
});

test('an empty list hides the dock instead of leaving an empty frame', () => {
  const root = new FakeElement('aside');
  renderPinnedList({ root, documentRef: fakeDocument, rows: [rowFor('Anything')] });
  assert.equal(root.hidden, false);

  renderPinnedList({ root, documentRef: fakeDocument, rows: [] });
  assert.equal(root.hidden, true);
  assert.deepEqual(root.children, []);
});

test('the signature changes with the rows and with an open form', () => {
  const rows = [rowFor('SCADA alarm', { details: ['910 kPa'], form: { fields: [], submitLabel: 'Focus', submit() {} } })];
  const closed = pinnedListSignature(rows, () => false);
  assert.equal(pinnedListSignature(rows, () => false), closed, 'unchanged rows keep the signature so the dock is not rebuilt');
  assert.notEqual(pinnedListSignature(rows, () => true), closed, 'opening a form must rebuild');
  assert.notEqual(pinnedListSignature([...rows, rowFor('Drone mission')], () => false), closed, 'a new card must rebuild');
  assert.equal(pinnedListSignature([], () => false), '0');
  assert.equal(PINNED_LIST_ID, 'world-overlay-pinned-list');
});
