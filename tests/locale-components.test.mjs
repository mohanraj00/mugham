// The texts of the components in a locale (mohanraj00/mugham#316). The kit stores its texts in English and shows them in the
// locale, and two actors are different also if their texts are equal. tests/browser/marked-locale.js covers the real page.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindSource, fill, setLocale, validateReplay } from '../src/kit.js';

// Model the render tree. The browser checks cover the slot, keyboard and themes.
class TestNode extends EventTarget {
  children = [];
  attributes = new Map();
  dataset = {};

  constructor(tag) { super(); this.tag = tag; }
  append(...children) {
    for (const child of children) this.insertBefore(child, null);
  }
  insertBefore(child, before) {
    if (child instanceof TestNode) child.parentNode = this;
    const index = before === null ? this.children.length : this.children.indexOf(before);
    this.children.splice(index, 0, child);
  }
  remove() {
    const parent = this.parentNode;
    parent.children.splice(parent.children.indexOf(this), 1);
    this.parentNode = null;
  }
  replaceWith(node) {
    this.parentNode.insertBefore(node, this);
    this.remove();
  }
  replaceChildren(...children) {
    for (const child of this.children) if (child instanceof TestNode) child.parentNode = null;
    this.children = [];
    this.append(...children);
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  get id() { return this.getAttribute('id'); }
  set id(value) { this.setAttribute('id', value); }
  get localName() { return this.tag; }
  get firstElementChild() { return this.children[0]; }
  get classList() { return { toggle() {}, contains: (name) => (this.getAttribute('class') ?? '').split(' ').includes(name) }; }
  closest(tag) { return this.tag === tag ? this : this.parentNode?.closest(tag); }
  contains(node) { return Boolean(node && (node === this || this.contains(node.parentNode))); }
  focus() {}
  // Only the selector of a class is necessary here.
  querySelector(name) { return descendant(this, (node) => node.classList?.contains(name.slice(1))) ?? null; }
  select() {}
  get textContent() { return this.children.map((child) => child.textContent).join(''); }
  set textContent(textContent) { this.replaceChildren({ textContent }); }
}

const elements = new Map();
globalThis.Node = TestNode;
globalThis.Element = TestNode;
globalThis.HTMLElement = class extends TestNode {
  attachShadow() { return (this.shadowRoot = new TestNode()); }
};
globalThis.CSSStyleSheet = class { replaceSync() {} };
globalThis.requestAnimationFrame = queueMicrotask;
globalThis.document = {
  createElement: (tag) => elements.has(tag) ? Object.assign(new (elements.get(tag))(), { tag }) : new TestNode(tag),
  createElementNS: (namespaceURI, tag) => Object.assign(new TestNode(tag), { namespaceURI }),
  createTextNode: (textContent) => Object.assign(new TestNode('#text'), { textContent }),
};
globalThis.customElements = {
  define: (tag, constructor) => elements.set(tag, constructor),
  get: (tag) => elements.get(tag),
};

const { define } = await import('../src/components/index.js');
const { MuThread } = await import('../src/thread/index.js');
// The check of a record shows no text, so the page can set the locale after it. Else the next call throws.
const early = validateReplay({ format: 1, captured: '2026-12-05T10:00:00.000Z', kit: '1.2.1', theme: 'default', contracts: { 'old-panel': '1.0.0', image: '1.0.0' }, sources: [],
  content: { kind: 'arrange', region: 'answer', items: [{ component: 'old-panel', version: '1.0.0', data: {}, slots: { authorship: { type: 'agent', id: 'a-1' } } },
    { component: 'image', version: '1.0.0', data: { url: 'https://images.example/a.png', alt: 'A map', width: 4, height: 3 }, slots: { authorship: { type: 'agent', id: 'a-1' } } }] }, fixed: [] });
setLocale('de-DE', { texts: { 'nav.page': 'Seite {page}', 'approval.approve': 'Genehmigen', 'approval.reject': 'Ablehnen', 'author.short': 'Von {type}s{id}', 'author.human': 'Person',
  'author.agent': 'Persons', 'run.steps': 'Laufschritte', 'run.earlier': { one: '{count} früher: {label}', other: '{count} früher: {label}' },
  'upload.remove': 'Entfernen', 'upload.remove_name': '{name} entfernen', 'upload.refused': '{reason} ({name})', 'upload.bad_type': 'Falscher Typ. Erlaubt: {types}.',
  'chart.point': '{value} für {category}, {series}', 'refusal.message': 'Nachricht abgelehnt.', 'refusal.message_said': 'Nachricht abgelehnt.' } });
define();

function descendant(node, matches) {
  for (const child of node.children ?? []) {
    if (matches(child)) return child;
    const nested = descendant(child, matches);
    if (nested) return nested;
  }
}


const shown = (node) => node.textContent;
const part = (root, name) => descendant(root, (node) => node.getAttribute?.('part') === name);
const ACTOR = { type: 'agent', id: 'T1' };
const confirm = { message: 'Reject the move?', label: 'Yes' };

function approvals(actor) {
  const node = new (elements.get('mu-approval-queue'))();
  const show = (by) => {
    node.actor = by;
    node.fill = fill('approval-queue', { label: 'Moves', items: [{ id: 'm', title: 'Move', summary: 'East shelf' }] }, { slots: { authorship: by } });
  };
  show(actor);
  node.bind('m', { approve: { tool: 'tray.approve', confirm }, reject: { tool: 'tray.reject', confirm } });
  const controls = [];
  descendant(node.shadowRoot, (child) => child.localName === 'mu-action-button' && controls.push(child) && false);
  return { node, show, controls };
}

test('a decision shows its translation, and its binding and its fill stay in English', () => {
  const { controls } = approvals(ACTOR);
  assert.deepEqual(controls.map(({ action }) => action.label), ['Approve', 'Reject']);
  assert.deepEqual(controls.map((control) => control.fill.data.label), ['Approve', 'Reject']);
  assert.deepEqual(controls.map((control) => shown(part(control.shadowRoot, 'button'))), ['Genehmigen', 'Ablehnen']);
  assert.deepEqual(controls.map((control) => part(control.shadowRoot, 'button').getAttribute('aria-label')), ['Genehmigen:', 'Ablehnen:']);
});

test('a pending decision shows its author if a different actor has the same text', () => {
  const { node, show, controls } = approvals({ type: 'agent', id: 'T1' });
  let request;
  controls[1].addEventListener('mu-action', (event) => { request = event.detail; });
  const press = (name) => part(controls[1].shadowRoot, name).dispatchEvent(new Event('click'));
  press('button');
  press('accept');
  const context = () => descendant(node.shadowRoot, (child) => child.getAttribute?.('class') === 'bound-context');
  show({ type: 'agent', id: 'T1' });
  assert.equal(context().hidden, true);
  show({ type: 'human', id: 'sT1' });
  assert.equal(shown(part(node.shadowRoot, 'authorship')), 'Von PersonssT1');
  assert.equal(context().hidden, false);
  assert.equal(shown(context()), 'Von PersonssT1');
  // The receipt stops the timer of the action.
  assert.equal(node.receipt({ id: request.id, ok: true }), true);
});

test('the offline queue shows the translation of a decision, and the label of the page stays', () => {
  const node = new (elements.get('mu-action-queue'))();
  const action = (key, label) => fill('queued-action', { key, label, state: 'queued' });
  node.fill = fill('action-queue', { label: 'Queue', actions: [action('a', 'Reject'), action('b', 'Renew')] });
  const names = [];
  descendant(node.shadowRoot, (child) => child.getAttribute?.('part') === 'name' && names.push(shown(child)) && false);
  assert.deepEqual(names, ['Ablehnen', 'Renew']);
});

test('the run steps show the translation of the English label', () => {
  const name = (label) => {
    const node = new (elements.get('mu-run-steps'))();
    node.actor = ACTOR;
    node.fill = fill('run-steps', { label, steps: [{ id: 's', name: 'Search', state: 'running' }] }, { slots: { authorship: ACTOR } });
    return part(node.shadowRoot, 'list').getAttribute('aria-label');
  };
  assert.equal(name('Run steps'), 'Laufschritte');
  assert.equal(name('Run steps (2 earlier steps not shown)'), '2 früher: Laufschritte');
  assert.equal(name('Tray search'), 'Tray search');
});

test('a translation puts the name of a file after the reason, and it names the Remove control', () => {
  const node = new (elements.get('mu-upload'))();
  node.action = { tool: 'tray.upload', label: 'Photos', accept: ['.txt'], max_size: 1000, max_files: 2 };
  node.actor = ACTOR;
  node.fill = fill('upload', { label: 'Photos' }, { slots: { authorship: ACTOR } });
  const input = descendant(node.shadowRoot, (child) => child.tag === 'input');
  input.files = [{ name: 'photo.png', size: 5, type: 'image/png' }, { name: 'report.txt', size: 5, type: 'text/plain' }];
  input.dispatchEvent(new Event('change'));
  assert.match(shown(node.shadowRoot), /Falscher Typ\. Erlaubt: \.txt\. \(photo\.png\)/);
  const remove = part(node.shadowRoot, 'remove');
  assert.deepEqual([shown(remove), remove.getAttribute('aria-label')], ['Entfernen', 'report.txt entfernen']);
});

test('a page checks a replay record before it sets the locale', () => {
  assert.deepEqual(early, []);
});

test('a page button shows the number that its name has', () => {
  const node = new (elements.get('mu-pagination'))();
  node.fill = fill('pagination', { label: 'Seiten', page: 1200, page_count: 1200 });
  const button = descendant(node.shadowRoot, (child) => child.getAttribute?.('id') === 'page-1200');
  assert.deepEqual([shown(button), button.getAttribute('aria-label')], ['1.200', 'Seite 1.200']);
});

// The expected texts: docs/contracts/locale.md, "Numbers and dates". The fill gives the wrong units for the column.
test('a raw amount in a chart has the currency of its column, and the units of the fill do not show', async () => {
  const page = new TestNode('section');
  bindSource(page, 'fees', { columns: [{ name: 'month', type: 'text' }, { name: 'fee', type: 'number', format: 'currency', currency: 'EUR' },
    { name: 'share', type: 'number', format: 'percent' }, { name: 'count', type: 'number' }], rows: [{ month: 'April', fee: 1e-7, share: 1e-7, count: 1e-7 }, { month: 'May', fee: 12, share: 0.07, count: 3 }] });
  const chart = async (...columns) => {
    const node = Object.assign(new (elements.get('mu-chart'))(), { isConnected: true });
    page.append(node);
    node.actor = ACTOR;
    node.fill = fill('chart', { title: 'Fees', type: 'bar', units: 'USD', x_label: 'Month', y_label: 'Value', labels: columns, source: { source: 'fees', columns: ['month', ...columns] } },
      { slots: { authorship: ACTOR } });
    node.connectedCallback?.();
    for (let tries = 0; node.dataset.state === 'loading' && tries < 50; tries += 1) await new Promise((done) => setTimeout(done, 2));
    const all = (root, tag) => (root.children ?? []).flatMap((child) => [...(child.tag === tag ? [child] : []), ...all(child, tag)]);
    const plain = (item) => shown(item).replace(/\u00a0/g, ' ');
    return { points: all(node.shadowRoot, 'title').map(plain), labels: all(node.shadowRoot, 'text').map(plain), title: plain(all(node.shadowRoot, 'p').find((item) => shown(item).startsWith('Value'))) };
  };
  const fee = await chart('fee');
  assert.deepEqual(fee.points, ['1e-7 EUR für April, fee', '12,00 € für May, fee']);
  assert.ok(fee.labels.includes('1: 1e-7 EUR') && fee.labels.includes('1: 12,00 €'), fee.labels.join(' | '));
  assert.equal(fee.title, 'Value');
  const share = await chart('share');
  assert.deepEqual([share.points, share.title], [['1e-7 für April, share', '7 % für May, share'], 'Value']);
  const both = await chart('fee', 'count');
  assert.deepEqual([both.points.slice(2), both.title], [['1e-7 USD für April, count', '3 USD für May, count'], 'Value (USD)']);
});

test('a translation puts the value of a chart point first', () => {
  const node = new (elements.get('mu-chart'))();
  node.actor = ACTOR;
  node.fill = fill('chart', { title: 'Fees', type: 'bar', units: 'EUR', x_label: 'Month', y_label: 'Fee', categories: ['April'],
    series: [fill('chart-series', { label: 'Beds', values: [12] })] }, { slots: { authorship: ACTOR } });
  assert.equal(shown(part(node.shadowRoot, 'value')), '12 EUR für April, Beds');
  assert.equal(shown(descendant(node.shadowRoot, (child) => child.tag === 'title')), '12 EUR für April, Beds');
});

test('the thread says a refused message with one period', async () => {
  const thread = new MuThread();
  await thread.read([{ type: 'ACTIVITY_SNAPSHOT', messageId: 'm', activityType: 'mugham.fill', content: { format: 2, fill: {} } }]);
  await new Promise((done) => setTimeout(done, 20));
  assert.match(shown(thread.shadowRoot), /Nachricht abgelehnt\./);
  assert.doesNotMatch(shown(thread.shadowRoot), /Nachricht abgelehnt\.\./);
});
