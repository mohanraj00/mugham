// Each place that keeps content or paints later, through one session change (mohanraj00/mugham#314). Expected results
// come from docs/contracts/session.md: after a change or a sign-out, no text of the old person is in the page, in a
// form value or in an event. Each row starts the work as ana, and the driver changes the session, then runs the late
// work. With no change, the same row must show the text, so an empty page cannot pass. The data is synthetic.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { EXPRESSIONS, MARKUP, viewFields } from './source-literals.mjs';

// A small model of the page: a tree with shadow roots, connect callbacks and events that bubble. The browser check
// tests/browser/session.mjs covers the real frames, the real focus events and the rich text editor.
let body;
let frames = [];
let sent = [];
let focused = null;
const elements = new Map();
// The table collections reflect the current children, also when a caller keeps the collection.
const collection = (get) => new Proxy({
  get length() { return get().length; },
  item(index) { return get()[index] ?? null; },
  namedItem(name) { return name ? get().find((node) => ['id', 'name'].some((key) => node.getAttribute(key) === name)) ?? null : null; },
  *[Symbol.iterator]() { for (let index = 0; index < this.length; index += 1) yield this[index]; },
}, { get: (target, key) => typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) ? get()[key] : Reflect.get(target, key) });
class Page extends EventTarget {
  childNodes = [];
  attributes = new Map();
  dataset = {};
  parentNode = null;
  hidden = false;
  style = { setProperty() {} };
  constructor(tag) { super(); this.tag = tag; }
  get nodeType() { return this.tag === '#text' ? 3 : 1; }
  get localName() { return this.tag; }
  get children() { return this.childNodes.filter((node) => node.nodeType === 1); }
  get childElementCount() { return this.children.length; }
  #rows;
  #cells;
  get rows() {
    if (['thead', 'tbody', 'tfoot'].includes(this.tag)) {
      return this.#rows ??= collection(() => this.children.filter((node) => node.tag === 'tr'));
    }
  }
  get cells() {
    if (this.tag === 'tr') return this.#cells ??= collection(() => this.children.filter((node) => ['td', 'th'].includes(node.tag)));
  }
  get firstChild() { return this.childNodes[0] ?? null; }
  get firstElementChild() { return this.children[0] ?? null; }
  get nextSibling() { return this.parentNode.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  get isConnected() {
    for (let at = this; at; at = at.parentNode ?? at.host ?? null) if (at === body) return true;
    return false;
  }
  call(name) {
    this[name]?.();
    for (const node of [...this.childNodes]) node.call(name);
    this.shadowRoot?.call(name);
  }
  insertBefore(child, before) {
    const node = child instanceof Page ? child : document.createTextNode(String(child));
    node.remove();
    if (before && before.parentNode !== this) throw new Error('NotFoundError: the reference node is not a child');
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, node);
    node.parentNode = this;
    if (this.isConnected) node.call('connectedCallback');
    return node;
  }
  append(...nodes) { for (const node of nodes) this.insertBefore(node, null); }
  prepend(...nodes) {
    const items = nodes.map((node) => node instanceof Page ? node : document.createTextNode(String(node)));
    for (const node of new Set(items)) node.remove();
    const first = this.firstChild;
    for (const node of [...new Set(items.reverse())].reverse()) this.insertBefore(node, first);
  }
  before(...nodes) { for (const node of nodes) this.parentNode.insertBefore(node, this); }
  after(node) { this.parentNode.insertBefore(node, this.nextSibling); }
  addEventListener(type, call, options) {
    if (options !== true) { super.addEventListener(type, call, options); return; }
    this.captures = [...(this.captures ?? []), [type, call]];
  }
  remove() {
    if (!this.parentNode) return;
    // A browser can send these events when a focused control goes.
    for (let at = focused; at; at = at.parentNode ?? at.host ?? null) {
      if (at !== this) continue;
      const left = focused;
      focused = null;
      for (const type of ['change', 'blur', 'focusout']) left.dispatchEvent(new Event(type, { bubbles: type !== 'blur' }));
    }
    if (!this.parentNode) return;
    const connected = this.isConnected;
    this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
    this.parentNode = null;
    if (connected) this.call('disconnectedCallback');
  }
  replaceWith(node) { this.parentNode.insertBefore(node, this); this.remove(); }
  replaceChildren(...nodes) { for (const node of [...this.childNodes]) node.remove(); this.append(...nodes); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  toggleAttribute(name, on) { if (on) this.attributes.set(name, ''); else this.attributes.delete(name); }
  get className() { return this.getAttribute('class') ?? ''; }
  set className(value) { this.setAttribute('class', value); }
  get classList() { return { contains: (name) => this.className.split(' ').includes(name), add() {}, remove() {}, toggle() {} }; }
  contains(node) { for (let at = node; at; at = at.parentNode) if (at === this) return true; return false; }
  matches(selector) {
    if (selector === '*') return true;
    if (selector === '[data-mu-region]') return this.dataset.muRegion !== undefined;
    if (selector === '[data-mu-density]') return this.dataset.muDensity !== undefined;
    if (selector.startsWith('.')) return this.classList.contains(selector.slice(1));
    const part = /^\[part="(.+)"\]$/.exec(selector);
    return part ? this.getAttribute('part') === part[1] : this.tag === selector;
  }
  querySelectorAll(selector) {
    if (selector === ':scope > [data-replay]') return this.children.filter((node) => node.dataset.replay !== undefined);
    const [ancestor, ...rest] = selector.split(' ');
    const matches = this.children.flatMap((node) => [...(node.matches(ancestor) ? [node] : []), ...node.querySelectorAll(ancestor)]);
    if (!rest.length) return matches;
    return [...new Set(matches.flatMap((node) => node.querySelectorAll(rest.join(' '))))];
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  closest(selector) { for (let at = this; at; at = at.parentNode) if (at.matches(selector)) return at; return null; }
  getRootNode() { return this.parentNode ? this.parentNode.getRootNode() : this; }
  focus() { if (this.isConnected) focused = this; }
  get activeElement() {
    for (let at = focused; at; at = at.getRootNode().host) if (this.contains(at)) return at;
    return null;
  }
  select() {}
  get textContent() { return this.tag === '#text' ? this.words : this.childNodes.map((node) => node.textContent).join(''); }
  set textContent(value) { if (this.tag === '#text') this.words = value; else this.replaceChildren(value); }
  dispatchEvent(event) {
    if (event.type.startsWith('mu-')) sent.push(`${event.type} ${JSON.stringify(event.detail ?? null)}`);
    let stopped = false;
    const path = [];
    for (let at = this; at; at = at.parentNode ?? at.host ?? null) path.push(at);
    Object.defineProperties(event, { target: { value: this, configurable: true }, composedPath: { value: () => path, configurable: true },
      stopPropagation: { value: () => { stopped = true; }, configurable: true },
      stopImmediatePropagation: { value: () => { stopped = true; }, configurable: true } });
    for (const at of [...path].reverse()) {
      for (const [type, call] of at.captures ?? []) if (type === event.type && !stopped) call(event);
    }
    if (stopped) return !event.defaultPrevented;
    for (const at of event.bubbles ? path : [this]) {
      EventTarget.prototype.dispatchEvent.call(at, event);
      if (stopped) break;
    }
    return !event.defaultPrevented;
  }
}
globalThis.Node = Page;
globalThis.Element = Page;
globalThis.HTMLElement = class extends Page {
  attachShadow() { return (this.shadowRoot = Object.assign(new Page('#root'), { host: this })); }
};
globalThis.CSSStyleSheet = class { replaceSync() {} };
globalThis.MutationObserver = class { observe() {} disconnect() {} };
globalThis.requestAnimationFrame = (frame) => frames.push(frame);
globalThis.document = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {},
  createElement: (tag) => (elements.has(tag) ? Object.assign(new (elements.get(tag))(), { tag }) : new Page(tag)),
  createElementNS: (_, tag) => new Page(tag),
  createTextNode: (words) => Object.assign(new Page('#text'), { words }) };
globalThis.customElements = { define: (tag, type) => elements.set(tag, type), get: (tag) => elements.get(tag) };
body = new Page('body');

const { define } = await import('../src/thread/index.js');
const { PERSON, onSessionChange } = await import('../src/session.js');
const { MuElement } = await import('../src/primitives/base.js');
const { register } = await import('../src/render/registry.js');
const { CATALOG } = await import('../src/render/catalog.js');
const { bindFollowUp, bindSession, bindSource, createKit, fill, onAction, queueActions, surface } = await import('../src/kit.js');
const { deliverReceipt } = await import('../src/actions/action.js');
const { memoryStore, openQueue } = await import('../src/offline/queue.js');
const { pressFollowUp } = await import('../src/render/follow-up-view.js');
const { groupSelect, sourceViewRows } = await import('../src/render/group-view.js');
const { captureReplay, validateReplay } = await import('../src/replay/record.js');
const { DENSITY_TOKENS, showReplay } = await import('../src/replay/show.js');
define();

const ANA = 'ana@north#1';
const BEN = 'ben@south#1';
const TEXT = 'Atlas of rivers';
const AGENT = { type: 'agent', id: 'desk-helper' };
const RENEW = { tool: 'loan.renew', label: 'Renew', arguments: { loan: 'L-1' } };
const COLUMNS = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'fee', type: 'number' },
  { name: 'state', type: 'enum', values: ['open', 'late'] }];
const ROWS = [{ id: 'A-1', title: 'First', fee: 1, state: 'open' }, { id: 'A-2', title: TEXT, fee: 2, state: 'late' }];
const kit = createKit({ actor: AGENT });

const paint = () => { const now = frames; frames = []; for (const frame of now) frame(); };
const settle = async () => { await new Promise((done) => setTimeout(done, 5)); paint(); };
const deep = (node) => [node, ...node.childNodes.flatMap(deep), ...(node.shadowRoot ? deep(node.shadowRoot) : [])];
const shown = (root) => deep(root).map((node) => [node.words, node.value]).flat().filter((value) => typeof value === 'string').join(' ');
const find = (root, test) => deep(root).find(test);
const part = (root, name) => find(root, (node) => node.getAttribute?.('part') === name);
const click = (node) => node.dispatchEvent(new Event('click', { bubbles: true }));

let count = 0;
function* message(text = TEXT) {
  const messageId = `m${count += 1}`;
  yield { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant', metadata: { mugham: { actor: AGENT } } };
  yield { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text };
  yield { type: 'TEXT_MESSAGE_END', messageId };
}
const say = (thread, text) => { for (const event of message(text)) thread.push(event, { session: ANA }); };
const thread = (parent) => {
  const node = document.createElement('mu-thread');
  parent?.append(node);
  return node;
};
const work = (root, name = 'answer') => surface(root, { regions: [{ name, allow: ['card'], max: 1 }], actor: AGENT });
const arrange = (on, title) => on.arrange({ arrange: 'answer', items: [fill('card', { title })] }, { session: ANA });
// Cover the default content of the region with an arrange fill. With no session change, uncover puts it back.
const cover = ({ desk, region }) => {
  const kept = [...region.childNodes];
  assert.deepEqual(arrange(work(desk), 'Cover'), []);
  return () => { if (!kept[0].isConnected) region.replaceChildren(...kept); };
};
const SOURCES = {
  table: { label: 'Loans', columns: ['Title'], source: { source: 'loans', columns: ['title'] } },
  'card-grid': { label: 'Loans', labels: ['Title'], source: { source: 'loans', columns: ['title'] } },
  'data-grid': { label: 'Loans', columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })],
    source: { source: 'loans', columns: ['title'] } },
  chart: { title: 'Fees', type: 'bar', units: 'EUR', x_label: 'Loan', y_label: 'Fee', labels: ['Fee'],
    source: { source: 'loans', columns: ['title', 'fee'] } },
};
// A fetch gives the rows of ana only to the first open. Each later open gets no row.
function loans(desk, wait = null) {
  let opens = 0;
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => {
    const first = (opens += 1) === 1;
    if (first) await wait;
    return first ? ROWS : [];
  } });
}
const gate = () => { let open; const wait = new Promise((done) => { open = done; }); return { wait, open }; };

const control = (node) => find(node, (each) => each.tag === 'input');
const type = (input, text) => {
  input.focus();
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const key = (node, name) => node.dispatchEvent(Object.assign(new Event('keydown', { bubbles: true }), { key: name }));
const note = fill('field', { label: 'Note', name: 'note' });
const SAVE = { tool: 'note.save', title: 'Note', label: 'Save', arguments: {}, editable: { note: 'Note' } };
const grid = (parent) => kit.mount('data-grid', { label: 'Notes', columns: SOURCES['data-grid'].columns,
  rows: [fill('data-grid-row', { key: 'A-1', label: 'First', cells: [fill('text-cell', { value: 'Plain' })] })] },
{ parent, action: { tool: 'note.set', title: 'Notes', rows: { 'A-1': 'First' }, columns: { title: { label: 'Title', type: 'text' } } } });
const cell = (node) => deep(node).filter((each) => each.tag === 'td').at(-1);
// The region has its first fill before it is below a session root.
const early = () => {
  const box = new Page('div');
  const region = new Page('section');
  region.dataset.muRegion = 'answer';
  box.append(region);
  assert.deepEqual(arrange(work(box), TEXT), []);
  return box;
};
const bar = (change) => async ({ desk }) => {
  loans(desk);
  const source = { source: 'loans', columns: ['title', 'state'], view: { filter: [{ column: 'state', equals: 'open' }] } };
  const node = kit.mount('table', { ...SOURCES.table, columns: ['Title', 'State'], source }, { parent: desk });
  await settle();
  const select = find(node, (each) => each.tag === 'select');
  return () => change(select);
};

// Each row gives a start function. It starts the work as ana and gives the late work.
const PLACES = {
  'default-thread': (at) => { say(thread(at.region)); paint(); return cover(at); },
  'default-thread-deep': (at) => {
    const box = new Page('div');
    at.region.append(box);
    say(thread(box));
    paint();
    return cover(at);
  },
  ...Object.fromEntries(Object.entries(SOURCES).flatMap(([name, data]) => [
    [`default-source ${name}`, async (at) => { loans(at.desk); kit.mount(name, data, { parent: at.region }); await settle(); return cover(at); }],
    [`detached-source ${name}`, async ({ desk }) => {
      loans(desk);
      const node = kit.mount(name, data, { parent: desk });
      await settle();
      node.remove();
      return () => desk.append(node);
    }],
    [`rows-late ${name}`, async ({ desk }) => { const { wait, open } = gate(); loans(desk, wait); kit.mount(name, data, { parent: desk }); return open; }],
  ])),
  'bound-rows': async ({ desk }) => {
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
    kit.mount('table', SOURCES.table, { parent: desk });
    await settle();
    return () => {};
  },
  'detached-thread': ({ desk }) => { const node = thread(desk); say(node); paint(); node.remove(); return () => desk.append(node); },
  'early-thread': ({ desk }) => { const node = thread(); say(node); paint(); return () => desk.append(node); },
  'detached-push': ({ desk }) => { const node = thread(desk); node.remove(); return () => { say(node); desk.append(node); }; },
  'earlier-surface': ({ desk }) => {
    const side = new Page('section');
    side.dataset.muRegion = 'side';
    desk.append(side);
    assert.deepEqual(arrange(work(desk), TEXT), []);
    work(desk, 'side');
    return () => {};
  },
  'detached-region': ({ desk, region }) => { assert.deepEqual(arrange(work(desk), TEXT), []); region.remove(); return () => desk.append(region); },
  'early-region': ({ desk }) => { desk.append(early()); return () => {}; },
  'early-region-detached': ({ desk }) => { const box = early(); desk.append(box); box.remove(); return () => desk.append(box); },
  'early-region-unattached': ({ desk }) => { const box = early(); return () => desk.append(box); },
  'kept-item': ({ desk }) => { const on = work(desk); arrange(on, TEXT); arrange(on, TEXT); return () => {}; },
  'arrange-late': ({ desk }) => { const on = work(desk); return () => arrange(on, TEXT); },
  'typed-text in default content': (at) => {
    const node = kit.mount('field', { label: 'Note', name: 'note' }, { parent: at.region });
    find(node, (each) => each.tag === 'input').value = TEXT;
    return cover(at);
  },
  'typed-text in page content': ({ desk }) => {
    const node = kit.mount('field', { label: 'Note', name: 'note' }, { parent: desk });
    find(node, (each) => each.tag === 'input').value = TEXT;
    return () => {};
  },
  'typed-text with the focus': ({ desk }) => { type(control(kit.mount('field', note.data, { parent: desk })), TEXT); return () => {}; },
  'typed-text detached': ({ desk }) => {
    const node = kit.mount('field', note.data, { parent: desk });
    type(control(node), TEXT);
    node.remove();
    return () => desk.append(node);
  },
  'form-change': ({ desk }) => {
    const node = kit.mount('editable-form', { title: 'Note', fields: [note], submit_label: 'Save' }, { parent: desk, action: SAVE });
    type(control(node), TEXT);
    return () => find(node, (each) => each.tag === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  },
  'form-card-change': ({ desk }) => {
    const lines = [fill('form-line', { field: note })];
    const node = kit.mount('form-card', { title: 'Note', sections: [fill('form-section', { title: 'All', lines })], submit_label: 'Save' },
      { parent: desk, action: SAVE });
    click(find(node, (each) => each.tag === 'button' && each.getAttribute('part') !== 'button'));
    type(control(node), TEXT);
    click(find(node, (each) => each.tag === 'button' && each.textContent === 'Save' && each.getAttribute('part') !== 'button'));
    return () => find(node, (each) => each.tag === 'form').dispatchEvent(new Event('submit', { cancelable: true }));
  },
  'cell-draft': ({ desk }) => { const node = grid(desk); key(cell(node), 'Enter'); type(control(node), TEXT); return () => {}; },
  'cell-draft in a region': (at) => { const node = grid(at.region); key(cell(node), 'Enter'); type(control(node), TEXT); return cover(at); },
  // The region resets before the grid, and it removes the open editor.
  'cell-draft in a later grid of a region': ({ desk, region }) => {
    arrange(work(desk), 'Cover');
    const node = grid(region);
    key(cell(node), 'Enter');
    type(control(node), TEXT);
    return () => {};
  },
  'cell-change': ({ desk }) => {
    const node = grid(desk);
    key(cell(node), 'Enter');
    type(control(node), TEXT);
    key(control(node), 'Enter');
    return () => {};
  },
  files: ({ desk }) => {
    const node = kit.mount('upload', { label: 'Files' }, { parent: desk,
      action: { tool: 'file.add', label: 'Files', accept: ['.txt'], max_size: 1000, max_files: 2 } });
    const input = control(node);
    input.files = [{ name: `${TEXT}.txt`, size: 3, type: 'text/plain' }];
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return () => click(part(node, 'send') ?? find(node, (each) => each.tag === 'button'));
  },
  confirm: ({ desk }) => {
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: { ...RENEW, confirm: { message: TEXT, label: 'Yes' } } });
    click(find(node, (each) => each.tag === 'button'));
    return () => {};
  },
  receipt: async ({ desk }) => {
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    node.addEventListener('mu-action', ({ detail }) => node.receipt({ id: detail.id, ok: true, message: TEXT }));
    click(find(node, (each) => each.tag === 'button'));
    return () => {};
  },
  // The service answers after the change. offline-replay is the same receipt through the offline queue.
  'receipt-late': ({ desk }) => {
    const { wait, open } = gate();
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    onAction(desk, async () => { await wait; return { ok: true, message: TEXT }; });
    click(find(node, (each) => each.tag === 'button'));
    return open;
  },
  'offline-replay': async ({ desk }) => {
    const { wait, open } = gate();
    const network = Object.assign(new EventTarget(), { online: false });
    const queue = await openQueue({ store: memoryStore(), principal: 'ana', events: network, online: () => network.online,
      send: async (request) => { await wait; return { id: request.id, key: request.key, ok: true, message: TEXT }; } });
    queueActions(desk, queue);
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    click(find(node, (each) => each.tag === 'button'));
    await settle();
    return async () => { network.online = true; network.dispatchEvent(new Event('online')); open(); await settle(); };
  },
  'follow-up': async ({ desk }) => {
    loans(desk);
    bindFollowUp(desk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
    const node = kit.mount('table', { ...SOURCES.table, follow_up: { followUp: 'ask', label: 'Ask' } }, { parent: desk });
    await settle();
    const buttons = deep(node).filter((each) => each.getAttribute?.('part') === 'follow-up');
    assert.equal(buttons.length, 2);
    return () => { for (const button of buttons) pressFollowUp(button, { isTrusted: true }); };
  },
  // The kit shows the fill of the page again after the change, and its rows stay rows of the old session.
  'follow-up of a fill': ({ desk }) => {
    bindFollowUp(desk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
    const node = kit.mount('data-grid', { label: 'Loans', columns: SOURCES['data-grid'].columns, follow_up: { followUp: 'ask', label: 'Ask' },
      rows: [fill('data-grid-row', { key: 'A-1', label: 'First', cells: [fill('text-cell', { value: 'Plain' })] })] }, { parent: desk });
    desk.addEventListener('mu-follow-up', () => sent.push(TEXT));
    return () => pressFollowUp(part(node, 'follow-up'), { isTrusted: true });
  },
  'frame-push': ({ desk }) => { say(thread(desk)); return () => {}; },
  'frame-read': async ({ desk }) => {
    const { wait, open } = gate();
    thread(desk).read((async function* source() { yield* message(); await wait; })());
    for (let step = 0; step < 30; step += 1) await null;
    return open;
  },
  timer: ({ desk }) => {
    document.visibilityState = 'hidden';
    say(thread(desk));
    document.visibilityState = 'visible';
    return () => new Promise((done) => setTimeout(done, 400));
  },
  'read-end': async ({ desk }) => {
    const { wait, open } = gate();
    thread(desk).read((async function* source() { await wait; yield* message(); })());
    return open;
  },
  'rows-filter': bar((select) => {
    select.value = 'late';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }),
  'rows-sort': async ({ desk }) => {
    loans(desk);
    const source = { ...SOURCES.table.source, view: { sort: { column: 'title', order: 'descending' }, page: { size: 1, index: 0 } } };
    const node = kit.mount('table', { ...SOURCES.table, source }, { parent: desk });
    await settle();
    const sort = node.shadowRoot.querySelector('thead th button');
    return () => click(sort);
  },
  'rows-page': async ({ desk }) => {
    loans(desk);
    const source = { ...SOURCES.table.source, view: { page: { size: 1, index: 0 } } };
    const node = kit.mount('table', { ...SOURCES.table, source }, { parent: desk });
    await settle();
    const next = part(node, 'page-next');
    return () => click(next);
  },
};

// These rows also run when only the shared record of the tabs changes, and when the read of that record fails. A region
// is not here: its items stay until session.change, as each item that is on the page does.
const SHARED = new Set(['frame-push', 'frame-read', 'read-end', 'timer', 'rows-page', 'rows-filter', 'rows-sort', 'receipt-late', 'arrange-late', 'follow-up', 'follow-up of a fill', 'detached-thread',
  'early-thread', 'detached-push', ...Object.keys(SOURCES).flatMap((name) => [`rows-late ${name}`, `detached-source ${name}`])]);
const WAYS = {
  change: ({ session }) => session.change(BEN),
  'sign-out': ({ session }) => session.end(),
  'another tab': ({ record }) => { record.value = BEN; },
  'a failed read': ({ record }) => { record.fails = true; },
};

async function run(start, way) {
  frames = [];
  const desk = new Page('div');
  const region = new Page('section');
  region.dataset.muRegion = 'answer';
  desk.append(region);
  body.append(desk);
  const record = { value: ANA };
  const { session } = bindSession(desk, { value: ANA, read: () => {
    if (record.fails) throw new Error('no record');
    return record.value;
  } });
  const at = { desk, region, record, session };
  const late = await start(at);
  if (way === 'change') record.value = BEN;
  if (way === 'sign-out') record.value = null;
  sent = [];
  WAYS[way]?.(at);
  const first = shown(desk);
  await late();
  await settle();
  // A change of only the shared record leaves the text that already shows until session.change. No new text shows.
  const page = (way === 'another tab' || way === 'a failed read') && first.includes(TEXT) ? '' : `${first} ${shown(desk)}`;
  const result = `${page} ${sent.join(' ')}`;
  // A change also stops the receipt timers of the row.
  session.change('row end');
  desk.remove();
  return result;
}

for (const [name, start] of Object.entries(PLACES)) {
  test(`${name}: with no change, the text shows`, async () => assert.ok((await run(start, 'none')).includes(TEXT)));
  for (const way of Object.keys(WAYS)) {
    if ((way === 'another tab' || way === 'a failed read') && !SHARED.has(name)) continue;
    test(`${name}: after ${way}, no text of the old person shows`, async () => {
      const result = await run(start, way);
      assert.ok(!result.includes(TEXT), result);
    });
  }
}

// Remove the page of a test and stop its receipt timers.
const leave = (top) => { for (const node of deep(top)) if ('patience' in node) node.action = null; top.remove(); };

// Two bound sessions below one root, and a source on that root. No session changes: the page moves or binds only.
const MOVES = {
  thread: (first) => { const node = thread(first); say(node); return node; },
  ...Object.fromEntries(Object.entries(SOURCES).map(([name, data]) => [name, (first) => kit.mount(name, data, { parent: first })])),
  'region': (first) => {
    const region = new Page('section');
    region.dataset.muRegion = 'answer';
    first.append(region);
    assert.deepEqual(arrange(work(first), TEXT), []);
    return region;
  },
  'typed text': (first) => { const node = kit.mount('field', note.data, { parent: first }); control(node).value = TEXT; return node; },
  'typed text in a box': (first) => { const box = new Page('div'); first.append(box); MOVES['typed text'](box); return box; },
  'cell change': (first) => { const node = grid(first); key(cell(node), 'Enter'); type(control(node), TEXT); key(control(node), 'Enter'); return node; },
  files: (first) => {
    const node = kit.mount('upload', { label: 'Files' }, { parent: first,
      action: { tool: 'file.add', label: 'Files', accept: ['.txt'], max_size: 1000, max_files: 2 } });
    control(node).files = [{ name: `${TEXT}.txt`, size: 3, type: 'text/plain' }];
    control(node).dispatchEvent(new Event('change', { bubbles: true }));
    return node;
  },
  receipt: (first) => {
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: first, action: RENEW });
    node.addEventListener('mu-action', ({ detail }) => node.receipt({ id: detail.id, ok: true, message: TEXT }));
    click(find(node, (each) => each.tag === 'button'));
    return node;
  },
};
const HOW = {
  'a move to another session': (node, { second }) => second.append(node),
  'a move out of each session': (node, { top }) => top.append(node),
  'a bind of a nearer session': (node, { near }) => bindSession(near, { value: BEN }),
  'a move in the same session': (node, { first }) => first.append(node),
};
for (const [name, start] of Object.entries(MOVES)) {
  for (const [way, move] of Object.entries(HOW)) {
    const same = way.endsWith('same session');
    test(`moved ${name}: after ${way}, the text of the first session ${same ? 'stays' : 'goes'}`, async () => {
      const [top, first, second, near] = ['div', 'div', 'div', 'div'].map((tag) => new Page(tag));
      top.append(first, second);
      first.append(near);
      body.append(top);
      bindSession(first, { value: ANA });
      bindSession(second, { value: BEN });
      loans(top);
      const node = start(near);
      await settle();
      assert.ok(shown(node).includes(TEXT));
      sent = [];
      move(node, { top, first, second, near });
      assert.equal(shown(node).includes(TEXT), same);
      await settle();
      assert.equal(shown(node).includes(TEXT), same);
      assert.ok(!sent.join(' ').includes(TEXT));
      leave(top);
    });
  }
}

for (const [name, start] of Object.entries(MOVES)) {
  test(`moved ${name}: with no session, the text stays`, async () => {
    const [top, first, second] = ['div', 'div', 'div'].map((tag) => new Page(tag));
    top.append(first, second);
    body.append(top);
    bindSource(top, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
    const node = start(first);
    await settle();
    second.append(node);
    await settle();
    assert.ok(shown(node).includes(TEXT));
    leave(top);
  });
}

// A queue that the page connected above a nearer session has another principal than the person of that session.
async function queueAt(root, principal) {
  const keys = [];
  const store = memoryStore();
  const queue = await openQueue({ store, principal, events: new EventTarget(), online: () => true,
    send: async (request) => { keys.push(request.key); return { id: request.id, key: request.key, ok: true, message: `Sent by ${principal}` }; } });
  queueActions(root, queue);
  return { keys, queue };
}
for (const [name, end, inner] of [['queue-outer', 'change', false], ['queue-outer', 'sign-out', false], ['queue-inner-new', 'change', true],
  ['queue-outer', 'no change', false]]) {
  test(`${name}: after ${end}, the queue above the session ${inner ? 'leaves the action to the new queue' : 'takes no action'}`, async () => {
    const [top, desk] = [new Page('div'), new Page('div')];
    top.append(desk);
    body.append(top);
    const outer = await queueAt(top, 'ana');
    const { session } = bindSession(desk, { value: ANA });
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    if (end === 'change') session.change(BEN);
    if (end === 'sign-out') session.end();
    const own = inner ? await queueAt(desk, 'ben') : null;
    click(find(node, (each) => each.tag === 'button'));
    await settle();
    await settle();
    assert.equal(outer.keys.length, 0);
    assert.deepEqual([...outer.queue.entries], []);
    assert.equal(node.action.state, inner ? 'done' : 'error');
    if (inner) assert.equal(own.keys.length, 1);
    else assert.ok(shown(node).includes('The action was not sent.'), shown(node));
    session.change('row end');
    top.remove();
  });
}

test('queue steps: a queue takes a step only from an element of its own session', async () => {
  const [top, desk] = [new Page('div'), new Page('div')];
  top.append(desk);
  body.append(top);
  const { queue } = await queueAt(top, 'ana');
  const steps = [];
  queue.retry = (value) => steps.push(value);
  bindSession(desk, { value: BEN });
  const step = (node) => node.dispatchEvent(new CustomEvent('mu-queue-step', { bubbles: true, detail: { key: 'k1', step: 'retry' } }));
  step(desk);
  assert.deepEqual(steps, []);
  step(top);
  assert.deepEqual(steps, ['k1']);
  top.remove();
});

test('queue-outer: a page handler above the queue takes the action, and the element shows no error', async () => {
  const [page, top, desk] = ['div', 'div', 'div'].map((tag) => new Page(tag));
  page.append(top);
  top.append(desk);
  body.append(page);
  const { keys } = await queueAt(top, 'ana');
  bindSession(desk, { value: BEN });
  onAction(page, async () => ({ ok: true, message: 'Sent by the page' }));
  const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
  click(find(node, (each) => each.tag === 'button'));
  await settle();
  assert.equal(keys.length, 0);
  assert.equal(node.action.state, 'done');
  page.remove();
});

test('a moved queue root with no kit element takes no step of the other session', async () => {
  const [top, first, second, root] = ['div', 'div', 'div', 'div'].map((tag) => new Page(tag));
  top.append(first, second);
  first.append(root);
  body.append(top);
  bindSession(first, { value: ANA });
  bindSession(second, { value: BEN });
  const { queue } = await queueAt(root, 'ana');
  const steps = [];
  queue.retry = (value) => steps.push(value);
  const step = () => root.dispatchEvent(new CustomEvent('mu-queue-step', { bubbles: true, detail: { key: 'k1', step: 'retry' } }));
  step();
  second.append(root);
  step();
  assert.deepEqual(steps, ['k1']);
  top.remove();
});

test('a queue root that moves to another session takes no action there', async () => {
  const [top, first, second, root] = ['div', 'div', 'div', 'div'].map((tag) => new Page(tag));
  top.append(first, second);
  first.append(root);
  body.append(top);
  bindSession(first, { value: ANA });
  const { session } = bindSession(second, { value: BEN });
  const { keys } = await queueAt(root, 'ana');
  second.append(root);
  const node = kit.mount('action-button', { label: 'Renew' }, { parent: root, action: RENEW });
  click(find(node, (each) => each.tag === 'button'));
  await settle();
  assert.equal(keys.length, 0);
  assert.notEqual(node.action.state, 'done');
  session.change('row end');
  top.remove();
});

const open = (value = ANA) => {
  const desk = new Page('div');
  body.append(desk);
  const record = { value };
  return { desk, record, ...bindSession(desk, { value, read: () => record.value }) };
};
const button = (node) => find(node, (each) => each.tag === 'button');

test('a pending action and an open confirm step return to the start state, and a late wait detail changes nothing', () => {
  const { desk, record, session } = open();
  const sends = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
  const asks = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: { ...RENEW, confirm: { message: 'Renew?', label: 'Yes' } } });
  let request;
  sends.addEventListener('mu-action', ({ detail }) => { request = detail; });
  click(button(sends));
  click(button(asks));
  assert.deepEqual([sends.action.state, asks.dataset.state], ['pending', 'confirm']);
  record.value = BEN;
  session.change(BEN);
  assert.deepEqual([sends.action.state, sends.dataset.state, asks.dataset.state], ['default', 'default', 'default']);
  assert.equal(sends.hold({ id: request.id, key: request.key, reason: 'offline' }), false);
  assert.equal(sends.receipt({ id: request.id, key: request.key, ok: true, message: TEXT }), false);
  click(button(sends));
  assert.equal(sends.action.state, 'pending');
  session.end();
  desk.remove();
});

test('an approval queue keeps no decision of the old person', () => {
  const { desk, record, session } = open();
  const items = [{ id: 'A-1', title: 'First', summary: 'One' }, { id: 'A-2', title: 'Second', summary: 'Two' }];
  const node = kit.mount('approval-queue', { label: 'Loans', items }, { parent: desk });
  const step = (tool) => ({ tool, confirm: { message: 'Sure?', label: 'Yes' } });
  for (const { id } of items) node.bind(id, { approve: step('loan.approve'), reject: step('loan.reject') });
  const requests = [];
  node.addEventListener('mu-action', ({ detail }) => requests.push(detail));
  const rows = () => deep(node).filter((each) => each.getAttribute?.('part') === 'item');
  for (const row of rows()) { click(button(row)); click(part(row, 'accept')); }
  assert.equal(requests.length, 2);
  assert.equal(node.receipt({ id: requests[0].id, key: requests[0].key, ok: true, message: TEXT }), true);
  assert.ok(shown(node).includes(TEXT));
  // The page removes the second item, and its pending decision keeps the row.
  node.fill = { ...node.fill, data: { label: 'Loans', items: items.slice(0, 1) } };
  assert.equal(rows().length, 2);
  record.value = BEN;
  session.change(BEN);
  assert.deepEqual(rows().map((row) => row.dataset.state), ['default']);
  assert.ok(!shown(node).includes(TEXT) && !shown(node).includes('Second'), shown(node));
  assert.equal(part(node, 'announcement').textContent, '');
  desk.remove();
});

test('each part of a thread is empty after a change', () => {
  const { desk, record, session } = open();
  const node = thread(desk);
  say(node);
  node.push({ type: 'RUN_ERROR', message: TEXT }, { session: ANA });
  paint();
  assert.ok(shown(node).includes(TEXT));
  record.value = BEN;
  session.change(BEN);
  paint();
  assert.ok(!shown(node).includes(TEXT));
  assert.equal(deep(node).filter((each) => each.tag === 'li').length, 0);
  desk.remove();
});

test('each owner is clear before the page gets a call or an error, and an owner that fails shows no content', async () => {
  const { desk, record, session } = open();
  const seen = [];
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => { seen.push(shown(desk)); return seen.length === 1 ? ROWS : []; } });
  kit.mount('table', SOURCES.table, { parent: desk });
  const fails = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
  fails.addEventListener('mu-action', ({ detail }) => fails.receipt({ id: detail.id, ok: true, message: TEXT }));
  click(button(fails));
  const fields = [1, 2].map(() => kit.mount('field', note.data, { parent: desk }));
  say(thread(desk));
  await settle();
  for (const field of fields) control(field).value = TEXT;
  assert.ok(shown(fails).includes(TEXT));
  fails[PERSON] = () => { throw new Error('reset failed'); };
  const errors = [];
  const before = globalThis.reportError;
  globalThis.reportError = (error) => { errors.push(error.message); seen.push(shown(desk)); };
  seen.length = 1;
  record.value = BEN;
  try { assert.deepEqual(session.change(BEN), []); } finally { globalThis.reportError = before; }
  await settle();
  assert.deepEqual(errors, ['reset failed']);
  assert.equal(seen.length, 3);
  assert.ok(seen.slice(1).every((words) => !words.includes(TEXT)), seen.join(' | '));
  assert.equal(fails.shadowRoot.childNodes.length, 0);
  assert.ok(control(fields[0]) && control(fields[1]));
  assert.ok(!shown(desk).includes(TEXT));
  desk.remove();
});

test('a source opens again after late rows, after a sign-out and after a first bind', async () => {
  const { desk, record, session } = open();
  const waits = [];
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: () => new Promise((done) => waits.push(done)) });
  const node = kit.mount('table', SOURCES.table, { parent: desk });
  const give = async (title) => { waits.shift()?.([{ ...ROWS[0], title }]); await settle(); };
  record.value = BEN;
  await give(TEXT);
  assert.ok(!shown(node).includes(TEXT));
  session.change(BEN);
  await give('Rows of ben');
  assert.ok(shown(node).includes('Rows of ben'));
  record.value = null;
  session.end();
  await give(TEXT);
  assert.ok(!shown(node).includes(TEXT) && !shown(node).includes('Rows of ben'));
  record.value = ANA;
  session.change(ANA);
  waits.splice(0, waits.length - 1);
  await give('Rows of ana');
  assert.ok(shown(node).includes('Rows of ana'));
  desk.remove();

  const late = new Page('div');
  body.append(late);
  bindSource(late, 'loans', { columns: COLUMNS, key: 'id', fetch: () => new Promise((done) => waits.push(done)) });
  const first = kit.mount('table', SOURCES.table, { parent: late });
  bindSession(late, { value: ANA });
  await give('Rows before the bind');
  await give('Rows of ana');
  assert.ok(shown(first).includes('Rows of ana') && !shown(first).includes('Rows before the bind'), shown(first));
  late.remove();
});

test('a removed owner leaves the registry', async () => {
  setFlagsFromString('--expose-gc');
  const collect = runInNewContext('gc');
  const { desk } = open();
  const left = [];
  const remove = Set.prototype.delete;
  Set.prototype.delete = function count(value) {
    if (value instanceof WeakRef) left.push(value);
    return remove.call(this, value);
  };
  try {
    const refs = (() => [...Array(20)].map(() => {
      const node = kit.mount('field', note.data, { parent: desk });
      node.remove();
      return new WeakRef(node);
    }))();
    for (let step = 0; step < 50 && left.length < 20; step += 1) {
      await new Promise((done) => setTimeout(done, 10));
      collect();
    }
    assert.equal(refs.filter((ref) => ref.deref()).length, 0);
    assert.ok(left.length >= 20, String(left.length));
  } finally {
    Set.prototype.delete = remove;
  }
  desk.remove();
});

test('in a page with no session, a connect reads no node above the element', async () => {
  // A new copy of the module has no bound session.
  const fresh = await import('../src/session.js?no-session');
  let reads = 0;
  let connects = 0;
  const root = {};
  const Part = class {
    isConnected = true;
    get parentNode() { reads += 1; return root; }
    connectedCallback() { connects += 1; }
  };
  fresh.watchConnect(Part);
  const node = new Part();
  fresh.onSessionChange(node, () => null);
  reads = 0;
  node.connectedCallback();
  assert.deepEqual([connects, reads], [1, 0]);
  fresh.bindSession(root, { value: ANA });
  reads = 0;
  node.connectedCallback();
  assert.equal(connects, 2);
  assert.ok(reads > 0);
});

test('a second definition does not wrap a class again', () => {
  const classes = [...new Set(elements.values())].filter((type) => type.prototype instanceof MuElement);
  assert.ok(classes.length > 40);
  const before = classes.map((type) => type.prototype.connectedCallback);
  define({ get: () => undefined, define() {} });
  assert.deepEqual(classes.map((type, index) => type.prototype.connectedCallback === before[index]), classes.map(() => true));
});

const { contract: SHAPE } = JSON.parse(readFileSync(new URL('../conformance/v1/catalog/contracts.json', import.meta.url), 'utf8')).cases[0];
const contractOf = (name) => { const { loan, ...data } = SHAPE.data; return { ...structuredClone(SHAPE), name, data }; };

test('a failed register and a new try wrap a class one time', () => {
  class Tray extends MuElement { static component = 'tray-again'; connectedCallback() {} }
  const tries = { get: () => undefined, define() { throw new Error('no definition'); } };
  assert.throws(() => register(contractOf('tray-again'), Tray, tries), /cannot be defined/);
  const first = Tray.prototype.connectedCallback;
  assert.equal(register(contractOf('tray-again'), Tray), 'mu-app-tray-again');
  assert.equal(Tray.prototype.connectedCallback, first);
});

test('register accepts a class with a prototype that cannot change', () => {
  let connects = 0;
  class Frozen extends MuElement { static component = 'tray-frozen'; connectedCallback() { connects += 1; } }
  Object.freeze(Frozen.prototype);
  assert.equal(register(contractOf('tray-frozen'), Frozen), 'mu-app-tray-frozen');
  class Fixed extends MuElement { static component = 'tray-fixed'; }
  Object.defineProperty(Fixed.prototype, 'connectedCallback', { value() { connects += 1; } });
  assert.equal(register(contractOf('tray-fixed'), Fixed), 'mu-app-tray-fixed');
  for (const tag of ['mu-app-tray-frozen', 'mu-app-tray-fixed']) body.append(document.createElement(tag));
  assert.equal(connects, 2);
});

// The rows below come from a review of the fix. Page code is trusted, but it can change the session in a callback.
const snapshot = (component, data) => ({ type: 'ACTIVITY_SNAPSHOT', activityType: 'mugham.fill', messageId: `m${count += 1}`,
  metadata: { mugham: { actor: AGENT } }, content: { format: 2, fill: kit.outer(component, data) } });
// Two bound sessions below one root.
const pair = () => {
  const [top, first, second] = ['div', 'div', 'div'].map((tag) => new Page(tag));
  top.append(first, second);
  body.append(top);
  return { top, first, second, ana: bindSession(first, { value: ANA }).session, ben: bindSession(second, { value: BEN }).session };
};

test('sign-out: the kit calls no fetch before the next change', async () => {
  const { desk, record, session } = open();
  let opens = 0;
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => { opens += 1; return ROWS; } });
  const nodes = Object.entries(SOURCES).map(([name, data]) => kit.mount(name, data, { parent: desk }));
  await settle();
  assert.equal(opens, 4);
  record.value = null;
  session.end();
  await settle();
  kit.mount('table', SOURCES.table, { parent: desk });
  nodes[0].remove();
  desk.append(nodes[0]);
  await settle();
  assert.equal(opens, 4);
  assert.ok(!shown(desk).includes(TEXT));
  assert.equal(nodes[0].dataset.state, 'loading');
  record.value = BEN;
  session.change(BEN);
  await settle();
  assert.equal(opens, 9);
  assert.ok(nodes.every((node) => shown(node).includes(TEXT)));
  desk.remove();
});

test('a first bind between the rows and the paint opens the source again', async () => {
  // The time of the bind is one step of the promise queue. Each step must give the rows of the session.
  for (let steps = 0; steps < 14; steps += 1) {
    const desk = new Page('div');
    body.append(desk);
    let give;
    let opens = 0;
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: () => {
      opens += 1;
      return opens === 1 ? new Promise((done) => { give = done; }) : Promise.resolve([{ ...ROWS[0], title: 'Rows of ana' }]);
    } });
    const node = kit.mount('table', SOURCES.table, { parent: desk });
    await settle();
    give(ROWS);
    for (let step = 0; step < steps; step += 1) await null;
    const painted = shown(node).includes(TEXT);
    bindSession(desk, { value: ANA });
    await settle();
    assert.equal(shown(node).includes(painted ? TEXT : 'Rows of ana'), true, `${steps}: ${shown(node)}`);
    if (!painted) assert.ok(!shown(node).includes(TEXT), `${steps} steps`);
    desk.remove();
  }
});

test('a read that starts in a detached thread does not go on in another session', async () => {
  const { top, first, second } = pair();
  for (const [place, shows] of [[second, false], [first, true]]) {
    const node = thread(first);
    node.remove();
    const { wait, open: give } = gate();
    const done = node.read((async function* source() { await wait; yield* message(); })());
    place.append(node);
    give();
    await done;
    await settle();
    assert.equal(shown(node).includes(TEXT), shows);
    node.remove();
  }
  top.remove();
});

test('a session change in a paint of a thread leaves no old message', () => {
  const { desk, record, session } = open();
  const node = thread(desk);
  let binds = 0;
  node.bind = () => { binds += 1; record.value = BEN; session.change(BEN); return RENEW; };
  node.push(snapshot('action-button', { label: 'Renew' }), { session: ANA });
  say(node);
  paint();
  assert.equal(binds, 1);
  assert.ok(!shown(node).includes(TEXT), shown(node));
  assert.equal(deep(node).filter((each) => each.tag === 'li').length, 0);
  desk.remove();
});

test('a session change in the paint before a follow-up shows and sends no follow-up', () => {
  const { desk, record, session } = open();
  const node = thread(desk);
  bindFollowUp(node, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  node.bind = () => { record.value = BEN; session.change(BEN); return RENEW; };
  node.push(snapshot('action-button', { label: 'Renew' }), { session: ANA });
  sent = [];
  assert.throws(() => node.followUp({ followUp: 'ask', label: 'Ask', row: { title: TEXT }, ref: { component: 'Loans', row: 'A-2' } }),
    { message: 'followUp: the session is not current' });
  paint();
  assert.ok(!shown(node).includes(TEXT) && !sent.join(' ').includes(TEXT));
  desk.remove();
});

let onRender = () => {};
let onConnect = () => {};
class Tray extends MuElement {
  static component = 'tray-calls';
  render() { onRender(); return [document.createTextNode(TEXT)]; }
  connectedCallback() { onConnect(); }
}
register(contractOf('tray-calls'), Tray);

for (const when of ['render', 'connect']) {
  test(`a session change in the ${when} of an arrange item leaves the default content`, () => {
    const { desk, record, session } = open();
    const region = new Page('section');
    region.dataset.muRegion = 'answer';
    region.append('Default');
    desk.append(region);
    const on = surface(desk, { regions: [{ name: 'answer', allow: ['tray-calls'], max: 1 }], actor: AGENT });
    const change = () => { onRender = onConnect = () => {}; record.value = BEN; session.change(BEN); };
    if (when === 'render') onRender = change;
    else onConnect = change;
    const errors = on.arrange({ arrange: 'answer', items: [fill('tray-calls', { label: 'Tray B2', seedlings: 18 })] }, { session: ANA });
    assert.deepEqual(errors, ['(arrange): the fill does not belong to the current session']);
    assert.equal(shown(region).trim(), 'Default');
    desk.remove();
  });
}

test('an element that moves in the dispatch of its action keeps the session of the start', async () => {
  const { top, first, second } = pair();
  first.append(second);
  const { keys, queue } = await queueAt(first, 'ana');
  const node = kit.mount('action-button', { label: 'Renew' }, { parent: second, action: RENEW });
  const move = () => first.append(node);
  second.addEventListener('mu-action', move);
  click(find(node, (each) => each.tag === 'button'));
  await settle();
  assert.equal(keys.length, 0);
  const steps = [];
  queue.retry = (value) => steps.push(value);
  second.append(node);
  second.addEventListener('mu-queue-step', move);
  node.dispatchEvent(new CustomEvent('mu-queue-step', { bubbles: true, detail: { key: 'k1', step: 'retry' } }));
  assert.deepEqual(steps, []);
  leave(top);
});

test('a connect callback that throws does not stop the compare, and its error goes out', () => {
  class Fails extends elements.get('mu-field') {
    static component = 'tray-fails';
    connectedCallback() { if (this.fails) throw new Error('connect failed'); }
  }
  const tag = register({ ...structuredClone(CATALOG.field), name: 'tray-fails' }, Fails);
  const { top, first, second } = pair();
  const node = document.createElement(tag);
  first.append(node);
  node.actor = AGENT;
  node.fill = fill('tray-fails', note.data);
  control(node).value = TEXT;
  node.fails = true;
  assert.throws(() => second.append(node), { message: 'connect failed' });
  assert.ok(!shown(node).includes(TEXT));
  top.remove();
});

test('an owner that fails stays blank until its reset is complete', () => {
  const { desk, record, session } = open();
  const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
  node.addEventListener('mu-action', ({ detail }) => node.receipt({ id: detail.id, ok: true, message: TEXT }));
  click(button(node));
  assert.ok(shown(node).includes(TEXT));
  node[PERSON] = () => { throw new Error('reset failed'); };
  record.value = BEN;
  session.change(BEN);
  assert.throws(() => { node.actor = { type: 'agent', id: 'other' }; }, { message: 'reset failed' });
  assert.throws(() => { node.fill = fill('action-button', { label: 'Renew' }); }, { message: 'reset failed' });
  assert.equal(node.shadowRoot.childNodes.length, 0);
  delete node[PERSON];
  node.fill = kit.outer('action-button', { label: 'Renew' });
  assert.ok(button(node) && !shown(node).includes(TEXT));
  desk.remove();
});

test('page callbacks of a nested change run after the outer clear, and a write in a clear is refused', async () => {
  const { desk, record, session } = open();
  const inner = new Page('div');
  desk.append(inner);
  const { session: nested } = bindSession(inner, { value: 'inner#1' });
  const seen = [];
  const source = (root, name, onAbort) => bindSource(root, name, { columns: COLUMNS, key: 'id', fetch: ({ signal } = {}) => {
    seen.push(shown(desk));
    signal?.addEventListener('abort', onAbort, { once: true });
    return new Promise(() => {});
  } });
  const node = thread(desk);
  const writes = [];
  source(inner, 'inner_loans', () => {});
  source(desk, 'loans', () => {
    if (record.value !== BEN) return;
    nested.change('inner#2');
    node.push([...message('Text of ben')][0], { session: BEN });
    writes.push(arrangeOn.arrange({ arrange: 'answer', items: [fill('card', { title: 'Card of ben' })] }, { session: BEN }));
  });
  const region = new Page('section');
  region.dataset.muRegion = 'answer';
  desk.append(region);
  const arrangeOn = work(desk);
  kit.mount('table', SOURCES.table, { parent: desk });
  kit.mount('table', { ...SOURCES.table, source: { source: 'inner_loans', columns: ['title'] } }, { parent: inner });
  control(kit.mount('field', note.data, { parent: desk })).value = TEXT;
  await settle();
  seen.length = 0;
  sent = [];
  record.value = BEN;
  session.change(BEN);
  await settle();
  assert.equal(seen.length, 2);
  assert.ok(seen.every((words) => !words.includes(TEXT)), seen.join(' | '));
  assert.deepEqual(writes, [['(arrange): the fill does not belong to the current session']]);
  assert.equal(sent.filter((event) => event.startsWith('mu-session-discard')).length, 2);
  desk.remove();
});

test('fixed rows do not move with their container to another session', async () => {
  const { top, first, second } = pair();
  const box = new Page('div');
  first.append(box);
  bindSource(box, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
  const node = kit.mount('table', SOURCES.table, { parent: box });
  await settle();
  assert.ok(shown(node).includes(TEXT));
  second.append(box);
  await settle();
  assert.ok(!shown(node).includes(TEXT));
  bindSource(box, 'loans', { columns: COLUMNS, key: 'id', rows: [{ ...ROWS[0], title: 'Rows of ben' }] });
  node.fill = kit.outer('table', SOURCES.table);
  await settle();
  assert.ok(shown(node).includes('Rows of ben'));
  top.remove();
});

test('a queue root that moves with no kit element sends no kept action', async () => {
  for (const moves of [true, false]) {
    const { top, first, second } = pair();
    const root = new Page('div');
    first.append(root);
    const network = Object.assign(new EventTarget(), { online: false });
    const keys = [];
    const queue = await openQueue({ store: memoryStore(), principal: 'ana', events: network, online: () => network.online,
      send: async (request) => { keys.push(request.key); return { id: request.id, key: request.key, ok: true }; } });
    queueActions(root, queue);
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: root, action: RENEW });
    click(find(node, (each) => each.tag === 'button'));
    await settle();
    node.remove();
    if (moves) second.append(root);
    network.online = true;
    network.dispatchEvent(new Event('online'));
    await settle();
    await settle();
    assert.equal(keys.length, moves ? 0 : 1);
    node.action = null;
    top.remove();
  }
});

// Content that came on the page outside each session is not content of the person of another session. An owner off the
// page with no known session can have content of any session, so a change clears it.
const FREE = {
  thread: (free) => { const node = thread(free); say(node); paint(); return node; },
  'typed text': (free) => { const node = kit.mount('field', note.data, { parent: free }); type(control(node), TEXT); return node; },
  region: (free) => {
    const box = new Page('div');
    const region = new Page('section');
    region.dataset.muRegion = 'answer';
    region.append('Default');
    box.append(region);
    free.append(box);
    assert.deepEqual(arrange(work(box), TEXT), []);
    return box;
  },
  'source rows': async (free) => { const node = kit.mount('table', SOURCES.table, { parent: free }); await settle(); return node; },
};
for (const [name, make] of Object.entries(FREE)) {
  for (const on of [true, false]) {
    test(`content of no session: ${name} ${on ? 'on the page stays' : 'off the page goes'} after a change of another session`, async () => {
      const top = new Page('div');
      const free = new Page('div');
      top.append(free);
      body.append(top);
      let opens = 0;
      bindSource(top, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => { opens += 1; return opens === 1 ? ROWS : []; } });
      const { desk, record, session } = open();
      top.append(desk);
      const node = await make(free);
      assert.ok(shown(node).includes(TEXT));
      if (!on) node.remove();
      record.value = BEN;
      session.change(BEN);
      desk.append(node);
      assert.equal(shown(node).includes(TEXT), on);
      await settle();
      paint();
      assert.equal(shown(node).includes(TEXT), on);
      top.remove();
    });
  }
}

test('an event that comes while a thread is off the page shows when the thread comes back to its session', async () => {
  const { desk } = open();
  const node = thread(desk);
  const { wait, open: give } = gate();
  const done = node.read((async function* source() { await wait; yield* message(); })());
  node.remove();
  give();
  await done;
  desk.append(node);
  await settle();
  paint();
  assert.ok(shown(node).includes(TEXT));
  desk.remove();
});

test('a fill that an element off the page got for its last session sends no follow-up in another session', () => {
  const { top, first, second } = pair();
  for (const root of [first, second]) bindFollowUp(root, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  const data = { label: 'Loans', columns: SOURCES['data-grid'].columns, follow_up: { followUp: 'ask', label: 'Ask' },
    rows: [fill('data-grid-row', { key: 'A-1', label: 'First', cells: [fill('text-cell', { value: 'Plain' })] })] };
  let asks = 0;
  top.addEventListener('mu-follow-up', () => { asks += 1; });
  for (const [place, expected] of [[first, 1], [second, 0]]) {
    const node = kit.mount('data-grid', data, { parent: first });
    node.remove();
    node.fill = kit.outer('data-grid', data);
    place.append(node);
    asks = 0;
    pressFollowUp(part(node, 'follow-up'), { isTrusted: true });
    assert.equal(asks, expected);
    node.remove();
  }
  top.remove();
});

// The rows below come from the second review of the fix.
const regionIn = (parent, words = 'Default') => {
  const box = new Page('div');
  const region = new Page('section');
  region.dataset.muRegion = 'answer';
  region.append(words);
  box.append(region);
  parent.append(box);
  return { box, region };
};

test('a switch in the dispatch of an action gives the action to no queue, handler or thread of the new session', async () => {
  for (const change of [true, false]) {
    const { desk, record, session } = open();
    const { queue, keys } = await queueAt(new Page('div'), 'ben');
    const taken = [];
    let stop = () => {};
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    desk.addEventListener('mu-action', () => {
      if (change) { record.value = BEN; session.change(BEN); }
      stop = queueActions(desk, queue);
    }, true);
    click(button(node));
    await settle();
    assert.equal(keys.length, change ? 0 : 1);
    stop();
    leave(desk);

    const next = open();
    onAction(next.desk, (tool) => { taken.push(tool); return { ok: true }; });
    next.desk.addEventListener('mu-action', () => { if (change) { next.record.value = BEN; next.session.change(BEN); } }, true);
    click(button(kit.mount('action-button', { label: 'Renew' }, { parent: next.desk, action: RENEW })));
    const talk = thread(next.desk);
    if (change) { next.record.value = ANA; next.session.change(ANA); }
    talk.bind = () => RENEW;
    talk.perform = (request) => { taken.push(request.tool); return { ok: true }; };
    talk.push(snapshot('action-button', { label: 'Renew' }), { session: ANA });
    paint();
    click(button(talk));
    await settle();
    assert.equal(taken.length, change ? 0 : 2);
    leave(next.desk);
  }
});

test('a queue root that moves out of each session sends no kept action', async () => {
  for (const place of ['no session', 'off the page']) {
    const { top, first } = pair();
    const root = new Page('div');
    first.append(root);
    const network = Object.assign(new EventTarget(), { online: false });
    const keys = [];
    const queue = await openQueue({ store: memoryStore(), principal: 'ana', events: network, online: () => network.online,
      send: async (request) => { keys.push(request.key); return { id: request.id, key: request.key, ok: true }; } });
    queueActions(root, queue);
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: root, action: RENEW });
    click(button(node));
    await settle();
    node.remove();
    if (place === 'no session') top.append(root);
    else root.remove();
    network.online = true;
    network.dispatchEvent(new Event('online'));
    await settle();
    await settle();
    assert.equal(keys.length, place === 'no session' ? 0 : 1);
    node.action = null;
    top.remove();
  }
});

test('a check below a root off the page does not give the earlier content to the new session', () => {
  const { top, first, second } = pair();
  const node = thread(first);
  say(node);
  paint();
  const { box, region } = regionIn(first);
  const on = work(box);
  assert.deepEqual(arrange(on, TEXT), []);
  second.remove();
  second.append(node, box);
  for (const event of message('Text of ben')) node.push(event, { session: BEN });
  paint();
  assert.ok(shown(node).includes('Text of ben') && !shown(node).includes(TEXT));
  assert.equal(arrange(on, 'Again').length, 1);
  top.append(second);
  paint();
  assert.ok(!shown(top).includes(TEXT));
  assert.equal(shown(region).trim(), 'Default');
  top.remove();
});

test('a refused result off the page changes nothing, and the content is there again in its session', () => {
  const { top, first, second } = pair();
  const node = thread(first);
  say(node);
  paint();
  const { box } = regionIn(first);
  const on = work(box);
  assert.deepEqual(arrange(on, TEXT), []);
  second.remove();
  second.append(node, box);
  for (const event of message('Late')) node.push(event, { session: ANA });
  assert.equal(arrange(on, 'Late').length, 1);
  first.append(node, box);
  paint();
  assert.ok(shown(node).includes(TEXT) && shown(box).includes(TEXT) && !shown(top).includes('Late'));
  top.remove();
});

test('a plain region or queue root that moved takes the content of its new session', async () => {
  const { top, first, second } = pair();
  const { box, region } = regionIn(first);
  const on = work(box);
  second.append(box);
  assert.deepEqual(on.arrange({ arrange: 'answer', items: [fill('card', { title: 'Card of ben' })] }, { session: BEN }), []);
  assert.ok(shown(region).includes('Card of ben'));
  const root = new Page('div');
  first.append(root);
  const old = await queueAt(root, 'ana');
  second.append(root);
  const { keys } = await queueAt(root, 'ben');
  click(button(kit.mount('action-button', { label: 'Renew' }, { parent: root, action: RENEW })));
  await settle();
  assert.deepEqual([old.keys.length, keys.length], [0, 1]);
  leave(top);
});

test('a nearer session does not show the fixed rows of an outer session that ended', async () => {
  for (const ended of [true, false]) {
    const { desk, record, session } = open();
    const inner = new Page('div');
    desk.append(inner);
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
    bindSession(inner, { value: BEN });
    if (ended) { record.value = null; session.end(); }
    const node = kit.mount('table', SOURCES.table, { parent: inner });
    await settle();
    assert.equal(shown(node).includes(TEXT), !ended);
    desk.remove();
  }
});

test('a change of the shared record in a paint leaves no content of the old session', () => {
  const { desk, record } = open();
  const node = thread(desk);
  node.bind = () => { record.value = BEN; return RENEW; };
  node.push(snapshot('action-button', { label: 'Renew' }), { session: ANA });
  say(node);
  paint();
  assert.equal(record.value, BEN);
  assert.ok(!shown(node).includes(TEXT));
  record.value = ANA;
  const { box, region } = regionIn(desk);
  const on = surface(box, { regions: [{ name: 'answer', allow: ['tray-calls'], max: 1 }], actor: AGENT });
  onConnect = () => { onConnect = () => {}; record.value = BEN; };
  assert.equal(on.arrange({ arrange: 'answer', items: [fill('tray-calls', { label: 'Tray B2', seedlings: 18 })] }, { session: ANA }).length, 1);
  assert.equal(shown(region).trim(), 'Default');
  desk.remove();
});

test('a second surface keeps the default content that the page gave last', () => {
  const { desk, record, session } = open();
  const { box, region } = regionIn(desk, 'First default');
  assert.deepEqual(arrange(work(box), 'Cover'), []);
  work(box);
  record.value = BEN;
  session.change(BEN);
  assert.equal(shown(region).trim(), 'First default');
  region.replaceChildren('Second default');
  const on = work(box);
  assert.deepEqual(on.arrange({ arrange: 'answer', items: [fill('card', { title: TEXT })] }, { session: BEN }), []);
  record.value = ANA;
  session.change(ANA);
  assert.equal(shown(region).trim(), 'Second default');
  desk.remove();
});

test('a session change between two inserts of arrange gives the session error', () => {
  const { desk, record, session } = open();
  const { box, region } = regionIn(desk);
  const on = surface(box, { regions: [{ name: 'answer', allow: ['tray-calls', 'card'], max: 3 }], actor: AGENT });
  const card = fill('card', { title: TEXT });
  const tray = (label) => fill('tray-calls', { label, seedlings: 18 });
  assert.deepEqual(on.arrange({ arrange: 'answer', items: [card] }, { session: ANA }), []);
  onConnect = () => { onConnect = () => {}; record.value = BEN; session.change(BEN); };
  assert.deepEqual(on.arrange({ arrange: 'answer', items: [tray('One'), tray('Two'), card] }, { session: ANA }),
    ['(arrange): the fill does not belong to the current session']);
  assert.equal(shown(region).trim(), 'Default');
  desk.remove();
});

// The contract says that the clear after a paint also stops a read that the page started in the callback of that paint.
test('the end of an old read does not set the state after a session change in its last paint', async () => {
  const { desk, record, session } = open();
  const node = thread(desk);
  let next;
  node.bind = () => {
    record.value = BEN;
    session.change(BEN);
    next = node.read(message('Text of ben'));
    return RENEW;
  };
  await node.read((async function* source() { yield snapshot('action-button', { label: 'Renew' }); })());
  assert.equal(node.state, 'idle');
  await next;
  assert.equal(node.state, 'idle');
  await node.read(message('Text of ben'));
  assert.equal(node.state, 'ended');
  assert.ok(shown(node).includes('Text of ben'));
  desk.remove();
});

test('a refused push or arrange off the page sends its discard event to the root of the last session', () => {
  const { desk, record, session } = open();
  const node = thread(desk);
  say(node);
  const { box } = regionIn(desk);
  const on = work(box);
  node.remove();
  box.remove();
  record.value = BEN;
  session.change(BEN);
  const kinds = [];
  desk.addEventListener('mu-session-discard', ({ detail }) => kinds.push(detail.kind));
  node.push([...message()][0], { session: ANA });
  assert.equal(arrange(on, TEXT).length, 1);
  assert.deepEqual(kinds, ['stream', 'arrange']);
  desk.remove();
});

// Fixed rows of the outer session ana, open below the nearer session ben.
const outer = async (names) => {
  const at = open();
  const inner = new Page('div');
  at.desk.append(inner);
  bindSource(at.desk, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
  const { session: near } = bindSession(inner, { value: BEN });
  bindSource(inner, 'own', { columns: COLUMNS, key: 'id', rows: [{ ...ROWS[0], title: 'Row of ben' }] });
  const nodes = names.map((name) => kit.mount(name, SOURCES[name], { parent: inner }));
  await settle();
  return { ...at, inner, near, nodes };
};
for (const name of ['table', 'data-grid', 'chart', 'card-grid']) {
  for (const end of ['change', 'sign-out']) {
    test(`an open ${name} below a nearer session loses the fixed rows of the outer session after its ${end}`, async () => {
      const { desk, record, session, inner, nodes: [node] } = await outer([name]);
      assert.ok(shown(node).includes(TEXT));
      const text = kit.mount('field', note.data, { parent: inner });
      type(control(text), 'Text of ben');
      const own = kit.mount(name, { ...SOURCES[name], source: { ...SOURCES[name].source, source: 'own' } }, { parent: inner });
      await settle();
      assert.ok(shown(own).includes('Row of ben'));
      record.value = end === 'change' ? 'cem@west#1' : null;
      if (end === 'change') session.change(record.value);
      else session.end();
      assert.ok(!shown(node).includes(TEXT));
      assert.ok(shown(own).includes('Row of ben') && shown(text).includes('Text of ben'));
      await settle();
      assert.ok(!shown(node).includes(TEXT));
      assert.equal(node.dataset.state, 'refused');
      desk.remove();
    });
  }
  test(`a ${name} that opened another source or closed keeps no record of the outer session`, async () => {
    const { desk, record, session, nodes: [node, closed] } = await outer([name, 'data-grid']);
    node.fill = kit.outer(name, { ...SOURCES[name], source: { ...SOURCES[name].source, source: 'own' } });
    closed.fill = kit.outer('data-grid', { label: 'Notes', columns: SOURCES['data-grid'].columns,
      rows: [fill('data-grid-row', { key: 'A-1', label: 'First', cells: [fill('text-cell', { value: 'Plain' })] })] });
    closed.action = { tool: 'note.set', title: 'Notes', rows: { 'A-1': 'First' }, columns: { title: { label: 'Title', type: 'text' } } };
    await settle();
    key(cell(closed), 'Enter');
    type(control(closed), 'Text of ben');
    record.value = null;
    session.end();
    assert.ok(shown(node).includes('Row of ben') && shown(closed).includes('Text of ben'));
    await settle();
    assert.ok(shown(node).includes('Row of ben') && shown(closed).includes('Text of ben'));
    desk.remove();
  });
}

test('an open of fixed rows with no host element gives the rows', async () => {
  const { resolveSource } = await import('../src/render/source.js');
  const { desk } = open();
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
  for (const options of [undefined, { host: undefined }, { host: null }]) assert.equal((await resolveSource(desk, 'loans', options)).length, 2);
  desk.remove();
});

// A surface keeps a frozen copy of the values that the page bound. They belong to the session of the region at the
// surface call, so the page makes a new surface for a new person.
const OLD_VALUES = ['(arrange): the values of this surface belong to an earlier session, so call surface again'];
const due = (value, subject) => ({ amount_due: { value, label: 'Amount due', unit: 'EUR', subject, meaning: 'amount-due',
  citation: { source: 'Fee schedule', locator: 'https://example.org/fees#late' } } });
const valueSurface = (box, values) => surface(box, { regions: [{ name: 'answer', allow: ['card'], max: 1,
  ...(values ? { bound: { 'fact.value': ['amount-due'] } } : {}) }], actor: AGENT, ...(values ? { values } : {}) });
const DUE_ITEM = { arrange: 'answer', items: [fill('card', { title: 'Loan', facts: [fill('fact', { value: { bind: 'amount_due' } })] })] };
for (const end of ['change', 'sign-out']) {
  test(`a bound value of the old person goes after a ${end}, and a new surface shows the value of the new person`, () => {
    const { desk, record, session } = open();
    const { box, region } = regionIn(desk);
    const make = (values) => valueSurface(box, values);
    const item = DUE_ITEM;
    const parts = () => [shown(region), ...deep(region).flatMap((node) => [node.href, ...(node.attributes?.values() ?? [])])].join(' ');
    const old = make(due('80.00', 'loan L-1'));
    assert.deepEqual(old.arrange(item, { session: ANA }), []);
    const words = ['80.00', 'Amount due', 'EUR', 'loan L-1', 'Fee schedule', 'example.org/fees'];
    for (const word of words) assert.ok(parts().includes(word), word);
    record.value = end === 'change' ? BEN : null;
    if (end === 'change') session.change(BEN);
    else session.end();
    paint();
    for (const word of words) assert.ok(!parts().includes(word), word);
    assert.equal(shown(region).trim(), 'Default');
    assert.equal(old.arrange(item, { session: ANA }).length, 1);
    if (end === 'sign-out') { record.value = BEN; session.change(BEN); }
    assert.equal(shown(region).trim(), 'Default');
    // A call of the page on the old surface with the new session value.
    assert.deepEqual(old.arrange(item, { session: BEN }), OLD_VALUES);
    assert.equal(shown(region).trim(), 'Default');
    const on = make(due('15.00', 'loan L-2'));
    assert.equal(old.arrange(item, { session: BEN }).length, 1);
    assert.deepEqual(on.arrange(item, { session: BEN }), []);
    assert.ok(parts().includes('15.00') && !parts().includes('80.00') && !parts().includes('loan L-1'));
    desk.remove();
  });
}

test('a region that moves to another session refuses the bound values of its surface', () => {
  const a = open();
  const b = open(BEN);
  const { box, region } = regionIn(a.desk);
  const old = valueSurface(box, due('80.00', 'loan L-1'));
  // Control: a move in the same session keeps the values.
  const inner = new Page('div');
  a.desk.append(inner);
  inner.append(box);
  assert.deepEqual(old.arrange(DUE_ITEM, { session: ANA }), []);
  assert.ok(shown(region).includes('80.00'));
  b.desk.append(box);
  assert.equal(shown(region).trim(), 'Default');
  assert.deepEqual(old.arrange(DUE_ITEM, { session: BEN }), OLD_VALUES);
  assert.equal(shown(region).trim(), 'Default');
  assert.deepEqual(valueSurface(box, due('15.00', 'loan L-2')).arrange(DUE_ITEM, { session: BEN }), []);
  assert.ok(shown(region).includes('15.00'));
  a.desk.remove();
  b.desk.remove();
});

test('bound values and fixed rows stay refused after a move to another session and back', async () => {
  for (const away of [true, false]) {
    const a = open();
    const b = open(BEN);
    const { box, region } = regionIn(a.desk);
    const on = valueSurface(box, due('80.00', 'loan L-1'));
    bindSource(box, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
    const table = kit.mount('table', SOURCES.table, { parent: box });
    await settle();
    // With an item in the region, the kit compares the session at each connect.
    assert.deepEqual(on.arrange(DUE_ITEM, { session: ANA }), []);
    if (away) b.desk.append(box);
    a.desk.append(box);
    await settle();
    assert.deepEqual(on.arrange(DUE_ITEM, { session: ANA }), away ? OLD_VALUES : []);
    assert.equal(shown(region).includes('80.00'), !away);
    assert.equal(shown(table).includes(TEXT), !away);
    a.desk.remove();
    b.desk.remove();
  }
});

test('an empty region that left its session shows the next fill with the last value at a place with no session', () => {
  const { desk } = open();
  const { box, region } = regionIn(desk);
  const on = work(box);
  assert.deepEqual(arrange(on, 'First'), []);
  region.replaceChildren();
  body.append(box);
  assert.deepEqual(arrange(on, 'Second'), []);
  assert.ok(shown(region).includes('Second') && !shown(region).includes('First'));
  box.remove();
  desk.remove();
});

test('the first bind after the surface call keeps its bound values, and the next change ends them', () => {
  const desk = new Page('div');
  body.append(desk);
  const { box, region } = regionIn(desk);
  const on = valueSurface(box, due('80.00', 'loan L-1'));
  const { session } = bindSession(desk, { value: ANA });
  assert.deepEqual(on.arrange(DUE_ITEM, { session: ANA }), []);
  assert.ok(shown(region).includes('80.00'));
  session.change(BEN);
  assert.deepEqual(on.arrange(DUE_ITEM, { session: BEN }), OLD_VALUES);
  assert.equal(shown(region).trim(), 'Default');
  desk.remove();
});

test('a surface with no bound values arranges its region after a change', () => {
  const { desk, record, session } = open();
  const { box, region } = regionIn(desk);
  const on = valueSurface(box);
  record.value = BEN;
  session.change(BEN);
  assert.deepEqual(on.arrange({ arrange: 'answer', items: [fill('card', { title: 'Loan of Ben' })] }, { session: BEN }), []);
  assert.ok(shown(region).includes('Loan of Ben'));
  desk.remove();
});

// What the page gave before the first bind belongs to the first session that governs it.
const ticks = async () => { for (let turn = 0; turn < 4; turn += 1) { await new Promise((done) => setImmediate(done)); paint(); } };
const plain = () => { const desk = new Page('div'); body.append(desk); return desk; };
for (const used of [true, false]) {
  test(`values from before the first bind do not move to another session, ${used ? 'with' : 'without'} an earlier fill`, () => {
    const a = plain();
    const b = open(BEN);
    const { box, region } = regionIn(a);
    const on = valueSurface(box, due('80.00', 'loan L-1'));
    bindSession(a, { value: ANA });
    if (used) assert.deepEqual(on.arrange(DUE_ITEM, { session: ANA }), []);
    b.desk.append(box);
    assert.equal(shown(region).trim(), 'Default');
    assert.deepEqual(on.arrange(DUE_ITEM, { session: BEN }), OLD_VALUES);
    assert.equal(shown(region).trim(), 'Default');
    assert.deepEqual(valueSurface(box, due('15.00', 'loan L-2')).arrange(DUE_ITEM, { session: BEN }), []);
    assert.ok(shown(region).includes('15.00'));
    a.remove();
    b.desk.remove();
  });
}

const FIXED_TABLE = { ...SOURCES.table, source: { source: 'fixed', columns: ['title'] } };
const rowsOn = (root, title = 'Loan of Ana') => bindSource(root, 'fixed', { columns: COLUMNS, key: 'id', rows: [{ ...ROWS[0], title }] }).errors;
test('rows from before the first bind do not move with their root to another session', async () => {
  const a = plain();
  const b = open(BEN);
  const box = new Page('div');
  a.append(box);
  assert.deepEqual(rowsOn(box), []);
  bindSession(a, { value: ANA });
  const table = kit.mount('table', FIXED_TABLE, { parent: box });
  await ticks();
  assert.ok(shown(table).includes('Loan of Ana'));
  b.desk.append(box);
  await ticks();
  assert.ok(!shown(table).includes('Loan of Ana'));
  // The page binds the rows of the new person on the same root.
  assert.deepEqual(rowsOn(box, 'Loan of Ben'), []);
  table.fill = kit.outer('table', FIXED_TABLE);
  await ticks();
  assert.ok(shown(table).includes('Loan of Ben'));
  a.remove();
  b.desk.remove();
});

for (const order of ['outer session first', 'nearer session first', 'nearer session first, open table']) {
  for (const how of ['end', 'change', 'move']) {
    test(`rows from before the bind of the outer session go at its ${how}: ${order}`, async () => {
      const a = plain();
      const b = open(BEN);
      const shelf = new Page('div');
      const inner = new Page('div');
      shelf.append(inner);
      a.append(shelf);
      assert.deepEqual(rowsOn(shelf), []);
      let session;
      let table;
      const steps = [() => { ({ session } = bindSession(a, { value: ANA })); }, () => bindSession(inner, { value: 'cem@west#1' })];
      if (order !== 'outer session first') steps.reverse();
      steps[0]();
      if (order.endsWith('open table')) { table = kit.mount('table', FIXED_TABLE, { parent: inner }); await ticks(); }
      steps[1]();
      table ??= kit.mount('table', FIXED_TABLE, { parent: inner });
      await ticks();
      assert.ok(shown(table).includes('Loan of Ana'));
      if (how === 'end') session.end();
      else if (how === 'change') session.change('dia#1');
      else b.desk.append(shelf);
      assert.ok(!shown(table).includes('Loan of Ana'));
      await ticks();
      assert.ok(!shown(table).includes('Loan of Ana'));
      a.remove();
      b.desk.remove();
    });
  }
}

test('rows on a root above both sessions show after a move of the table', async () => {
  const top = plain();
  const [x, y] = [new Page('div'), new Page('div')];
  top.append(x, y);
  assert.deepEqual(rowsOn(top), []);
  bindSession(x, { value: ANA });
  bindSession(y, { value: BEN });
  const table = kit.mount('table', FIXED_TABLE, { parent: x });
  await ticks();
  y.append(table);
  await ticks();
  assert.ok(shown(table).includes('Loan of Ana'));
  top.remove();
});

const offline = async (root, answers = () => true) => {
  const network = Object.assign(new EventTarget(), { online: false });
  const sends = [];
  const store = memoryStore();
  const queue = await openQueue({ store, principal: 'ana', events: network, online: () => network.online,
    send: async (request) => { sends.push(request.key); return answers() ? { id: request.id, key: request.key, ok: true, message: 'Done' } : null; } });
  queueActions(root, queue);
  const go = async (on) => { network.online = on; network.dispatchEvent(new Event(on ? 'online' : 'offline')); await ticks(); };
  return { go, queue, sends, store };
};
for (const place of ['the same session', 'another session', 'no session']) {
  test(`an empty queue root from before the first bind sends its kept action after a move to ${place} only in its session`, async () => {
    const a = plain();
    const b = open(BEN);
    const root = new Page('div');
    a.append(root);
    const { go, sends } = await offline(root);
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: root, action: RENEW });
    click(button(node));
    await ticks();
    node.action = null;
    node.remove();
    bindSession(a, { value: ANA });
    if (place === 'another session') b.desk.append(root);
    if (place === 'no session') body.append(root);
    await go(true);
    assert.equal(sends.length, place === 'the same session' ? 1 : 0);
    for (const each of [a, b.desk, root]) each.remove();
  });
}

test('a queue that the page connects after a sign-out keeps its action and sends nothing, and the next change closes it', async () => {
  const { desk, record, session } = open();
  record.value = null;
  session.end();
  const { go, sends, store } = await offline(desk);
  await go(true);
  const press = async () => {
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    click(button(node));
    await ticks();
    return shown(node);
  };
  assert.ok((await press()).includes('Waiting for a connection.'));
  const kept = await store.all();
  assert.equal(kept.length, 1);
  record.value = BEN;
  session.change(BEN);
  await press();
  await go(true);
  assert.deepEqual([sends, await store.all()], [[], kept]);
  leave(desk);
});

test('a change ends the fixed rows of a root that is off the page with no known session', async () => {
  for (const change of [true, false]) {
    const { desk, record, session } = open();
    const root = new Page('div');
    assert.deepEqual(rowsOn(root), []);
    if (change) { record.value = BEN; session.change(BEN); }
    body.append(root);
    const table = kit.mount('table', FIXED_TABLE, { parent: root });
    await ticks();
    assert.equal(shown(table).includes('Loan of Ana'), !change);
    root.remove();
    desk.remove();
  }
});

test('fixed rows of a root above the session do not show in a session that changed after the bind', async () => {
  for (const change of [true, false]) {
    const top = plain();
    const below = new Page('div');
    top.append(below);
    const { session } = bindSession(below, { value: ANA });
    assert.deepEqual(rowsOn(top), []);
    if (change) session.change(BEN);
    const table = kit.mount('table', FIXED_TABLE, { parent: below });
    await ticks();
    assert.equal(shown(table).includes('Loan of Ana'), !change);
    top.remove();
  }
});

test('values from a place with no session do not show in a session that changed after the surface call', () => {
  for (const change of [true, false]) {
    const { desk, record, session } = open();
    const { box, region } = regionIn(body);
    const on = valueSurface(box, due('80.00', 'loan L-1'));
    if (change) { record.value = BEN; session.change(BEN); }
    desk.append(box);
    assert.deepEqual(on.arrange(DUE_ITEM, { session: record.value }), change ? OLD_VALUES : []);
    assert.equal(shown(region).includes('80.00'), !change);
    desk.remove();
  }
});

test('a queue on an empty root that left its session takes and sends the actions of its new place', async () => {
  const { desk } = open();
  const root = new Page('div');
  desk.append(root);
  const old = await offline(root);
  body.append(root);
  const on = await offline(root);
  const node = kit.mount('action-button', { label: 'Renew' }, { parent: root, action: RENEW });
  click(button(node));
  await ticks();
  await old.go(true);
  await on.go(true);
  assert.deepEqual([old.sends.length, on.sends.length], [0, 1]);
  root.remove();
  desk.remove();
});

// Another tab changed the shared record, and this tab has no change yet.
const RECORDS = { 'another value': true, 'a read that throws': true, 'the same value': false, 'no session': false };
const recordDesk = (record) => {
  const desk = plain();
  const at = { stale: false, reads: 0 };
  if (record !== 'no session') {
    ({ session: at.session } = bindSession(desk, { value: ANA, read: () => {
      at.reads += 1;
      if (at.stale && record === 'a read that throws') throw new Error('no store');
      return at.stale && record === 'another value' ? BEN : at.session.value;
    } }));
  }
  return { desk, at };
};
const ACTION_PLACES = {
  onAction: (desk, taken) => {
    onAction(desk, (tool, args, id) => { taken.push(tool); return { id, ok: true, message: 'Done' }; });
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    return { node, press: () => click(button(node)) };
  },
  'thread.perform': (desk, taken) => {
    const node = thread(desk);
    node.bind = () => RENEW;
    node.perform = ({ id, tool }) => { taken.push(tool); return { id, ok: true, message: 'Done' }; };
    node.push(snapshot('action-button', { label: 'Renew' }), { session: ANA });
    paint();
    return { node, press: () => click(button(node)) };
  },
  'an upload with deliverReceipt': (desk, taken, answer = ({ id }) => ({ id, ok: true, message: 'Done' })) => {
    const node = kit.mount('upload', { label: 'Files' }, { parent: desk,
      action: { tool: 'file.add', label: 'Files', accept: ['.txt'], max_size: 1000, max_files: 2 } });
    node.addEventListener('mu-upload', ({ detail }) => deliverReceipt(node, detail, () => {
      taken.push(detail.tool);
      return answer(detail);
    }));
    const input = control(node);
    input.files = [{ name: 'note.txt', size: 3, type: 'text/plain' }];
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return { node, press: () => click(part(node, 'send') ?? button(node)) };
  },
};
for (const [record, stale] of Object.entries(RECORDS)) {
  for (const [name, make] of Object.entries(ACTION_PLACES)) {
    test(`${name} ${stale ? 'gets no action' : 'gets the action'} with a shared record of ${record}`, async () => {
      const { desk, at } = recordDesk(record);
      const taken = [];
      const { node, press } = make(desk, taken);
      at.stale = true;
      press();
      await ticks();
      assert.equal(taken.length, stale ? 0 : 1);
      assert.equal(shown(node).includes('The action was not sent.'), stale);
      leave(desk);
    });
  }
  for (const when of ['before the press', 'after the press']) {
    test(`a queue ${stale ? 'sends nothing' : 'sends'} with a shared record of ${record} ${when}`, async () => {
      const { desk, at } = recordDesk(record);
      const { go, sends, store } = await offline(desk);
      const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
      at.stale = when === 'before the press';
      click(button(node));
      await ticks();
      at.stale = true;
      await go(true);
      assert.equal(sends.length, stale ? 0 : 1);
      // The queue keeps the action that it took for its principal, and it keeps no action that it refused.
      assert.equal((await store.all()).length, stale && when === 'after the press' ? 1 : 0);
      assert.equal(node.dataset.state, !stale ? 'done' : when === 'after the press' ? 'pending' : 'error');
      leave(desk);
    });
  }
  if (!stale) continue;
  test(`a thread keeps its messages and shows no update with a shared record of ${record}, until it agrees`, () => {
    const { desk, at } = recordDesk(record);
    const node = thread(desk);
    const push = (text) => { for (const event of message(text)) node.push(event, { session: ANA }); };
    push('First text');
    paint();
    // The thread accepts the second message, and the record changes before the frame.
    push('Second text');
    at.stale = true;
    paint();
    assert.ok(shown(node).includes('First text') && !shown(node).includes('Second text'), shown(node));
    at.stale = false;
    push('Third text');
    paint();
    for (const text of ['First text', 'Second text', 'Third text']) assert.ok(shown(node).includes(text), text);
    desk.remove();
  });
  for (const then of ['agrees again', 'this tab changes', 'this tab signs out']) {
    test(`a queue waits with a shared record of ${record}, and then ${then}`, async () => {
      const { desk, at } = recordDesk(record);
      const { go, sends, store } = await offline(desk);
      const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
      click(button(node));
      await ticks();
      const [kept] = await store.all();
      at.stale = true;
      at.reads = 0;
      await go(true);
      // One pass asks and stops. The action did not go out, so the try does not count, and the element does not show a send.
      const reads = at.reads;
      assert.ok(reads > 0);
      await ticks();
      assert.equal(at.reads, reads);
      assert.deepEqual(await store.all(), [kept]);
      assert.ok(shown(node).includes('Waiting for a connection.'), shown(node));
      at.stale = false;
      if (then === 'this tab changes') at.session.change(BEN);
      if (then === 'this tab signs out') at.session.end();
      const sent = then === 'agrees again' ? [kept.key] : [];
      for (let turn = 0; turn < 2; turn += 1) {
        await go(false);
        await go(true);
        assert.deepEqual(sends, sent);
      }
      assert.deepEqual(await store.all(), sent.length ? [] : [kept]);
      if (sent.length) assert.equal(node.dataset.state, 'done');
      leave(desk);
    });
  }
}

// The read of the page changes the session of this tab when it sees the value of another tab.
const turnDesk = () => {
  const desk = plain();
  const at = { value: ANA };
  ({ session: at.session } = bindSession(desk, { value: ANA, read: () => { at.session?.change(at.value); return at.value; } }));
  return { desk, at };
};
for (const [name, make] of Object.entries(ACTION_PLACES)) {
  test(`${name} gets no action of the old session from a read that changes the session`, async () => {
    const { desk, at } = turnDesk();
    const taken = [];
    const { press } = make(desk, taken);
    at.value = BEN;
    press();
    await ticks();
    assert.deepEqual([at.session.value, taken], [BEN, []]);
    leave(desk);
  });
}
const TURNS = {
  push: (desk) => {
    const node = thread(desk);
    return () => { say(node, TEXT); paint(); };
  },
  arrange: (desk) => {
    const { box } = regionIn(desk);
    const on = work(box);
    return () => assert.ok(arrange(on, TEXT).length);
  },
  'a late source result': async (desk) => {
    const { wait, open: give } = gate();
    loans(desk, wait);
    kit.mount('table', SOURCES.table, { parent: desk });
    await ticks();
    return give;
  },
};
for (const [name, start] of Object.entries(TURNS)) {
  for (const turns of [false, true]) {
    test(`${name} ${turns ? 'of the old session does not show with a read that changes' : 'shows with a read that does not change'} the session`, async () => {
      const { desk, at } = turnDesk();
      const go = await start(desk);
      if (turns) at.value = BEN;
      if (turns || name !== 'arrange') go();
      else assert.deepEqual(arrange(work(desk), TEXT), []);
      await ticks();
      assert.equal(shown(desk).includes(TEXT), !turns);
      leave(desk);
    });
  }
}
test('an action does not go out if the read changes the session and gives the old value', async () => {
  const desk = plain();
  const taken = [];
  let turns = false;
  const { session } = bindSession(desk, { value: ANA, read: () => { if (turns) session.change(BEN); return ANA; } });
  const { press } = ACTION_PLACES.onAction(desk, taken);
  turns = true;
  press();
  await ticks();
  assert.deepEqual([session.value, taken], [BEN, []]);
  leave(desk);
});
test('rows of the old person that the page binds again do not show after a read that changes the session', async () => {
  const { desk, at } = turnDesk();
  assert.deepEqual(rowsOn(desk), []);
  at.value = BEN;
  // This tab has the same session, so the first rows stay bound.
  assert.equal(rowsOn(desk, 'New loan of Ana').length, 1);
  const table = kit.mount('table', FIXED_TABLE, { parent: desk });
  await ticks();
  assert.ok(at.session.value === BEN && !shown(table).includes('of Ana'), shown(table));
  // The session changed, so the page can bind the rows of the new person.
  assert.deepEqual(rowsOn(desk, 'Loan of Ben'), []);
  table.fill = kit.outer('table', FIXED_TABLE);
  await ticks();
  assert.ok(shown(table).includes('Loan of Ben'), shown(table));
  desk.remove();
});
for (const when of ['before the open', 'before a paint', 'before the rows come']) {
  test(`a table shows the rows of the new session after a read that changes the session ${when}`, async () => {
    const { desk, at } = turnDesk();
    const { wait, open: give } = gate();
    const holds = when === 'before the rows come';
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => {
      const title = `Row of ${at.session.value}`;
      if (holds) await wait;
      return [{ ...ROWS[0], title }];
    } });
    const table = document.createElement('mu-table');
    table.actor = AGENT;
    table.fill = kit.outer('table', SOURCES.table);
    if (when !== 'before the open') { desk.append(table); await ticks(); }
    at.value = BEN;
    if (when === 'before the open') desk.append(table);
    else if (holds) give();
    else table.fill = kit.outer('table', SOURCES.table);
    await ticks();
    assert.ok(shown(table).includes(`Row of ${BEN}`) && !shown(table).includes(`Row of ${ANA}`), shown(table));
    desk.remove();
  });
}

for (const [record, stale] of Object.entries(RECORDS)) {
  if (!stale) continue;
  for (const how of ['the element', 'a queue step']) {
    test(`a cancel of ${how} while the queue waits removes the action, with a shared record of ${record}`, async () => {
      const { desk, at } = recordDesk(record);
      const { go, sends, store } = await offline(desk);
      const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
      click(button(node));
      await ticks();
      const [{ key: kept }] = await store.all();
      at.stale = true;
      await go(true);
      if (how === 'the element') click(part(node, 'cancel'));
      else desk.dispatchEvent(new CustomEvent('mu-queue-step', { bubbles: true, detail: { key: kept, step: 'cancel' } }));
      await ticks();
      assert.ok(shown(node).includes('Canceled. The request did not leave this device.'), shown(node));
      at.stale = false;
      await go(false);
      await go(true);
      assert.deepEqual([sends, await store.all()], [[], []]);
      leave(desk);
    });
  }
  test(`a retry while the queue waits keeps the key of the action, with a shared record of ${record}`, async () => {
    const { desk, at } = recordDesk(record);
    let answer = false;
    const { go, sends, store } = await offline(desk, () => answer);
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    click(button(node));
    await ticks();
    await go(true);
    assert.equal(sends.length, 1);
    at.stale = true;
    click(part(node, 'retry'));
    await ticks();
    // The service possibly did the action in the first try, so the action stays pending with its key.
    assert.ok(node.dataset.state === 'pending' && shown(node).includes('No receipt came back.'), shown(node));
    at.stale = false;
    answer = true;
    click(button(node));
    click(part(node, 'retry'));
    await ticks();
    assert.deepEqual([sends.length, new Set(sends).size, await store.all(), node.dataset.state], [2, 1, [], 'done']);
    leave(desk);
  });
  test(`a retry that does not go to onAction keeps the key of the action, with a shared record of ${record}`, async () => {
    const { desk, at } = recordDesk(record);
    const keys = [];
    onAction(desk, (tool, args, id, request) => { keys.push(request.key); return keys.length > 1 ? { id, ok: true, message: 'Done' } : null; });
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    click(button(node));
    await ticks();
    at.stale = true;
    click(part(node, 'retry'));
    await ticks();
    assert.ok(node.dataset.state === 'pending' && shown(node).includes('No receipt came back.'), shown(node));
    at.stale = false;
    click(part(node, 'retry'));
    await ticks();
    assert.deepEqual([keys.length, new Set(keys).size, node.dataset.state], [2, 1, 'done']);
    leave(desk);
  });
  test(`an upload that does not go out again keeps its key, with a shared record of ${record}`, async () => {
    const { desk, at } = recordDesk(record);
    const keys = [];
    const { node, press } = ACTION_PLACES['an upload with deliverReceipt'](desk, [], (detail) => { keys.push(detail.key); return null; });
    node.patience = 5;
    press();
    await settle();
    await settle();
    at.stale = true;
    click(part(node, 'retry'));
    await settle();
    await settle();
    assert.ok(shown(node).includes('No receipt came back.') && !part(node, 'retry').hidden, shown(node));
    at.stale = false;
    click(part(node, 'retry'));
    await ticks();
    assert.deepEqual([keys.length, new Set(keys).size], [2, 1]);
    leave(desk);
  });
  test(`an open that waits for a fetch place calls no fetch with a shared record of ${record}, and the next change opens it`, async () => {
    const { desk, at } = recordDesk(record);
    const gates = [];
    const calls = [];
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => {
      calls.push(at.session.value);
      const { wait, open: give } = gate();
      gates.push(give);
      await wait;
      return [{ ...ROWS[0], title: `Row of ${calls.at(-1)}` }];
    } });
    const tables = Array.from({ length: 6 }, () => kit.mount('table', SOURCES.table, { parent: desk }));
    const deliver = async () => { for (let turn = 0; turn < 3; turn += 1) { for (const give of gates.splice(0)) give(); await ticks(); } };
    await ticks();
    // A source has 4 fetch places, so 2 tables wait.
    assert.equal(calls.length, 4);
    at.stale = true;
    await deliver();
    assert.equal(calls.length, 4);
    for (const table of tables) assert.ok(shown(table).includes('Loading the rows.'), shown(table));
    at.stale = false;
    at.session.change(BEN);
    await deliver();
    assert.deepEqual(calls.slice(4), Array(6).fill(BEN));
    for (const table of tables) assert.ok(shown(table).includes(`Row of ${BEN}`), shown(table));
    desk.remove();
  });
  test(`a queue asks again after the store write, with a shared record of ${record}`, async () => {
    const { desk, at } = recordDesk(record);
    const { go, sends, store } = await offline(desk);
    click(button(kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW })));
    await ticks();
    const kept = await store.all();
    const { put } = store;
    store.put = (value) => { if (value.state === 'sent') at.stale = true; return put.call(store, value); };
    await go(true);
    assert.deepEqual([at.stale, sends, await store.all()], [true, [], kept]);
    leave(desk);
  });
  test(`a queue that waits tells its watchers of no try, with a shared record of ${record}`, async () => {
    const { desk, at } = recordDesk(record);
    const { go, queue, sends } = await offline(desk);
    click(button(kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW })));
    await ticks();
    const told = [];
    queue.watch((entries) => told.push(...entries.map(({ state, tries }) => `${state} ${tries}`)));
    at.stale = true;
    await go(true);
    assert.deepEqual([...new Set(told)], ['queued 0']);
    at.stale = false;
    await go(true);
    assert.deepEqual([sends.length, told.includes('sent 1')], [1, true]);
    leave(desk);
  });
}

test('a change clears a table in a table that shows fixed rows of the outer session, each one time', async () => {
  const { desk, session, record, nodes: [outside] } = await outer(['table']);
  // Each table keeps the fixed rows that the next table shows.
  const tables = [outside];
  for (let level = 1; level < 4; level += 1) {
    assert.deepEqual(rowsOn(tables.at(-1), `Row ${level}`), []);
    tables.push(kit.mount('table', FIXED_TABLE, { parent: tables.at(-1) }));
    await ticks();
    assert.ok(shown(tables.at(-1)).includes(`Row ${level}`));
  }
  const counts = tables.map(() => 0);
  tables.forEach((node, index) => onSessionChange(node, () => { counts[index] += 1; }));
  record.value = BEN;
  session.change(BEN);
  await ticks();
  tables.forEach((node, index) => assert.ok(!shown(node).includes(index ? `Row ${index}` : TEXT), `level ${index}`));
  assert.deepEqual(counts, [1, 1, 1, 1]);
  desk.remove();
});

// The read of the page calls page code one time, at the read with the number at, and gives the same session value.
const bindOuter = () => { const desk = plain(); return { desk, ...bindSession(desk, { value: ANA }) }; };
const readDesk = (parent, value) => {
  const desk = new Page('div');
  parent.append(desk);
  const hook = { at: 0, reads: 0, call: null };
  hook.arm = (at, call) => Object.assign(hook, { at, reads: 0, call });
  bindSession(desk, { value, read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return value; } });
  return { desk, hook };
};
for (const how of ['cancel', 'clear', 'nothing']) {
  test(`a read that calls ${how} before a new try of the queue: no canceled action goes out`, async () => {
    const { desk, hook } = readDesk(body, ANA);
    let answer = false;
    const { go, queue, sends, store } = await offline(desk, () => answer);
    const node = kit.mount('action-button', { label: 'Renew' }, { parent: desk, action: RENEW });
    click(button(node));
    await ticks();
    await go(true);
    const [first] = sends;
    answer = true;
    const { wait, open: give } = gate();
    const { put } = store;
    store.put = async (record) => { if (record.state === 'sent') await wait; return put(record); };
    let result = null;
    hook.arm(1, () => { result = { cancel: () => queue.cancel(first), clear: () => queue.clear(), nothing: () => false }[how](); });
    queue.retry(first);
    await ticks();
    const canceled = shown(node).includes('Canceled.');
    if (canceled) click(button(node));
    await ticks();
    give();
    await ticks();
    // clear waits for the store first, so it finds a try in flight and removes nothing.
    const removed = Number(await result);
    assert.equal(removed, how === 'cancel' ? 1 : 0);
    assert.equal(canceled, removed === 1);
    assert.deepEqual([sends.filter((each) => each === first).length, new Set(sends).size, sends.length], removed ? [1, 2, 2] : [2, 1, 2]);
    assert.deepEqual([await store.all(), node.dataset.state], [[], 'done']);
    leave(desk);
  });
}
// The read of the nearer session changes the outer session, which owns the fixed rows.
for (const [name, nested, again] of [['a table', false, false], ['a nested table', true, false], ['a new fill of a table', false, true],
  ['a new fill of a nested table', true, true]]) {
  test(`${name} shows no fixed rows of an outer session that a read of the nearer session changed`, async () => {
    for (let number = 0; number <= 8; number += 1) {
      const { desk, session } = bindOuter();
      const { desk: inner, hook } = readDesk(desk, BEN);
      assert.deepEqual(rowsOn(desk), []);
      let parent = inner;
      if (nested) {
        parent = kit.mount('table', FIXED_TABLE, { parent: inner });
        await ticks();
        assert.deepEqual(rowsOn(parent), []);
      }
      let table = null;
      if (again) { table = kit.mount('table', FIXED_TABLE, { parent }); await ticks(); }
      let changed = false;
      hook.arm(number, () => { changed = true; session.change('cem@west#1'); });
      if (again) table.fill = kit.outer('table', FIXED_TABLE);
      else table = kit.mount('table', FIXED_TABLE, { parent });
      await ticks();
      if (number === 1) assert.ok(changed);
      assert.equal(shown(table).includes('Loan of Ana'), !changed, `read ${number}`);
      desk.remove();
    }
  });
}

test('a press on a fixed row sends no follow-up if a read of the nearer session changed the outer session', async () => {
  for (const number of [0, 1]) {
    const { desk, session } = bindOuter();
    const { desk: inner, hook } = readDesk(desk, BEN);
    assert.deepEqual(rowsOn(desk), []);
    bindFollowUp(inner, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
    const table = kit.mount('table', { ...FIXED_TABLE, follow_up: { followUp: 'ask', label: 'Ask' } }, { parent: inner });
    await ticks();
    const asks = [];
    desk.addEventListener('mu-follow-up', (event) => asks.push(event.detail.row.title));
    const ask = part(table, 'follow-up');
    hook.arm(number, () => session.change('cem@west#1'));
    assert.equal(pressFollowUp(ask, { isTrusted: true }), number === 0);
    assert.deepEqual(asks, number ? [] : ['Loan of Ana']);
    desk.remove();
  }
});

test('a source whose read changes the session and throws when it runs again opens at the next fill or change', async () => {
  for (const how of ['fill', 'change']) {
    const desk = plain();
    let shared = ANA;
    let runs = false;
    const { session } = bindSession(desk, { value: ANA, read: () => {
      if (runs) throw new Error('read runs');
      runs = true;
      try { if (shared !== session.value) session.change(shared); } finally { runs = false; }
      return shared;
    } });
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => [{ ...ROWS[0], title: `Loan of ${session.value}` }] });
    const table = kit.mount('table', SOURCES.table, { parent: desk });
    await ticks();
    assert.ok(shown(table).includes(`Loan of ${ANA}`));
    shared = BEN;
    table.fill = kit.outer('table', SOURCES.table);
    await ticks();
    assert.equal(session.value, BEN);
    assert.ok(!shown(table).includes('Loan of'));
    if (how === 'fill') table.fill = kit.outer('table', SOURCES.table);
    else session.change(shared = 'cem@west#1');
    await ticks();
    assert.ok(shown(table).includes(`Loan of ${shared}`), how);
    desk.remove();
  }
});

test('a failed fetch shows no error if a read filled the table again', async () => {
  for (const number of [0, 1]) {
    const { desk, hook } = readDesk(body, ANA);
    const { wait, open: fail } = gate();
    let fetches = 0;
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => {
      fetches += 1;
      if (fetches > 1) return [{ ...ROWS[0], title: 'Loan of Ana' }];
      await wait;
      throw new Error('no service');
    } });
    const table = kit.mount('table', SOURCES.table, { parent: desk });
    await ticks();
    hook.arm(number, () => { table.fill = kit.outer('table', SOURCES.table); });
    fail();
    await ticks();
    assert.equal(fetches, number + 1);
    assert.equal(shown(table).includes('Loan of Ana'), number === 1);
    assert.equal(table.dataset.state === 'refused', number === 0, table.dataset.state);
    desk.remove();
  }
});

const GROUPED = ['table', 'data-grid'];
const groupedData = (name, view = { group: { column: 'title' }, expand: { key: 'loan-start' } }) => ({
  ...SOURCES[name], source: { ...SOURCES[name].source, view },
});
const groupedColumns = (mark) => COLUMNS.map((column) => column.name === 'state'
  ? { ...column, values: [...column.values, `${mark} option`] } : column);
const groupedRows = (mark) => [
  { ...ROWS[0], id: 'loan-start', title: `${mark} first` },
  { ...ROWS[0], id: `${mark} key`, title: `${mark} second` },
  { ...ROWS[1], id: 'loan-keep', title: `${mark} detail` },
];
const parts = (root, name) => deep(root).filter((node) => node.getAttribute?.('part') === name);
const pickGroup = (select, value) => {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};
const detailButton = (node, key) => parts(node, 'expand').find((button) => button.getAttribute('aria-label') === `Details for ${key}`);
const details = (node) => deep(node).filter((each) => each.classList?.contains('row-details')).map((each) => each.textContent);
const words = (node) => `${shown(node)} ${deep(node).flatMap((each) => [...each.attributes.values()]).join(' ')}`;
const noEarlierRows = (node) => assert.doesNotMatch(words(node), /Old (first|second|detail|key)|open \(2 rows\)|late \(1 row\)/);

for (const name of GROUPED) {
  test(`${name}: a saved key and closed group value only show text of matching rows`, async () => {
    const columns = ['id', 'title', 'shelf'].map((name) => ({ name, type: 'text' }));
    for (const text of [...EXPRESSIONS, MARKUP]) {
      const data = groupedData(name, { group: { column: 'shelf', collapsed: [text] }, expand: { key: text } });
      for (const match of [false, true]) {
        const desk = plain();
        try {
          const rows = [{ id: match ? text : 'L-1', title: match ? text : 'River maps', shelf: 'First shelf' },
            { id: 'L-2', title: 'Seed guide', shelf: match ? text : 'Second shelf' }];
          assert.deepEqual(bindSource(desk, 'loans', { columns, key: 'id', rows }).errors, []);
          const node = kit.mount(name, data, { parent: desk });
          await ticks();
          const root = node.shadowRoot;
          assert.equal(node.dataset.state, 'default', text);
          assert.equal(root.querySelector('mark'), null);
          assert.equal(root.querySelector('script'), null);
          const attrs = deep(root).flatMap((each) => [...each.attributes]).filter(([, value]) => value.includes(text));
          const groups = parts(root, 'group-toggle');
          assert.equal(groups.length, 2);
          assert.ok(!root.querySelectorAll('option').some((option) => option.textContent.includes(text) || option.value?.includes(text)));
          if (!match) {
            assert.equal(parts(root, 'expand').length, 2);
            assert.ok(parts(root, 'expand').every((button) => button.getAttribute('aria-expanded') === 'false'));
            assert.ok(groups.every((button) => button.getAttribute('aria-expanded') === 'true'));
            assert.deepEqual(details(root), []);
            assert.equal(root.textContent.includes(text), false, text);
            assert.deepEqual(attrs, []);
          } else {
            const group = `${text} (1 row)`;
            const closed = groups.find((button) => button.getAttribute('aria-expanded') === 'false');
            assert.equal(closed?.textContent, `▸${group}`);
            assert.equal(closed.getAttribute('aria-label'), group);
            assert.equal(closed.closest('tr').getAttribute('aria-label'), group);
            assert.equal(parts(root, 'expand').length, 1);
            assert.equal(detailButton(root, text).getAttribute('aria-expanded'), 'true');
            assert.match(detailButton(root, text).getAttribute('aria-controls'), /^row-details-\d+$/);
            assert.ok(root.querySelectorAll('td').some((cell) => cell.textContent === text));
            assert.equal(root.querySelector('.row-details dd')?.textContent, text);
            assert.deepEqual(attrs, [['aria-label', `Details for ${text}`], ['aria-label', group], ['aria-label', group]]);

            const matchingGroup = () => parts(root, 'group-toggle').find((button) => button.getAttribute('aria-label') === group);
            click(detailButton(root, text));
            assert.deepEqual(details(root), []);
            click(detailButton(root, text));
            assert.equal(root.querySelector('.row-details dd')?.textContent, text);
            click(matchingGroup());
            assert.equal(parts(root, 'expand').length, 2);
            click(matchingGroup());
            assert.equal(parts(root, 'expand').length, 1);
          }
          if (!match) for (const source of viewFields(text)) {
            node.fill = kit.outer(name, { ...data, source });
            assert.equal(node.dataset.state, 'refused', text);
            assert.match(root.textContent, /looks like an expression, a formula or a function name/);
          }
        } finally { desk.remove(); }
      }
    }
  });
}

const startView = (node) => {
  assert.equal(part(node, 'group').value, 'title');
  assert.equal(parts(node, 'group-toggle').length, 3);
  assert.ok(parts(node, 'group-toggle').every((button) => button.getAttribute('aria-expanded') === 'true'));
  assert.deepEqual(details(node), ['TitleNew first']);
  assert.equal(detailButton(node, 'loan-keep').getAttribute('aria-expanded'), 'false');
  assert.equal(node.shadowRoot.activeElement, null);
  noEarlierRows(node);
};

function chooseView(node) {
  pickGroup(part(node, 'group'), 'state');
  const close = part(node, 'group-toggle');
  assert.equal(close.getAttribute('aria-label'), 'open (2 rows)');
  close.focus();
  click(close);
  assert.equal(node.shadowRoot.activeElement, part(node, 'group-toggle'));
  assert.equal(part(node, 'group-toggle').getAttribute('aria-expanded'), 'false');
  const open = detailButton(node, 'loan-keep');
  open.focus();
  click(open);
  assert.deepEqual(details(node), ['TitleOld detail']);
  assert.equal(node.shadowRoot.activeElement, detailButton(node, 'loan-keep'));
}

const CHANGES = {
  change: ({ session, record }) => { record.value = BEN; session.change(BEN); },
  'sign-out': ({ session, record }) => { record.value = null; session.end(); },
  move: ({ node, next }) => next.append(node),
  'outer change': ({ outer }) => outer.change(BEN),
};
const READS = {
  'another value': () => BEN,
  'a failed read': () => { throw new Error('no record'); },
  change: CHANGES.change,
  'sign-out': CHANGES['sign-out'],
  'outer change': CHANGES['outer change'],
  refill: (at) => { at.record.newRows = true; at.node.fill = kit.outer(at.name, at.data); },
};
const VIEW_CONTROLS = {
  'group toggle': { part: 'group-toggle', press: click },
  Details: { part: 'expand', press: click },
  'Group by': { part: 'group', press: (select) => pickGroup(select, 'id') },
};

async function groupedSession(name, { fixed = false, bound = true, followUp = false } = {}) {
  const top = new Page('div');
  const desk = new Page('div');
  const next = new Page('div');
  body.append(top);
  top.append(desk, next);
  const record = { value: ANA, read: null, calls: 0, newRows: false };
  const { session: outer } = fixed ? bindSession(top, { value: ANA }) : {};
  const { session } = bound ? bindSession(desk, { value: ANA, read: () => {
    record.calls += 1;
    const read = record.read;
    record.read = null;
    return read?.() ?? record.value;
  } }) : {};
  bindSession(next, { value: BEN });
  const fixedRows = (root, mark) => assert.deepEqual(bindSource(root, 'loans', {
    columns: groupedColumns(mark), key: 'id', rows: groupedRows(mark),
  }).errors, []);
  const later = gate();
  if (fixed) fixedRows(top, 'Old');
  else assert.deepEqual(bindSource(desk, 'loans', { columns: groupedColumns('Shared'), key: 'id', fetch: async () => {
    if (session?.value !== BEN && !record.newRows) return groupedRows('Old');
    await later.wait;
    return groupedRows('New');
  } }).errors, []);
  fixedRows(next, 'New');
  if (followUp) bindFollowUp(desk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  const data = { ...groupedData(name), ...(followUp ? { follow_up: { followUp: 'ask', label: 'Ask' } } : {}) };
  const node = kit.mount(name, data, { parent: desk });
  await ticks();
  assert.ok(words(node).includes('Old key'));
  return { name, data, top, desk, next, outer, session, record, node, later, fixedRows };
}

for (const name of GROUPED) {
  for (const [way, change] of Object.entries(CHANGES)) {
    test(`${name}: ${way} clears the grouped view and its controls`, async () => {
      const at = await groupedSession(name, { fixed: way === 'outer change' });
      const { top, node, later, session, record, fixedRows } = at;
      try {
        chooseView(node);
        const kept = Object.values(VIEW_CONTROLS).map(({ part: name, press }) => [part(node, name), press]);
        change(at);
        noEarlierRows(node);
        assert.deepEqual(details(node), []);
        assert.equal(node.shadowRoot.activeElement, null);
        assert.equal(part(node, 'group'), undefined);
        assert.equal(deep(node).filter((each) => each.tag === 'option').length, 0);
        if (way === 'sign-out') { record.value = BEN; session.change(BEN); }
        if (way === 'outer change') {
          fixedRows(top, 'New');
          node.fill = kit.outer(name, at.data);
        }
        later.open();
        await ticks();
        const calls = record.calls;
        for (const [control, press] of kept) {
          assert.equal(control.isConnected, false);
          press(control);
        }
        const held = new Page('div');
        held.hidden = true;
        top.append(held);
        for (const [control, press] of kept) {
          held.append(control);
          press(control);
        }
        assert.equal(record.calls, calls);
        startView(node);
        assert.doesNotMatch(words(node), /Old option/);
      } finally { later.open(); top.remove(); }
    });
  }

  for (const [control, { part: partName, press }] of Object.entries(VIEW_CONTROLS)) {
    for (const [way, read] of Object.entries(READS)) {
      test(`${name}: ${control} clears old rows when read gives ${way}`, async () => {
        const at = await groupedSession(name, { fixed: way === 'outer change' });
        const { top, node, record, later } = at;
        try {
          chooseView(node);
          const calls = record.calls;
          record.read = () => read(at);
          if (way === 'another value' || way === 'a failed read') {
            record.read = () => { record.read = () => read(at); return read(at); };
          }
          const report = globalThis.reportError;
          const errors = [];
          globalThis.reportError = (error) => errors.push(error);
          try { press(part(node, partName)); } finally { globalThis.reportError = report; }
          assert.deepEqual(errors, []);
          assert.ok(record.calls > calls);
          noEarlierRows(node);
          assert.deepEqual(details(node), []);
          assert.equal(node.shadowRoot.activeElement, null);
          assert.equal(part(node, 'group'), undefined);
          later.open();
          await ticks();
          noEarlierRows(node);
          if (way === 'change' || way === 'refill') startView(node);
        } finally { later.open(); top.remove(); }
      });
    }
  }

  for (const bound of [false, true]) {
    test(`${name}: grouping and details work ${bound ? 'when read agrees' : 'with no session'}`, async () => {
      const { top, node, record } = await groupedSession(name, { bound });
      try {
        const calls = record.calls;
        chooseView(node);
        if (bound) assert.ok(record.calls >= calls + 3);
        click(detailButton(node, 'loan-keep'));
        assert.deepEqual(details(node), []);
        click(part(node, 'group-toggle'));
        assert.equal(part(node, 'group-toggle').getAttribute('aria-expanded'), 'true');
        pickGroup(part(node, 'group'), '');
        assert.equal(parts(node, 'group-toggle').length, 0);
        assert.equal(parts(node, 'expand').length, 3);
      } finally { top.remove(); }
    });
  }

  test(`${name}: a Group by change event during the clear does not read or paint the old view`, async () => {
    const at = await groupedSession(name, { fixed: true });
    const { top, node, record, later } = at;
    try {
      chooseView(node);
      const select = part(node, 'group');
      select.focus();
      select.value = 'id';
      const calls = record.calls;
      let atBlur = calls;
      select.addEventListener('blur', () => { atBlur = record.calls; });
      CHANGES['outer change'](at);
      assert.equal(atBlur, calls);
      noEarlierRows(node);
    } finally { later.open(); top.remove(); }
  });

  test(`${name}: follow-up of an open row uses its values and stops after the session changes`, async () => {
    const at = await groupedSession(name, { followUp: true });
    const { top, node, desk, record, later } = at;
    try {
      chooseView(node);
      const button = part(node, 'follow-up');
      const titles = [];
      desk.addEventListener('mu-follow-up', ({ detail }) => titles.push(detail.row.title));
      assert.equal(pressFollowUp(button, { isTrusted: true }), true);
      record.read = () => BEN;
      assert.equal(pressFollowUp(button, { isTrusted: true }), false);
      CHANGES.change(at);
      assert.equal(pressFollowUp(button, { isTrusted: true }), false);
      assert.deepEqual(titles, ['Old detail']);
    } finally { later.open(); top.remove(); }
  });
}

test('a second view press inside read does not change the open row', async () => {
  const { top, node, record } = await groupedSession('table');
  try {
    chooseView(node);
    const calls = record.calls;
    record.read = () => { click(detailButton(node, 'loan-keep')); };
    click(part(node, 'group-toggle'));
    assert.equal(record.calls, calls + 1);
    assert.deepEqual(details(node), ['TitleOld detail']);
  } finally { top.remove(); }
});

test('a grouped view compares read again before it paints the result', async () => {
  const desk = plain();
  let reads = Infinity;
  bindSession(desk, { value: ANA, read: () => --reads > 0 ? ANA : BEN });
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => {
    // The fetch and the open each check their result before the compare at the paint.
    reads = 4;
    return groupedRows('Old');
  } });
  try {
    const node = kit.mount('table', groupedData('table'), { parent: desk });
    await ticks();
    assert.equal(reads, 0);
    assert.equal(parts(node, 'group-toggle').length, 0);
    noEarlierRows(node);
  } finally { desk.remove(); }
});

test('a grid discards an unsent edit before it shows grouped source rows', async () => {
  const at = await groupedSession('data-grid');
  const { top, desk, node, data, later } = at;
  try {
    const draft = grid(desk);
    draft.patience = 600000;
    key(cell(draft), 'Enter');
    type(control(draft), 'First edit');
    key(control(draft), 'Enter');
    key(cell(draft), 'Enter');
    type(control(draft), 'Unsent edit');
    key(control(draft), 'Enter');
    assert.ok(shown(draft).includes('Unsent edit'));
    sent = [];
    CHANGES.change(at);
    assert.doesNotMatch(words(draft), /First edit|Unsent edit/);
    draft.action = null;
    draft.fill = kit.outer('data-grid', data);
    later.open();
    await ticks();
    for (const grid of [node, draft]) {
      startView(grid);
      assert.doesNotMatch(words(grid), /First edit|Unsent edit/);
    }
    assert.ok(!sent.some((event) => event.startsWith('mu-action ')));
  } finally { later.open(); leave(top); }
});

test('restore of cleared rows gives no focus to a row control or to the new Group by control', () => {
  const bar = new Page('div');
  const rows = new Page('tbody');
  const top = new Page('div');
  top.append(bar, rows);
  body.append(top);
  try {
    const source = { bar, view: { group: { column: 'title' } }, text: (_, value) => value };
    const result = { groups: [{ value: 'Old first', count: 1, collapsed: false, rows: [] }] };
    bar.append(groupSelect());
    rows.append(...sourceViewRows(source, result, { width: 1 }).lines);
    part(rows, 'group-toggle').focus();
    const old = sourceViewRows(source, { groups: [] }, { width: 1 });
    const kept = sourceViewRows(source, result, { width: 1 });
    bar.replaceChildren(groupSelect());
    rows.replaceChildren();
    old.restore();
    assert.equal(focused, null);
    rows.append(...kept.lines);
    kept.restore();
    assert.equal(focused, null);
  } finally { top.remove(); }
});

test('a surface can show grouped source rows and a bound value before and after a change', async () => {
  const at = await groupedSession('table');
  const { top, desk, later } = at;
  try {
    const { box, region } = regionIn(desk);
    const make = (value, subject) => surface(box, { actor: AGENT, values: due(value, subject),
      regions: [{ name: 'answer', allow: ['table', 'data-grid', 'card'], max: 3, bound: { 'fact.value': ['amount-due'] } }] });
    const item = { ...DUE_ITEM, items: [...GROUPED.map((name) => fill(name, groupedData(name))), ...DUE_ITEM.items] };
    const old = make('80.00', 'Old fee');
    assert.deepEqual(old.arrange(item, { session: ANA }), []);
    await ticks();
    assert.match(words(region), /Old fee/);
    for (const name of GROUPED) chooseView(region.querySelector(`mu-${name}`));
    CHANGES.change(at);
    assert.doesNotMatch(words(region), /Old fee|Old detail/);
    assert.deepEqual(old.arrange(item, { session: BEN }), OLD_VALUES);
    assert.deepEqual(make('15.00', 'New fee').arrange(item, { session: BEN }), []);
    later.open();
    await ticks();
    assert.match(words(region), /New fee/);
    for (const name of GROUPED) startView(region.querySelector(`mu-${name}`));
  } finally { later.open(); top.remove(); }
});

// The capture and the replay (docs/contracts/replay.md, "The session"). A record has only content of the present session of
// its target, and a shown replay is an owner as a thread or a region is.
const VERSIONS = { versions: { loans: 'v1', fixed: 'v1' } };
const PARTS = ['stack', 'grid', 'card'];
const composeIn = (box) => surface(box, { compose: [{ name: 'answer', allow: PARTS, children: { stack: PARTS, grid: PARTS }, max_depth: 4, max_nodes: 9 }], actor: AGENT });
const answerTree = (title) => ({ compose: 'answer', root: { ...fill('stack', { label: 'Answer' }), children: [fill('card', { title: 'First' }),
  { ...fill('grid', { label: 'Cards' }), children: [fill('card', { title }), fill('card', { title: 'Last' })] }] } });
const TARGETS = {
  card: (desk) => {
    const node = kit.mount('card', { title: TEXT }, { parent: desk });
    return { node, fillAgain: () => { node.fill = kit.outer('card', { title: 'Newer' }); } };
  },
  region: (desk, value) => {
    const { box, region } = regionIn(desk);
    const on = work(box);
    const give = (title) => on.arrange({ arrange: 'answer', items: [fill('card', { title })] }, { session: value });
    assert.deepEqual(give(TEXT), []);
    return { node: region, top: box, fillAgain: () => give('Newer') };
  },
  'region with values': (desk, value) => {
    const { box, region } = regionIn(desk);
    const on = valueSurface(box, due('80.00', TEXT));
    assert.deepEqual(on.arrange(DUE_ITEM, { session: value }), []);
    return { node: region, top: box, fillAgain: () => valueSurface(box).arrange({ arrange: 'answer', items: [fill('card', { title: 'Newer' })] }, { session: value }) };
  },
  area: (desk, value) => {
    const { box, region } = regionIn(desk);
    const on = composeIn(box);
    const give = (title) => on.compose(answerTree(title), { session: value });
    assert.deepEqual(give(TEXT), []);
    return { node: region, top: box, fillAgain: () => give('Newer') };
  },
  thread: (desk, value) => {
    const node = thread(desk);
    for (const event of message()) node.push(event, { session: value });
    paint();
    // A final message stays until the session changes, so the page cannot fill it again.
    return { node, options: { messageId: node.messages[0].messageId } };
  },
  table: (desk) => {
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => { const first = !desk.opened; desk.opened = true; return first ? ROWS : []; } });
    const node = kit.mount('table', SOURCES.table, { parent: desk });
    return { node, fillAgain: () => { node.fill = kit.outer('table', { ...SOURCES.table, label: 'Newer' }); } };
  },
  'fixed rows': (desk) => {
    assert.deepEqual(rowsOn(desk, TEXT), []);
    const node = kit.mount('table', FIXED_TABLE, { parent: desk });
    return { node, fillAgain: () => { node.fill = kit.outer('table', { ...SOURCES.table, label: 'Newer' }); } };
  },
};
const take = ({ node, options }) => captureReplay(node, { ...VERSIONS, ...options });
// A kit element makes the fill of an element in its shadow root, with the shown texts. Only the outer element has the raw values.
test('a capture refuses an element in the shadow root of a kit element, and it names the outer element', () => {
  const desk = plain();
  const inside = (node, tag) => {
    const find = (at) => (at.tag === tag ? at : [...(at.childNodes ?? [])].map(find).find(Boolean));
    return find(node.shadowRoot);
  };
  const chart = kit.mount('chart', { title: 'Fees', type: 'bar', units: 'EUR', x_label: 'Month', y_label: 'Fee', categories: ['April'],
    series: [fill('chart-series', { label: 'Beds', values: [12] })] }, { parent: desk });
  const grid = kit.mount('card-grid', { label: 'Trays', cards: [fill('card', { title: 'Tray A1' })] }, { parent: desk });
  const card = kit.mount('card', { title: 'Tray A2' }, { parent: desk });
  for (const [outer, tag] of [[chart, 'mu-table'], [grid, 'mu-card']]) {
    const node = inside(outer, tag);
    const error = `is in the shadow root of ${outer.tag}. Use that element as the target`;
    assert.deepEqual(captureReplay(node).errors, [`content.fill: ${error}`]);
    assert.deepEqual(captureReplay(card, { fixed: [{ name: 'help', elements: [node] }] }).errors, [`fixed[0].fills[0]: ${error}`]);
    assert.deepEqual(captureReplay(outer).errors, []);
  }
  // The shadow root of page code: a plain element, and the element of a registered component.
  const own = document.createElement('section');
  desk.append(own);
  const code = kit.mount('tray-calls', { label: 'Tray B2', seedlings: 18 }, { parent: desk });
  for (const host of [own, code]) {
    const root = host.shadowRoot ?? (host.shadowRoot = Object.assign(new Page('#root'), { host }));
    const node = kit.mount('card', { title: 'Tray A3' }, { parent: root });
    assert.deepEqual(captureReplay(node).errors, [], host.tag);
  }
  desk.remove();
});

const ENDS = {
  change: ({ record, session }) => { record.value = BEN; session.change(BEN); },
  'sign-out': ({ record, session }) => { record.value = null; session.end(); },
  'a shared record of another tab': ({ record }) => { record.value = BEN; },
  'a move to another session': ({ node }) => { open(BEN).desk.append(node); },
  'a move to a place with no session': ({ node }) => { plain().append(node); },
  'a change while it is off the page': ({ desk, node, record, session }) => { node.remove(); record.value = BEN; session.change(BEN); desk.append(node); },
};
for (const [name, make] of Object.entries(TARGETS)) {
  test(`capture of ${name}: the record of the present session has the content`, async () => {
    const { desk } = open();
    const target = make(desk, ANA);
    await ticks();
    const { errors, record } = take(target);
    assert.deepEqual(errors, []);
    assert.ok(JSON.stringify(record).includes(TEXT));
    assert.deepEqual(validateReplay(record), []);
    leave(desk);
  });
  for (const [how, end] of Object.entries(ENDS)) {
    test(`capture of ${name}: no content of the old session after ${how}`, async () => {
      const place = open();
      const target = make(place.desk, ANA);
      await ticks();
      end({ ...place, node: target.top ?? target.node });
      assert.ok(!JSON.stringify(take(target)).includes(TEXT), 'in the same task');
      await ticks();
      assert.ok(!JSON.stringify(take(target)).includes(TEXT), 'later');
    });
  }
  for (const how of name === 'thread' ? ['change', 'end'] : ['change', 'end', 'fill']) {
    test(`capture of ${name}: a read that calls ${how} gives no old content`, async () => {
      let calls = 0;
      for (let number = 0; number <= 4; number += 1) {
        const desk = plain();
        const hook = { at: 0, reads: 0 };
        const { session } = bindSession(desk, { value: ANA, read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return session.value; } });
        const target = make(desk, ANA);
        await ticks();
        let called = false;
        Object.assign(hook, { at: number, reads: 0, call: () => {
          called = true;
          if (how === 'change') session.change(BEN);
          else if (how === 'end') session.end();
          else target.fillAgain();
        } });
        const words = JSON.stringify(take(target));
        assert.equal(words.includes(TEXT), !called, `read ${number}`);
        calls += called;
        hook.at = 0;
        leave(desk);
      }
      assert.ok(calls > 0);
    });
  }
}
test('a capture in a clear gives no record', async () => {
  const { desk, record, session } = open();
  const held = [];
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', fetch: (signal) => new Promise(() => {
    (signal?.signal ?? signal)?.addEventListener('abort', () => held.push(take(late)));
  }) });
  kit.mount('table', SOURCES.table, { parent: desk });
  const late = TARGETS.thread(desk, ANA);
  await ticks();
  assert.deepEqual(take(late).errors, []);
  record.value = BEN;
  session.change(BEN);
  assert.equal(held.length, 1);
  assert.ok(!JSON.stringify(held).includes(TEXT));
  leave(desk);
});

test('a capture gives nothing if the read of a fixed region changes the session of the target', async () => {
  const first = open();
  const second = open();
  const { node } = TARGETS.card(first.desk, ANA);
  const fixed = kit.mount('card', { title: 'Fixed' }, { parent: second.desk });
  await ticks();
  const both = { node, options: { fixed: [{ name: 'side', elements: [fixed] }] } };
  assert.deepEqual(take(both).errors, []);
  let change = () => { change = null; ENDS.change(first); };
  Object.defineProperty(second.record, 'value', { get: () => { change?.(); return ANA; } });
  const late = take(both);
  assert.equal(change, null);
  assert.equal(late.record, null);
  leave(first.desk);
  leave(second.desk);
});

// Page code runs in a read and in the copy of a value of the page. It can also move the target.
for (const [name, make] of Object.entries(TARGETS)) {
  test(`capture of ${name}: a read that moves it to another session gives no old content`, async () => {
    let calls = 0;
    for (let number = 1; number <= 4; number += 1) {
      const desk = plain();
      const other = open(BEN).desk;
      const hook = { at: 0, reads: 0 };
      bindSession(desk, { value: ANA, read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return ANA; } });
      const target = make(desk, ANA);
      await ticks();
      let called = false;
      Object.assign(hook, { at: number, reads: 0, call: () => { called = true; other.append(target.top ?? target.node); } });
      assert.equal(JSON.stringify(take(target)).includes(TEXT), !called, `read ${number}`);
      calls += called;
      leave(desk);
      leave(other);
    }
    assert.ok(calls > 0);
  });
}
for (const how of ['change', 'sign-out', 'a move to another session', 'a fill']) {
  test(`a capture gives nothing if the copy of a page value calls ${how}`, () => {
    for (const key of ['producer', 'versions', 'theme']) {
      const place = open();
      const { node, fillAgain } = TARGETS.card(place.desk, ANA);
      const value = { toJSON() {
        if (how === 'a fill') fillAgain(); else ENDS[how]({ ...place, node });
        return { producer: { label: 'Loans' }, versions: {}, theme: 'default' }[key];
      } };
      assert.ok(!JSON.stringify(captureReplay(node, { [key]: value })).includes(TEXT), key);
      leave(place.desk);
    }
  });
}
test('a capture of a region gives nothing if a read removes its item', () => {
  const desk = plain();
  let call = null;
  bindSession(desk, { value: ANA, read: () => { call?.(); return ANA; } });
  const target = TARGETS.region(desk, ANA);
  assert.deepEqual(take(target).errors, []);
  call = () => { call = null; target.node.children[0].remove(); };
  assert.equal(take(target).record, null);
  assert.equal(call, null);
  leave(desk);
});
// The page can change the elements of a composed tree (docs/contracts/replay.md, "Make a record").
const TREE_CHANGES = {
  'adds an element to a layout part': (region) => region.children[0].append(new Page('p')),
  'adds text to a layout part': (region) => region.children[0].append('Page text'),
  'adds an element to the area': (region) => region.append(new Page('p')),
  'removes a child': (region) => region.children[0].children[1].children[0].remove(),
  'changes the order of the children': (region) => { const [stack] = region.children; stack.append(stack.children[0]); },
  'moves a child to a different layout part': (region) => { const [stack] = region.children; stack.append(stack.children[1].children[0]); },
  'changes the slot of a child': (region) => { region.children[0].children[0].slot = 'other'; },
  'adds an element to a leaf': (region) => region.children[0].children[0].append(new Page('p')),
};
for (const [how, change] of Object.entries(TREE_CHANGES)) {
  test(`a capture of an area gives no record if the page ${how}, before or during the capture`, () => {
    const desk = plain();
    let call = null;
    bindSession(desk, { value: ANA, read: () => { call?.(); return ANA; } });
    const first = TARGETS.area(desk, ANA);
    assert.deepEqual(take(first).errors, []);
    call = () => { call = null; change(first.node); };
    assert.equal(take(first).record, null, 'during the capture');
    assert.equal(call, null);
    const later = take(first);
    assert.equal(later.record, null, 'before the capture');
    assert.match(later.errors.join(), /^content\.root/);
    leave(desk);
  });
}
test('a capture of an area keeps the tree of the area, also with one component, and the page content has the kind arrange', () => {
  const desk = plain();
  const { box, region } = regionIn(desk);
  const on = composeIn(box);
  assert.deepEqual(on.compose(answerTree('Middle')), []);
  const { content } = take({ node: region }).record;
  const { root } = answerTree('Middle');
  const plainNode = ({ component, version, data, children }) => ({ component, version, data, ...(children ? { children: children.map(plainNode) } : {}) });
  assert.deepEqual([content.kind, content.area, plainNode(content.root)], ['compose', 'answer', plainNode(root)]);
  assert.deepEqual(content.root.children[0].slots, { authorship: AGENT });
  assert.deepEqual(on.compose({ compose: 'answer', root: fill('card', { title: 'One' }) }), []);
  const one = take({ node: region }).record.content;
  assert.deepEqual([one.kind, one.root.data], ['compose', { title: 'One' }]);
  // The record gives the area as it shows now. The compare reads the position of the elements, not their fills.
  const [shownCard] = region.children;
  shownCard.fill = { ...shownCard.fill, data: { title: 'A new fill' } };
  const changed = take({ node: region }).record.content;
  assert.deepEqual([changed.kind, changed.root.data], ['compose', { title: 'A new fill' }]);
  region.replaceChildren(kit.mount('card', { title: 'Page card' }));
  const other = take({ node: region }).record.content;
  assert.deepEqual([other.kind, other.items.map(({ data }) => data.title)], ['arrange', ['Page card']]);
  leave(desk);
});
for (const what of ['target', 'fixed region']) {
  test(`off the page, a read that moves the ${what} to another session gives no old content`, () => {
    const desk = new Page('div');
    const inner = new Page('div');
    desk.append(inner);
    let call = null;
    bindSession(desk, { value: ANA, read: () => { call?.(); return ANA; } });
    bindSession(inner, { value: BEN });
    const cards = ['Plain', TEXT].map((title) => { const node = kit.mount('card', { title }); desk.append(node); return node; });
    const [node, side] = what === 'target' ? cards.toReversed() : cards;
    call = () => { call = null; inner.append(cards[1]); };
    assert.equal(take({ node, options: { fixed: [{ name: 'side', elements: [side] }] } }).record, null);
    assert.equal(call, null);
  });
}
test('off the page, a read that moves a thread with only text to another session gives no old content', () => {
  const { desk } = open();
  const inner = new Page('div');
  desk.append(inner);
  bindSession(inner, { value: BEN });
  const top = new Page('div');
  let call = null;
  bindSession(top, { value: ANA, read: () => { call?.(); return ANA; } });
  body.append(top);
  const target = TARGETS.thread(top, ANA);
  top.append(desk);
  top.remove();
  assert.deepEqual(take(target).errors, []);
  call = () => { call = null; inner.append(target.node); };
  assert.equal(take(target).record, null);
  assert.equal(call, null);
});
test('a press sends no follow-up if the read moves the element to another session', () => {
  const desk = plain();
  const other = open(BEN).desk;
  const asks = asked([desk, other]);
  let call = null;
  bindSession(desk, { value: ANA, read: () => { call?.(); return ANA; } });
  const node = kit.mount('card', ASKED.card, { parent: desk });
  assert.equal(pressed(node), true);
  call = () => { call = null; other.append(node); };
  assert.equal(pressed(node), false);
  assert.deepEqual([call, asks], [null, [TEXT]]);
  leave(desk);
  leave(other);
});

// A fill, its follow-ups and its captures have one owner: the first session that governs the element.
const ASKED = {
  card: { title: TEXT, follow_up: { followUp: 'ask', label: 'Ask' } },
  'data-grid': { label: 'Loans', columns: SOURCES['data-grid'].columns, follow_up: { followUp: 'ask', label: 'Ask' },
    rows: [fill('data-grid-row', { key: 'A-1', label: 'First', cells: [fill('text-cell', { value: TEXT })] })] },
};
const asked = (parent) => {
  const asks = [];
  for (const desk of [parent].flat()) {
    bindFollowUp(desk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
    desk.addEventListener('mu-follow-up', (event) => asks.push(event.detail.row.title));
  }
  return asks;
};
const pressed = (node) => pressFollowUp(part(node, 'follow-up'), { isTrusted: true });
const FIRST = {
  'a bind after the connect': (desk, bind, mount) => { const node = mount(desk); bind(); return node; },
  'a connect after the bind': (desk, bind, mount) => { bind(); const off = new Page('div'); const node = mount(off); desk.append(node); return node; },
  'a bind, then the first connect': (desk, bind, mount) => { const off = new Page('div'); const node = mount(off); bind(); desk.append(node); return node; },
  'a connect in a page part': (desk, bind, mount) => { const off = new Page('div'); const node = mount(off); bind(); desk.append(off); return node; },
};
for (const name of Object.keys(ASKED)) for (const [order, make] of Object.entries(FIRST)) {
  const start = () => {
    const desk = plain();
    const other = open(BEN);
    const asks = asked([desk, other.desk]);
    let session;
    const node = make(desk, () => { ({ session } = bindSession(desk, { value: ANA })); }, (parent) => {
      if (parent !== desk) bindFollowUp(parent, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
      return kit.mount(name, ASKED[name], { parent });
    });
    return { desk, other, asks, node, session };
  };
  test(`${name}: a fill with ${order} belongs to the first session: its capture and its follow-up work there`, () => {
    const { desk, other, asks, node } = start();
    assert.deepEqual(take({ node }).errors, []);
    assert.equal(pressed(node), true);
    assert.deepEqual(asks, [TEXT]);
    leave(desk);
    leave(other.desk);
  });
  for (const way of ['a move', 'a change', 'a sign-out', 'a move and back']) {
    test(`${name}: a fill with ${order} gives no capture and no follow-up after ${way}`, () => {
      const { desk, other, asks, node, session } = start();
      if (way.startsWith('a move')) other.desk.append(node);
      if (way === 'a move and back') desk.append(node);
      if (way === 'a change') session.change(BEN);
      if (way === 'a sign-out') session.end();
      assert.ok(!JSON.stringify(take({ node })).includes(TEXT));
      assert.equal(pressed(node), false);
      assert.deepEqual(asks, []);
      leave(desk);
      leave(other.desk);
    });
  }
}

// A thread takes only a follow-up of its own session. nested is a page node in the thread, with a nearer session or with none.
const talkWith = ({ value = ANA, nearer = null, read = undefined } = {}) => {
  const desk = plain();
  const node = thread(desk);
  const { session } = value === null ? {} : bindSession(desk, { value, ...(read ? { read } : {}) });
  const nested = new Page('div');
  node.shadowRoot.append(nested);
  if (nearer) bindSession(nested, { value: nearer });
  for (const root of nearer ? [node, nested] : [node]) bindFollowUp(root, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  const card = kit.mount('card', ASKED.card, { parent: nested });
  const sends = [];
  const discards = [];
  desk.addEventListener('mu-follow-up-message', (event) => sends.push(event.detail.values));
  desk.addEventListener('mu-session-discard', (event) => discards.push(event.detail.kind));
  // A component of the page sends the event with no press of the kit.
  const pageEvent = () => nested.dispatchEvent(new CustomEvent('mu-follow-up', { bubbles: true, composed: true,
    detail: { followUp: 'ask', label: 'Ask', row: { title: TEXT }, ref: { component: 'Loans', row: 'A-1' } } }));
  const items = () => deep(node).filter((each) => each.tag === 'li').length;
  return { desk, node, nested, session, card, sends, discards, pageEvent, items };
};
const SENDS = { 'a press on a card': ({ card }) => pressed(card), 'an event of a page component': ({ pageEvent }) => pageEvent() };
for (const [way, send] of Object.entries(SENDS)) {
  for (const value of [ANA, null]) {
    test(`${way} in a thread ${value ? 'of the same session' : 'with no session'} gives one message`, () => {
      const at = talkWith({ value });
      send(at);
      assert.deepEqual([at.sends.length, at.discards, at.items()], [1, [], 1]);
      leave(at.desk);
    });
    test(`${way} below a nearer session gives no message in a thread ${value ? 'of another session' : 'with no session'}`, () => {
      const at = talkWith({ value, nearer: BEN });
      send(at);
      assert.deepEqual([at.sends, at.discards, at.items()], [[], ['follow-up'], 0]);
      leave(at.desk);
    });
  }
  for (const how of ['change', 'end', 'move']) {
    test(`${way} gives no message if a read calls ${how}`, () => {
      let calls = 0;
      for (let number = 1; number <= 6; number += 1) {
        const other = open(BEN).desk;
        const hook = { at: 0, reads: 0 };
        const at = talkWith({ read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return at?.session?.value ?? ANA; } });
        let called = false;
        Object.assign(hook, { at: number, reads: 0, call: () => {
          called = true;
          if (how === 'change') at.session.change(BEN); else if (how === 'end') at.session.end(); else other.append(at.node);
        } });
        send(at);
        assert.deepEqual([at.sends.length, at.items()], called ? [0, 0] : [1, 1], `read ${number}`);
        calls += called;
        leave(at.desk);
        leave(other);
      }
      assert.ok(calls > 0);
    });
  }
}
for (const how of ['change', 'end', 'first bind']) {
  test(`a press gives no message if a listener calls ${how} before the thread gets the event`, () => {
    const at = talkWith({ value: how === 'first bind' ? null : ANA });
    at.nested.addEventListener('mu-follow-up', () => {
      if (how === 'change') at.session.change(BEN); else if (how === 'end') at.session.end(); else bindSession(at.desk, { value: ANA });
    });
    pressed(at.card);
    assert.deepEqual([at.sends, at.discards, at.items()], [[], ['follow-up'], 0]);
    leave(at.desk);
  });
}
for (const label of ['Ask', 'Not the label']) {
  test(`a follow-up with the label ${label} shows nothing if a field of its request changes the session`, () => {
    const at = talkWith();
    const ref = { component: 'Loans', row: 'A-1' };
    // The log of the test page reads each enumerable field, so this field is not enumerable.
    const detail = Object.defineProperty({ followUp: 'ask', label, row: { title: TEXT } }, 'ref', { get: () => { at.session.change(BEN); return ref; } });
    at.nested.dispatchEvent(new CustomEvent('mu-follow-up', { bubbles: true, composed: true, detail }));
    assert.deepEqual([at.sends, at.discards, at.items()], [[], ['follow-up'], 0]);
    leave(at.desk);
  });
}
test('a follow-up of another session with a wrong label shows no notice', () => {
  const at = talkWith({ nearer: BEN });
  at.nested.dispatchEvent(new CustomEvent('mu-follow-up', { bubbles: true, composed: true,
    detail: { followUp: 'ask', label: 'Not the label', row: { title: TEXT }, ref: { component: 'Loans', row: 'A-1' } } }));
  assert.deepEqual([at.sends, at.discards, at.items()], [[], ['follow-up'], 0]);
  leave(at.desk);
});
for (const how of ['a sign-out', 'a read that does not agree']) {
  test(`thread.followUp gives an error after ${how}`, () => {
    const record = { value: ANA };
    const at = talkWith({ read: () => record.value });
    if (how === 'a sign-out') at.session.end(); else record.value = BEN;
    assert.throws(() => at.node.followUp({ followUp: 'ask', label: 'Ask', row: { title: TEXT }, ref: { component: 'Loans', row: 'A-1' } }), /the session is not current/);
    assert.deepEqual([at.sends, at.items()], [[], 0]);
    leave(at.desk);
  });
}
test('a row value that changes the session gives no message', () => {
  const at = talkWith();
  const row = { get title() { at.session.change(BEN); return TEXT; } };
  assert.throws(() => at.node.followUp({ followUp: 'ask', label: 'Ask', row, ref: { component: 'Loans', row: 'A-1' } }));
  assert.deepEqual([at.sends, at.items()], [[], 0]);
  leave(at.desk);
});

test('the clear of a moved card does not visit the other cards', () => {
  const [first, second] = [open(ANA).desk, open(BEN).desk];
  const box = new Page('div');
  first.append(box);
  const count = 1000;
  const cards = new Set(Array.from({ length: count }, () => kit.mount('card', { title: 'Loan' }, { parent: box })));
  const { deref } = WeakRef.prototype;
  let visits = 0;
  WeakRef.prototype.deref = function visit() { const node = deref.call(this); visits += cards.has(node); return node; };
  try {
    second.append(box);
  } finally {
    WeakRef.prototype.deref = deref;
  }
  assert.ok(visits <= 2 * count, `${visits} visits`);
  for (const desk of [first, second]) leave(desk);
});

// The records of a past answer: with kit elements, with text only, and with a component that the kit does not have.
async function stored() {
  const { desk } = open();
  const records = {};
  for (const name of ['card', 'table', 'region with values', 'area', 'thread']) {
    const part = new Page('div');
    desk.append(part);
    const target = TARGETS[name](part, ANA);
    await ticks();
    records[name] = take(target).record;
  }
  leave(desk);
  const old = structuredClone(records.card);
  old.contracts.card = old.content.fill.version = '9.0.0';
  return { ...records, 'old component': old };
}
const PAST = await stored();
test('a replay copies each token that a density changes', () => {
  const css = readFileSync(new URL('../src/tokens/tokens.css', import.meta.url), 'utf8');
  for (const density of ['compact', 'comfortable']) {
    const [, block] = new RegExp(`\\[data-mu-density="${density}"\\][^{]*\\{([^}]*)\\}`).exec(css);
    assert.deepEqual([...block.matchAll(/(--mu-[a-z0-9-]+):/g)].map(([, name]) => name).sort(), [...DENSITY_TOKENS].sort(), density);
  }
});
test('a replay of a layout part with a density copies the tokens of the place and leaves no probe', () => {
  const { desk } = open();
  const value = structuredClone(PAST.area);
  value.content.root.children[1].data.density = 'compact';
  const { CSSStyleSheet: Sheet, getComputedStyle: computed } = globalThis;
  const set = [];
  const probes = [];
  globalThis.CSSStyleSheet = class { cssRules = []; replaceSync() {}
    insertRule(rule) { this.cssRules.unshift({ style: { setProperty: (name, token) => set.push([rule, name, token]) } }); return 0; } };
  globalThis.getComputedStyle = (node) => {
    probes.push([node.dataset.muDensity, node.parentNode === desk, node.hidden]);
    return { getPropertyValue: (name) => `value of ${name}` };
  };
  try {
    const replay = showReplay(desk, value, { session: ANA });
    assert.deepEqual([replay.errors, replay.state], [[], 'full']);
  } finally {
    Object.assign(globalThis, { CSSStyleSheet: Sheet, getComputedStyle: computed });
  }
  assert.deepEqual(probes, [['compact', true, true]]);
  assert.deepEqual(set, DENSITY_TOKENS.map((name) => ['[data-mu-density="compact"] {}', name, `value of ${name}`]));
  assert.deepEqual(desk.children.map((node) => node.tag), ['mu-replay']);
  leave(desk);
});
// The record is valid, but the element of the layout part is not defined, or it refuses the fill.
for (const [how, change] of Object.entries({
  'is not defined': () => undefined,
  'refuses its fill': (type) => class extends type { check() { return ['data.label: refused in this test']; } },
})) {
  for (const [name, text, left] of [['grid', ['grid 1.1.0', 'card 1.1.0', TEXT, 'card 1.1.0', 'Last'], ['mu-stack', 'mu-card']],
    ['stack', ['stack 1.1.0', 'card 1.1.0', 'First', 'grid 1.1.0', 'card 1.1.0', TEXT, 'card 1.1.0', 'Last'], []]]) {
    test(`a ${name} that ${how} at the replay shows as text with each node below it`, () => {
      const { desk } = open();
      const tag = `mu-${name}`;
      const type = elements.get(tag);
      elements.set(tag, change(type));
      let replay;
      try {
        replay = showReplay(desk, PAST.area, { session: ANA });
      } finally {
        elements.set(tag, type);
      }
      assert.deepEqual([replay.errors, replay.state], [[], 'partial']);
      const words = shown(desk);
      assert.ok(words.includes(`The component ${name} cannot show the stored values.`));
      assert.deepEqual(deep(desk).map((node) => node.tag).filter((each) => ['mu-stack', 'mu-grid', 'mu-card'].includes(each)), left);
      let from = 0;
      for (const word of text) {
        from = words.indexOf(word, from);
        assert.ok(from >= 0, `${word}: ${words}`);
        from += word.length;
      }
      for (const title of ['First', TEXT, 'Last']) assert.equal(words.split(title).length, 2, `${title} shows one time`);
      leave(desk);
    });
  }
}
test('a replay leaves nothing in the parent if the density read gives an error', () => {
  const { desk } = open();
  const value = structuredClone(PAST.area);
  value.content.root.children[1].data.density = 'compact';
  const { CSSStyleSheet: Sheet, getComputedStyle: computed } = globalThis;
  globalThis.CSSStyleSheet = class { cssRules = [{ style: { setProperty() {} } }]; replaceSync() {} insertRule() { return 0; } };
  globalThis.getComputedStyle = () => { throw new Error('no style'); };
  try {
    assert.throws(() => showReplay(desk, value, { session: ANA }), /no style/);
  } finally {
    Object.assign(globalThis, { CSSStyleSheet: Sheet, getComputedStyle: computed });
  }
  assert.deepEqual(desk.children.map((node) => node.tag), []);
  leave(desk);
});
test('a replay shows the bound value of a known node next to a component that is not available', () => {
  const { desk } = open();
  const value = structuredClone(PAST.area);
  const { root } = value.content;
  root.children = [{ ...root.children[0], data: { title: 'Loan', facts: [fill('fact', { value: { bind: 'amount_due' } })] } },
    { component: 'old-panel', version: '1.0.0', data: { amount: 'A stored amount' } }];
  Object.assign(value.contracts, { fact: CATALOG.fact.version, 'old-panel': '1.0.0' });
  const bound = { 'fact.value': ['amount-due'], 'old-panel.amount': ['amount-due'] };
  value.values = [{ at: 'content.root', values: {}, bound }, { at: 'content.root.children[0]', values: due('80.00', 'Loan L-20'), bound }];
  const replay = showReplay(desk, value, { session: ANA });
  assert.deepEqual([replay.errors, replay.state], [[], 'partial']);
  const cards = deep(desk).filter((node) => node.tag === 'mu-card');
  assert.equal(cards.length, 1);
  assert.ok(shown(cards[0]).includes('80.00'));
  assert.ok(shown(desk).includes('A stored amount'));
  leave(desk);
});
test('a layout part of a later kit shows its own rows and its children as text', () => {
  const { desk } = open();
  const columns = [{ name: 'title', type: 'text' }];
  const split = { component: 'split', version: '1.0.0', data: { label: 'Loans', source: { source: 'loans', columns: ['title'] } }, children: [PAST.card.content.fill] };
  const replay = showReplay(desk, { ...PAST.area, contracts: { split: '1.0.0', card: PAST.card.contracts.card }, content: { kind: 'compose', area: 'answer', root: split },
    sources: [{ at: 'content.root', name: 'loans', version: 'v1', columns, view: {}, rows: [{ title: 'A stored row' }], total: 4 }] }, { session: ANA });
  assert.deepEqual([replay.errors, replay.state], [[], 'partial']);
  const words = shown(desk);
  const at = ['split 1.0.0', 'A stored row', 'The record has 1 of 4 rows.', TEXT].map((each) => words.indexOf(each));
  assert.ok(at.every((from, index) => from >= 0 && (index === 0 || from > at[index - 1])), `${at} ${words}`);
  leave(desk);
});
for (const [name, value] of Object.entries(PAST)) {
  for (const [how, end] of Object.entries(ENDS)) {
    if (how === 'a shared record of another tab') continue;
    test(`replay of ${name}: ${how} clears it`, async () => {
      const place = open();
      const box = new Page('div');
      place.desk.append(box);
      const replay = showReplay(box, value, { session: ANA });
      await ticks();
      assert.equal(replay.state, name === 'old component' ? 'partial' : 'full');
      assert.ok(shown(box).includes(TEXT));
      const [host] = box.children;
      end({ ...place, node: box });
      assert.deepEqual([box.children.length, shown(host).includes(TEXT), replay.state], [0, false, 'late']);
      await ticks();
      box.append(host);
      await ticks();
      assert.ok(!shown(box).includes(TEXT), 'the page adds the node again');
    });
  }
  for (const how of ['change', 'end']) {
    test(`replay of ${name}: a read that calls ${how} shows no old content`, async () => {
      for (let number = 0; number <= 8; number += 1) {
        const desk = plain();
        const hook = { at: 0, reads: 0 };
        const { session } = bindSession(desk, { value: ANA, read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return session.value; } });
        let called = false;
        Object.assign(hook, { at: number, call: () => { called = true; if (how === 'change') session.change(BEN); else session.end(); } });
        const replay = showReplay(desk, value, { session: ANA });
        await ticks();
        assert.ok(called || number !== 1);
        assert.deepEqual([shown(desk).includes(TEXT), replay.state === 'late', desk.children.length], called ? [false, true, 0] : [true, false, 1], `read ${number}`);
        desk.remove();
      }
    });
  }
  test(`replay of ${name}: a parent that is not on the page shows nothing`, () => {
    const box = new Page('div');
    const replay = showReplay(box, value);
    assert.deepEqual([replay.errors, replay.state, box.children.length], [['parent: must be on the page'], 'refused', 0]);
  });
  test(`replay of ${name}: no action, follow-up or fetch goes out`, async () => {
    const { desk } = open();
    let calls = 0;
    const count = async () => { calls += 1; return ROWS; };
    for (const source of ['loans', 'fixed']) bindSource(desk, source, { columns: COLUMNS, key: 'id', fetch: count });
    bindFollowUp(desk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
    onAction(desk, () => { calls += 1; return null; });
    const events = [];
    for (const type of ['mu-action', 'mu-follow-up', 'mu-open', 'mu-edit', 'mu-upload', 'mu-refused']) desk.addEventListener(type, () => events.push(type));
    const { state } = showReplay(desk, value, { session: ANA });
    await ticks();
    for (const each of deep(desk).filter((node) => node.tag === 'button')) { click(each); pressFollowUp(each, { isTrusted: true }); }
    await ticks();
    assert.deepEqual([calls, events], [0, []]);
    assert.notEqual(state, 'refused');
    leave(desk);
  });
}
test('a replay takes the session of its parent only with its value', () => {
  const { desk, record } = open();
  for (const session of [undefined, BEN]) assert.equal(showReplay(desk, PAST.card, { session }).state, 'late');
  record.value = BEN;
  assert.equal(showReplay(desk, PAST.card, { session: ANA }).state, 'late');
  assert.equal(desk.children.length, 0);
  leave(desk);
});
for (const how of ['change', 'sign-out']) {
  test(`a replay shows nothing if the read of its record calls ${how}`, () => {
    const { desk, record, session } = open();
    const value = { ...PAST.card, toJSON() { ENDS[how]({ record, session }); return PAST.card; } };
    const replay = showReplay(desk, value, { session: ANA });
    assert.equal(replay.state, 'late');
    assert.equal(desk.children.length, 0);
    leave(desk);
  });
}

for (const name of ['card', 'thread']) {
  test(`replay of ${name}: a read that moves the parent shows nothing in the other session`, () => {
    let calls = 0;
    for (let number = 1; number <= 4; number += 1) {
      const desk = plain();
      const other = open(BEN).desk;
      const box = new Page('div');
      desk.append(box);
      let reads = 0;
      let called = false;
      bindSession(desk, { value: ANA, read: () => { if ((reads += 1) === number) { called = true; other.append(box); } return ANA; } });
      const { state } = showReplay(box, PAST[name], { session: ANA });
      assert.equal(box.children.length, called ? 0 : 1, `read ${number}`);
      assert.equal(state === 'late', called);
      calls += called;
      leave(desk);
      leave(other);
    }
    assert.ok(calls > 0);
  });
}
for (const how of ['a move to another session', 'a first bind', 'a removal', 'a change']) {
  test(`a replay shows nothing if the read of its record calls ${how}`, () => {
    const desk = plain();
    const other = open(BEN).desk;
    const box = new Page('div');
    desk.append(box);
    const { session } = how === 'a first bind' ? {} : bindSession(desk, { value: ANA });
    box.append = () => assert.fail('the replay comes on the page');
    const value = { ...PAST.card, toJSON() {
      if (how === 'a first bind') bindSession(desk, { value: ANA });
      else if (how === 'a removal') box.remove();
      else if (how === 'a change') session.change(BEN);
      else other.append(box);
      return PAST.card;
    } };
    assert.equal(showReplay(box, value, { session: ANA }).state, 'late');
    assert.equal(box.children.length, 0);
    leave(desk);
    leave(other);
  });
}
test('a replay shows nothing if the last read does not agree', () => {
  const desk = plain();
  let reads = 0;
  bindSession(desk, { value: ANA, read: () => ((reads += 1) === 1 ? ANA : BEN) });
  assert.equal(showReplay(desk, PAST.card, { session: ANA }).state, 'late');
  assert.equal(desk.children.length, 0);
  leave(desk);
});

test('a press and a kit event in a replay give false', async () => {
  const { desk } = open();
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', rows: ROWS });
  bindFollowUp(desk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  const source = { source: 'loans', columns: ['title', 'state'], view: { group: { column: 'state' } } };
  const node = kit.mount('table', { label: 'Loans', columns: ['Title', 'State'], source, follow_up: { followUp: 'ask', label: 'Ask' } }, { parent: desk });
  await ticks();
  const { errors, record } = take({ node });
  assert.deepEqual(errors, []);
  const replay = showReplay(desk, record, { session: ANA });
  await ticks();
  const host = desk.children.at(-1);
  const buttons = deep(host).filter((each) => each.getAttribute?.('part') === 'follow-up');
  assert.ok(buttons.length > 0);
  for (const button of buttons) assert.equal(pressFollowUp(button, { isTrusted: true }), false);
  const heard = [];
  const inner = find(host, (each) => each.tag === 'mu-table');
  inner.addEventListener('mu-open', () => heard.push('mu-open'));
  assert.equal(inner.dispatchEvent(new CustomEvent('mu-open', { bubbles: true, composed: true })), false);
  assert.deepEqual(heard, []);
  // A script event on a control that is not active changes no row, and an element that the page keeps stays read-only.
  const body = () => find(inner, (each) => each.tag === 'tbody');
  const before = shown(body());
  for (const [name, value] of [['filter', 'late'], ['group', '']]) {
    const select = part(inner, name);
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    assert.equal(shown(body()), before, name);
  }
  for (const name of ['group-toggle', 'expand']) {
    click(part(inner, name));
    assert.equal(shown(body()), before, name);
  }
  replay.remove();
  assert.equal(inner.dispatchEvent(new CustomEvent('mu-open', { bubbles: true, composed: true })), false);
  assert.deepEqual(heard, []);
  leave(desk);
});
test('a first bind before the stored rows show sends no discard of the replay', async () => {
  const desk = plain();
  const kinds = [];
  desk.addEventListener('mu-session-discard', (event) => kinds.push(event.detail.kind));
  const replay = showReplay(desk, PAST.table);
  bindSession(desk, { value: ANA });
  await ticks();
  assert.equal(replay.state, 'full');
  assert.match(shown(desk.children[0]), new RegExp(TEXT));
  assert.deepEqual(kinds, []);
  leave(desk);
});

test('a record keeps only the bound values that its content uses, and a replay shows them', async () => {
  const { desk } = open();
  const { box, region } = regionIn(desk);
  const on = valueSurface(box, { ...due('80.00', 'Loan of Ana'), other: { value: 'Hidden', label: 'Other', meaning: 'amount-due' } });
  assert.deepEqual(on.arrange(DUE_ITEM, { session: ANA }), []);
  const { errors, record } = take({ node: region });
  assert.deepEqual(errors, []);
  assert.deepEqual(record.values, [{ at: 'content.items[0]', values: due('80.00', 'Loan of Ana'), bound: { 'fact.value': ['amount-due'] } }]);
  const replay = showReplay(desk, record, { session: ANA });
  assert.equal(replay.state, 'full');
  const words = shown(desk.children.at(-1));
  for (const text of ['80.00', 'Amount due', 'Loan of Ana', 'Fee schedule']) assert.ok(words.includes(text), text);
  replay.remove();
  // A record with no values stays valid, and its replay is partial.
  const { values, ...rest } = record;
  assert.deepEqual(validateReplay(rest), []);
  const partial = showReplay(desk, rest, { session: ANA });
  assert.equal(partial.state, 'partial');
  assert.ok(shown(desk.children.at(-1)).includes('The record does not contain each bound value.'));
  partial.remove();
  const change = (call) => { const copy = structuredClone(record); call(copy.values); return validateReplay(copy).join(); };
  assert.match(change((list) => { list[0].at = 'content.items[4]'; }), /^values\[0\]\.at: no component/);
  assert.match(change((list) => { list.push(list[0]); }), /^values\[1\]\.at: .*two entries/);
  assert.match(change((list) => { list[0].values.amount_due.value = 7; }), /values\.amount_due\.value/);
  assert.match(change((list) => { list[0].values.amount_due.meaning = 'other'; }), /accepts amount-due/);
  leave(desk);
});

for (const name of ['table', 'data-grid']) {
  test(`${name}: the record has the start view with a closed group and an open row, and the replay controls are not active`, async () => {
    const { desk } = open();
    const all = [['A-1', 'One', 'open'], ['A-2', 'Two', 'late'], ['A-3', 'Three', 'open'], ['A-4', 'Four', 'late'], ['A-5', 'Five', 'open']]
      .map(([id, title, state]) => ({ id, title, fee: 77, state }));
    bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', rows: all });
    const view = { group: { column: 'state', collapsed: ['late'] }, expand: { key: 'A-3' }, page: { size: 2, index: 0 } };
    const node = kit.mount(name, { ...SOURCES[name], source: { ...SOURCES[name].source, view } }, { parent: desk });
    await ticks();
    const toggles = (root) => deep(root).filter((each) => each.getAttribute?.('part') === 'group-toggle').map((each) => each.getAttribute('aria-label') + ' ' + each.getAttribute('aria-expanded'));
    const before = toggles(node);
    const { errors, record } = take({ node });
    assert.deepEqual(errors, []);
    const [entry] = record.sources;
    assert.deepEqual(entry.rows.map((row) => row.id), ['A-1', 'A-3']);
    assert.deepEqual(entry.groups, [{ value: 'open', collapsed: false, count: 3 }]);
    assert.deepEqual([entry.total, entry.columns.map((column) => column.name)], [3, ['id', 'title', 'state']], 'no column that does not show');
    const whole = { ...view, page: { size: 25, index: 0 } };
    node.fill = kit.outer(name, { ...SOURCES[name], source: { ...SOURCES[name].source, view: whole } });
    await ticks();
    const full = take({ node }).record;
    assert.deepEqual(full.sources[0].groups, [{ value: 'open', collapsed: false, count: 3 }, { value: 'late', collapsed: true, count: 2 }]);
    assert.ok(!JSON.stringify(full).includes('Two'), 'no row of a closed group');
    for (const [value, labels] of [[record, before], [full, toggles(node)]]) {
      const replay = showReplay(desk, value, { session: ANA });
      await ticks();
      const host = desk.children.at(-1);
      assert.equal(replay.state, 'full');
      assert.deepEqual(toggles(host), labels);
      assert.ok(find(host, (each) => each.getAttribute?.('class') === 'row-details'), 'the open row');
      const controls = deep(host).filter((each) => ['group', 'group-toggle', 'expand', 'filter'].includes(each.getAttribute?.('part')));
      assert.ok(controls.length >= 5);
      assert.ok(controls.every((each) => each.disabled === true));
      replay.remove();
    }
    const change = (call) => { const copy = structuredClone(full); call(copy.sources[0]); return validateReplay(copy).join(); };
    assert.match(change((each) => { delete each.groups; }), /^sources\[0\]\.groups: /);
    assert.match(change((each) => { each.groups.pop(); each.groups[0].count = 1; }), /^sources\[0\]\.groups/);
    assert.match(change((each) => { each.groups[1].collapsed = false; }), /^sources\[0\]\.groups/);
    assert.match(change((each) => { each.groups.push(each.groups[1]); }), /^sources\[0\]\.groups/);
    assert.match(change((each) => { delete each.view.group; }), /^sources\[0\]\.groups/);
    assert.match(change((each) => { each.view.group.collapsed = []; }), /^sources\[0\]\.groups\[1\]: /);
    assert.match(change((each) => { each.rows.push({ ...each.rows[0], id: 'A-9', state: 'late' }); each.total += 1; }), /^sources\[0\]\.groups\[1\]: /);
    assert.match(change((each) => { each.groups.shift(); }), /^sources\[0\]\.groups: missing the group of a row/);
    assert.match(change((each) => { each.view.page = { size: 2, index: 0 }; }), /^sources\[0\]\.rows: more than one page/);
    leave(desk);
  });
}

// A record has only what the first screen shows.
for (const name of ['table', 'data-grid', 'card-grid', 'chart']) {
  test(`a record of a ${name} has no column, filter or open row that did not show`, async () => {
    const { desk } = open();
    bindSource(desk, 'loans', { columns: [...COLUMNS, { name: 'secret', type: 'text' }], key: 'id', rows: [['A-1', 5], ['A-2', 1], ['A-3', 9], ['A-4', 3]].map(([id, fee]) =>
      ({ id: `key-${id}`, title: `Title ${id}`, fee, state: 'open', secret: 'hidden-text' })) });
    const expands = GROUPED.includes(name);
    const shows = name === 'chart' ? ['title', 'fee'] : ['title'];
    const by = name === 'chart' ? 'secret' : 'fee';
    const view = { sort: { column: by, order: 'ascending' }, filter: [{ column: 'secret', contains: 'hidden' }, { column: 'state', equals: 'open' }],
      page: { size: 2, index: 0 }, ...(expands ? { expand: { key: 'key-A-3' } } : {}) };
    const data = SOURCES[name];
    const node = kit.mount(name, { ...data, source: { ...data.source, columns: shows, view } }, { parent: desk });
    await ticks();
    assert.notEqual(node.dataset.state, 'refused');
    const { errors, record } = take({ node });
    assert.deepEqual(errors, []);
    const [entry] = record.sources;
    assert.deepEqual(entry.columns.map((column) => column.name).sort(), [...shows, 'state', ...(expands ? ['id'] : [])].sort());
    assert.equal(entry.view.sort, undefined);
    assert.deepEqual([entry.view.filter].flat(), [{ column: 'state', equals: 'open' }]);
    assert.equal(entry.rows.length, 2);
    if (by === 'fee') assert.deepEqual(entry.rows.map((row) => row.title), ['Title A-2', 'Title A-4'], 'the order of the hidden column');
    assert.doesNotMatch(JSON.stringify(record), /hidden|key-A-3|secret/);
    const replay = showReplay(desk, record, { session: ANA });
    await ticks();
    assert.equal(replay.state, 'full');
    const words = shown(desk.children.at(-1));
    assert.ok(words.indexOf(entry.rows[0].title) < words.indexOf(entry.rows[1].title));
    leave(desk);
  });
}

// The entry of a component on six rows, and its replay. The version is the one of the fill.
const entryOf = async (name, { view, version, columns = ['title'], more = {} }) => {
  const { desk } = open();
  const all = [['A-1', 'open'], ['A-2', 'late'], ['A-3', 'open'], ['A-4', 'late'], ['A-5', 'open'], ['A-6', 'late']];
  bindSource(desk, 'loans', { columns: COLUMNS, key: 'id', rows: all.map(([id, state], index) => ({ id: `key-${id}`, title: `Title ${id}`, fee: index, state })) });
  asked(desk);
  const value = kit.outer(name, { ...SOURCES[name], ...more, columns: name === 'table' ? columns : SOURCES[name].columns, source: { ...SOURCES[name].source, columns, ...(view ? { view } : {}) } });
  const node = kit.mount(name, SOURCES[name], { parent: desk });
  node.fill = version ? { ...value, version } : value;
  await ticks();
  assert.notEqual(node.dataset.state, 'refused', shown(node));
  const details = (root) => deep(root).filter((each) => each.getAttribute?.('part') === 'expand').length;
  const { errors, record } = take({ node });
  assert.deepEqual(errors, []);
  const replay = showReplay(desk, record, { session: ANA });
  await ticks();
  assert.equal(replay.state, 'full');
  const result = { entry: record.sources[0], text: JSON.stringify(record), details: details(node), again: details(desk.children.at(-1)) };
  leave(desk);
  return result;
};
for (const name of GROUPED) {
  test(`a record of a ${name} has only the filters that a select shows`, async () => {
    const filter = [{ column: 'title', contains: 'Title A' }, { column: 'state', equals: 'open' }];
    const { entry, text } = await entryOf(name, { view: { filter } });
    assert.deepEqual([entry.view.filter].flat(), [{ column: 'state', equals: 'open' }]);
    assert.deepEqual([entry.rows.length, entry.total], [3, 3]);
    assert.doesNotMatch(text, /"contains"/);
    const alone = await entryOf(name, { view: { filter: filter[0] } });
    assert.equal(alone.entry.view.filter, undefined);
  });
  test(`a record of a ${name} has only the closed groups with a header on the first page`, async () => {
    const closed = ['Title A-1', 'Title A-5', 'Title A-6'];
    const { entry, text } = await entryOf(name, { view: { group: { column: 'title', collapsed: closed }, page: { size: 2, index: 0 } } });
    assert.deepEqual(entry.view.group.collapsed, ['Title A-1']);
    assert.doesNotMatch(text, /Title A-[56]/);
    const late = await entryOf(name, { view: { group: { column: 'title', collapsed: closed.slice(1) }, page: { size: 2, index: 0 } } });
    assert.deepEqual(late.entry.view.group, { column: 'title' });
  });
}
test('a record of a table has the hidden key only if the first screen names it', async () => {
  const keeps = async (options) => {
    const { entry, text, details, again } = await entryOf('table', options);
    assert.equal(again, details);
    assert.equal(/key-A/.test(text), entry.key === 'id');
    return [entry.key ?? null, details > 0];
  };
  assert.deepEqual(await keeps({ version: '1.1.0' }), [null, false]);
  assert.deepEqual(await keeps({ version: '1.1.0', columns: ['title', 'id'] }), ['id', false]);
  assert.deepEqual(await keeps({ version: '1.1.0', more: { follow_up: { followUp: 'ask', label: 'Ask' } } }), ['id', false]);
  assert.deepEqual(await keeps({}), ['id', true]);
});
test('a record of a data-grid has the key, because each row header shows it', async () => {
  const { entry, details, again } = await entryOf('data-grid', { version: '1.1.0' });
  assert.deepEqual([entry.key, details, again], ['id', 0, 0]);
});

test('a record of a message has the producer of the message, and the option is for a fill and a region', () => {
  const { desk } = open();
  const node = thread(desk);
  for (const producer of [null, { label: 'Loans' }]) {
    const event = snapshot('card', { title: TEXT });
    if (producer) event.metadata.mugham = { ...event.metadata.mugham, producer };
    node.push(event, { session: ANA });
    paint();
    const { errors, record } = take({ node, options: { messageId: event.messageId, producer: { label: 'Other' } } });
    assert.deepEqual([errors, record.producer ?? null], [[], producer]);
  }
  const card = kit.mount('card', { title: TEXT }, { parent: desk });
  assert.deepEqual(take({ node: card, options: { producer: { label: 'Other' } } }).record.producer, { label: 'Other' });
  leave(desk);
});

// A read of the capture changes an element and keeps its data equal.
const SWAPS = {
  'a move of a fixed card to another session': ({ other, fixed }) => other.append(fixed),
  'a different card in the region with the same data': ({ region, card }) => { card.remove(); kit.mount('card', { title: 'Loan' }, { parent: region }); },
  'a new fill with the same data': ({ card }) => { card.fill = kit.outer('card', { title: 'Loan' }); },
};
for (const [name, swap] of Object.entries(SWAPS)) {
  test(`a capture gives an error if a read makes ${name}`, () => {
    let calls = 0;
    for (let number = 1; number <= 12; number += 1) {
      const [desk, free] = [plain(), plain()];
      const other = open(BEN).desk;
      const hook = { at: 0, reads: 0 };
      bindSession(desk, { value: ANA, read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return ANA; } });
      const region = new Page('div');
      region.dataset.muRegion = 'answer';
      desk.append(region);
      const card = kit.mount('card', { title: 'Loan' }, { parent: region });
      const fixed = kit.mount('card', { title: 'Help' }, { parent: free });
      let called = false;
      Object.assign(hook, { at: number, reads: 0, call: () => { called = true; swap({ other, region, card, fixed }); } });
      const { record } = captureReplay(region, { fixed: [{ name: 'help', elements: [fixed] }] });
      assert.equal(record === null, called, `read ${number}`);
      calls += called;
      for (const each of [desk, free, other]) leave(each);
    }
    assert.ok(calls > 0);
  });
}

// Each element of a record has the session value of the target, or no session. The place of the fixed card is the second key.
const MIXES = {
  'the same root': { value: ANA, fixed: ({ desk }) => desk, good: true },
  'another root with the same value': { value: ANA, fixed: () => open(ANA).desk, good: true },
  'no session': { value: ANA, fixed: () => plain(), good: true },
  'another session': { value: ANA, fixed: () => open(BEN).desk, good: false },
  'a nearer session': { value: ANA, fixed: ({ desk }) => { const inner = new Page('div'); desk.append(inner); bindSession(inner, { value: BEN }); return inner; }, good: false },
  'a session, and the target has none': { value: null, fixed: () => open(BEN).desk, good: false },
};
for (const [name, make] of Object.entries(TARGETS)) {
  for (const [where, { value, fixed, good }] of Object.entries(MIXES)) {
    for (const away of where.includes('session') && !good ? [false, true] : [false]) {
      test(`capture of ${name} with a fixed card in ${where}${away ? ', then off the page' : ''}: ${good ? 'a record' : 'an error'}`, async () => {
        const desk = value === null ? plain() : open(value).desk;
        const target = make(desk, value ?? undefined);
        const place = fixed({ desk });
        const side = kit.mount('card', { title: 'Side of Ben' }, { parent: place });
        await ticks();
        // The card keeps its session off the page.
        if (away) side.remove();
        const options = { ...target.options, fixed: [{ name: 'side', elements: [side] }] };
        const { errors, record } = take({ ...target, options });
        assert.equal(record !== null, good, errors[0]);
        if (!good) assert.match(errors[0], /^fixed\[0\]\.fills\[0\]: the fill belongs to a different session than the target$/);
        assert.equal(JSON.stringify({ errors, record }).includes('Side of Ben'), good);
        for (const each of [desk, place]) if (each.isConnected) leave(each);
      });
    }
  }
}
test('a capture of a region gives an error if an item has its own session', () => {
  const { desk } = open();
  const { node } = TARGETS.region(desk, ANA);
  const item = kit.mount('card', { title: 'Item of Ben' });
  bindSession(item, { value: BEN });
  node.append(item);
  const { errors, record } = take({ node });
  assert.equal(record, null);
  assert.match(errors[0], /^content\.items\[1\]: the fill belongs to a different session/);
  leave(desk);
});
test('a capture gives an error if a fixed element is in a replay', () => {
  const { desk } = open();
  const { node } = TARGETS.card(desk, ANA);
  const { record } = take({ node });
  const shown = showReplay(desk, record, { session: ANA });
  assert.equal(shown.state, 'full');
  const [old] = desk.children.at(-1).shadowRoot.querySelectorAll('mu-card');
  assert.ok(old);
  const late = take({ node, options: { fixed: [{ name: 'side', elements: [old] }] } });
  assert.deepEqual([late.record, late.errors], [null, ['fixed[0].fills[0]: is in a replay']]);
  leave(desk);
});

for (const name of ['thread', 'region']) {
  test(`a capture of a ${name} that moved to another session off the page gives an error`, () => {
    const { desk } = open();
    const other = new Page('div');
    const { session } = bindSession(other, { value: BEN });
    const { box, region } = regionIn(desk);
    const node = name === 'thread' ? thread(desk) : region;
    if (name === 'thread') { say(node, TEXT); paint(); }
    else assert.deepEqual(work(box).arrange({ arrange: 'answer', items: [fill('card', { title: TEXT })] }, { session: ANA }), []);
    const messageId = node.messages?.[0].messageId;
    const capture = () => take({ node, options: messageId ? { messageId } : {} });
    assert.deepEqual(capture().errors, []);
    (name === 'thread' ? node : box).remove();
    assert.deepEqual(capture().errors, [], 'off the page with its own session');
    other.append(name === 'thread' ? node : box);
    assert.equal(capture().record, null);
    desk.append(name === 'thread' ? node : box);
    assert.deepEqual(capture().errors, [], 'again below its own session');
    session.end();
    leave(desk);
  });
}

test('a capture gives an error while the thread paints', () => {
  const { desk } = open();
  const node = thread(desk);
  const results = [];
  let messageId = null;
  node.bind = () => { if (messageId) results.push(take({ node, options: { messageId } })); return RENEW; };
  const first = snapshot('action-button', { label: 'Renew' });
  const give = (label) => {
    const event = structuredClone(first);
    event.metadata.mugham.producer = { label };
    node.push(event, { session: ANA });
    paint();
  };
  give('First');
  messageId = first.messageId;
  give('Second');
  assert.ok(results.length > 0);
  for (const { errors, record } of results) assert.deepEqual([record, errors.length], [null, 1]);
  assert.deepEqual(take({ node, options: { messageId } }).record.producer, { label: 'Second' });
  leave(desk);
});

for (const how of ['removes the replay', 'moves the replay', 'moves the parent in the same session', 'removes the parent']) {
  test(`a replay shows only in its parent if a read ${how}`, () => {
    const { record } = take({ node: kit.mount('card', { title: 'Loan' }, { parent: plain() }) });
    let calls = 0;
    for (let number = 1; number <= 8; number += 1) {
      const desk = plain();
      const [parent, next] = [new Page('section'), new Page('section')];
      desk.append(parent, next);
      const hook = { at: 0, reads: 0 };
      bindSession(desk, { value: ANA, read: () => { if ((hook.reads += 1) === hook.at) hook.call(); return ANA; } });
      const discards = [];
      desk.addEventListener('mu-session-discard', (event) => discards.push(event.detail.kind));
      let called = false;
      Object.assign(hook, { at: number, reads: 0, call: () => {
        const host = parent.childNodes[0];
        if (how.endsWith('the replay') && !host) return;
        called = true;
        if (how === 'removes the replay') host.remove();
        else if (how === 'moves the replay') next.append(host);
        else if (how === 'removes the parent') parent.remove();
        else next.append(parent);
      } });
      const { state } = showReplay(parent, record, { session: ANA });
      const shows = !called || how === 'moves the parent in the same session';
      assert.deepEqual([state, discards, parent.childNodes.length, next.childNodes.length], shows
        ? ['full', [], 1, called ? 1 : 0] : ['late', ['replay'], 0, 0], `read ${number}`);
      calls += called;
      leave(desk);
    }
    assert.ok(calls > 0);
  });
}

test('a capture of a thread describes only a screen that shows', () => {
  const { desk } = open();
  const node = thread(desk);
  const push = (event) => node.push(event, { session: ANA });
  for (const event of message()) push(event);
  const { messageId } = node.messages[0];
  const late = take({ node, options: { messageId } });
  assert.equal(late.record, null);
  assert.match(late.errors[0], /^messageId: .*does not show/);
  paint();
  assert.deepEqual(take({ node, options: { messageId } }).errors, []);
  // Another message that waits for its paint does not stop the capture of this one.
  for (const event of message('Next')) push(event);
  assert.deepEqual(take({ node, options: { messageId } }).errors, []);
  leave(desk);
});
test('a capture of a thread gives an error while a pending action holds a part', async () => {
  const { desk } = open();
  const node = thread(desk);
  node.bind = () => RENEW;
  node.perform = () => new Promise(() => {});
  const give = (label, producer) => {
    const event = { ...snapshot('action-button', { label }), messageId: 'held' };
    event.metadata = { mugham: { ...event.metadata.mugham, producer: { label: producer } } };
    node.push(event, { session: ANA });
  };
  give('Renew', 'Maker one');
  paint();
  assert.equal(node.messages[0].state, 'final');
  const held = { node, options: { messageId: 'held' } };
  assert.deepEqual(take(held).errors, []);
  click(button(find(node, (each) => each.tag === 'mu-action-button')));
  give('Other', 'Maker two');
  paint();
  assert.match(shown(node), /Maker one/);
  assert.match(take(held).errors[0], /^messageId: .*does not show/);
  leave(desk);
});

test('a registered component of the page shows as text, and the page can permit it by name', async () => {
  let made = 0;
  class Meter extends MuElement {
    static component = 'water-meter';
    connectedCallback() { made += 1; this.dispatchEvent(new CustomEvent('meter-refresh', { bubbles: true, composed: true })); super.connectedCallback?.(); }
    state() { return 'default'; }
    render({ label }) { return [document.createTextNode(label)]; }
  }
  register({ name: 'water-meter', description: 'A meter label.', version: '1.0.0', data: { label: { type: 'text', size: 'line', required: true } } }, Meter);
  const { desk } = open();
  const heard = [];
  desk.addEventListener('meter-refresh', () => heard.push('refresh'));
  const node = kit.mount('water-meter', { label: TEXT }, { parent: desk });
  const { errors, record } = take({ node });
  assert.deepEqual(errors, []);
  const before = [made, heard.length];
  const replay = showReplay(desk, record, { session: ANA });
  assert.equal(replay.state, 'partial');
  assert.match(shown(desk.children.at(-1)), new RegExp(TEXT));
  assert.deepEqual([made, heard.length], before);
  assert.equal(showReplay(desk, record, { session: ANA, components: ['water-meter'] }).state, 'full');
  assert.equal(made, before[0] + 1);
  leave(desk);
  // The code of a permitted component can bind the first session when it connects.
  const place = plain();
  place.addEventListener('meter-refresh', () => bindSession(place, { value: ANA }), { once: true });
  assert.equal(showReplay(place, record, { components: ['water-meter'] }).state, 'late');
  assert.equal(place.children.length, 0);
  leave(place);
});

// Random orders of the same few calls, with a fixed seed. The expected result comes from docs/contracts/session.md, and
// the model reads no state of the kit. Each content and each action has the name of the period of its session: the time
// from a bind, a change or an end to the next one. Content from a time with no session belongs to the first session that
// governs its owner on the page. A session can have a shared record, and the record can be of another tab. After each step:
// - an element on the page shows only content of the present period of its nearest session, or content of no session.
//   Fixed rows can also have the present period of an outer session;
// - a queue sends an action only in the period of the action. A root on the page must be below that session. A root off
//   the page can send while the session of the action has the same period. An onAction handler has the same rule;
// - after a sign-out, the kit calls no fetch;
// - while the shared record does not agree, no new message and no new item shows, and no fetch or action goes out. The read
//   of the record can also change the session of this tab;
// - an action that shows as canceled does not go out after that, and one action never goes out with two keys.
// - a capture gives only content of the present period of its target, and nothing while the shared record does not agree;
// - a replay is content of the place where the page showed it, with the same rules as a message.
// - the follow-up and the capture of a fill work in the first session that governs its element, until that session changes or
//   ends or the element moves to another session.
// In a capture and in a replay, a read can move the target. A read can also cancel or clear the actions of the queue, or change or end an outer session, one time at a later call.
// Content that the kit must show is also checked, so a kit that shows nothing does not pass.
const SEED = Number(process.env.MUGHAM_SEED ?? 314);
const SEQUENCES = Number(process.env.MUGHAM_SEQUENCES ?? 1500);
const OFFSET = Number(process.env.MUGHAM_OFFSET ?? 0);
const STEPS = 20;
const random = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const tick = async () => { await new Promise((done) => setImmediate(done)); paint(); await new Promise((done) => setImmediate(done)); };
const named = (node) => [...shown(node).matchAll(/\bof-(\w+)/g)].map((match) => match[1]);

async function sequence(seed, seen) {
  const next = random(seed);
  const pick = (list) => list[Math.floor(next() * list.length)];
  const viewRandom = random(seed + 1);
  const steps = [];
  const faults = [];
  const gates = [];
  let periods = 0;
  sent = [];
  const top = new Page('div');
  body.append(top);
  // free never has a session. inner is below first, so it can get a nearer session. nook is in shelf, which the page
  // moves with its fixed rows.
  const [free, first, second, inner] = ['free', 'first', 'second', 'inner'].map((name) => Object.assign(new Page('div'), { name }));
  first.append(inner);
  top.append(free, first, second);
  const places = [free, first, second, inner];
  const [shelf, nook] = ['shelf', 'nook'].map((name) => Object.assign(new Page('div'), { name }));
  shelf.append(nook);
  first.append(shelf);
  // The model of the sessions: { session, value, period, stale } of each bound place.
  const bound = new Map();
  const above = (node) => { const all = []; for (let at = node; at; at = at.parentNode ?? at.host) if (bound.has(at)) all.push(bound.get(at)); return all; };
  const owners = {};
  const before = new Map();
  // The period of new content of node: the nearest session, or the last one of an owner off the page.
  const governs = (node) => above(node)[0] ?? (node.isConnected ? null : before.get(node));
  const period = (node) => governs(node)?.period ?? 'none';
  // The name of new content of node. Content of no session gets a name of its own, and later the period of the first session.
  const made = new Map();
  const label = (node, name = period(node)) => {
    if (name !== 'none') return name;
    made.set(`n${made.size}`, { node, period: 'none' });
    return `n${made.size - 1}`;
  };
  const of = (name) => made.get(name)?.period ?? name;
  const NEVER = 'stale';
  // The actions of the two roots: the number of the action of each element, the keys that went out, and the canceled ones.
  const numbers = new Map();
  const keys = new Map();
  const canceled = new Set();
  let ending = false;
  // A third of the pages have mostly actions, below a session with a shared record that comes and goes. A tenth have mostly
  // fixed rows of an outer session, in a table below a nearer session with a shared record.
  const kind = next();
  const acts = kind < 0.33;
  const nests = kind > 0.9;
  const actionIn = (parent, loan) => {
    for (const node of [...parent.childNodes]) { node.action = null; node.remove(); }
    const item = `a${numbers.size}`;
    const node = kit.mount('action-button', { label: 'Renew' }, { parent, action: { ...RENEW, arguments: { loan, item } } });
    numbers.set(node, item);
    return { node, item };
  };
  // An action goes out. Gives true if its receipt comes back. Only the first try can lose its receipt.
  const goes = ({ key: id, arguments: { item } }) => {
    if (canceled.has(item)) faults.push(`the canceled action ${item} went out`);
    const all = keys.get(item) ?? new Set();
    const again = all.size > 0;
    keys.set(item, all.add(id));
    if (all.size > 1) faults.push(`the action ${item} went out with two keys`);
    return again || ending || next() < 0.5;
  };
  const buttons = () => [...owners.press.childNodes, ...owners.queue.childNodes].filter((node) => node.isConnected);
  const WAITING = ['No receipt came back.', 'The action was not sent.', 'Waiting for a connection.'];

  for (const place of places) {
    for (const [source, owner] of [['loans', 'rows'], ['grid_loans', 'grid']]) {
      bindSource(place, source, { columns: COLUMNS, key: 'id', fetch: async () => {
        const now = above(place)[0];
        if (now && now.value === null) faults.push(`a fetch at ${place.name} after a sign-out`);
        if (now?.stale) faults.push(`a fetch at ${place.name} with a stale record`);
        const mark = label(owners[owner], period(place));
        if ((owner === 'rows' ? next() : viewRandom()) < 0.5) { const { wait, open: give } = gate(); gates.push(give); await wait; }
        return ROWS.map((row, index) => ({ ...row, title: `Row ${index} of-${mark}` }));
      } });
    }
  }
  owners.talk = thread(first);
  owners.field = kit.mount('field', note.data, { parent: second });
  const view = { group: { column: 'state' } };
  owners.rows = kit.mount('table', groupedData('table', view));
  pick(places).append(owners.rows);
  const gridData = groupedData('data-grid', view);
  owners.grid = kit.mount('data-grid', { ...gridData, source: { ...gridData.source, source: 'grid_loans' } });
  places[0].append(owners.grid);
  const FIXED = { ...SOURCES.table, source: { source: 'fixed', columns: ['title'] } };
  owners.fixed = kit.mount('table', FIXED, { parent: free });
  const kept = kit.mount('table', FIXED, { parent: nook });
  owners.shelf = shelf;
  let filled = false;
  const { box, region } = regionIn(first);
  owners.box = box;
  const talk = thread(region);
  let on = work(box);
  // The name of the bound values of the surface, or null. sure is false if the kit can refuse them: after a
  // change with the region off the page or in no session, for example.
  let given = null;
  let sure = true;
  owners.press = new Page('div');
  first.append(owners.press);
  onAction(owners.press, (tool, { loan }, id, request) => {
    const now = governs(owners.press);
    if (now?.stale) faults.push(`the handler got an action of ${loan} with a stale record`);
    if (![now?.period ?? 'none', 'none'].includes(of(loan))) faults.push(`the handler got an action of ${loan}`);
    seen.calls += 1;
    return goes(request) ? { id, ok: true, message: `Receipt of-${loan}` } : null;
  });
  owners.queue = new Page('div');
  first.append(owners.queue);
  owners.past = new Page('div');
  pick(places).append(owners.past);
  // The card is a fill of the page, so a change does not clear it. Its capture and its follow-up are checked. live is true
  // while the kit must permit them. aside is never on the page, so the card can get its fill before a connect.
  const aside = new Page('div');
  for (const root of [top, aside]) bindFollowUp(root, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  const card = kit.mount('card', { title: 'Page' }, { parent: pick([...places, aside]) });
  let cardName;
  let live;
  const fillCard = () => {
    cardName = label(card);
    live = true;
    card.fill = kit.outer('card', { title: `Page of-${cardName}`, follow_up: { followUp: 'ask', label: 'Ask' } });
  };
  fillCard();
  // The page also has a card in the thread. corner is the node above it, and it can get a nearer session.
  const corner = Object.assign(new Page('div'), { name: 'corner' });
  owners.talk.shadowRoot.append(corner);
  bindFollowUp(owners.talk, 'ask', { label: 'Ask', template: 'Tell me about {title}.' });
  const nearCard = kit.mount('card', { title: 'Page' }, { parent: corner });
  const replies = () => deep(owners.talk).filter((each) => each.tag === 'li' && each.getAttribute('class')?.includes('follow-up')).length;
  // The content of the thread, with no content of the page in it.
  const content = (node) => (node === owners.talk ? node.shadowRoot.childNodes.filter((each) => each !== corner).flatMap(named) : named(node));
  const ready = () => { const now = governs(card); return live && card.isConnected && !now?.stale && now?.value !== null; };
  // The next read of the session of node moves a node one time.
  const slip = (node, moves) => {
    const each = above(node)[0];
    if (!each?.shared || each.later || next() < 0.3) return () => false;
    let done = false;
    const later = { calls: Math.floor(next() * 3), call: () => { done = true; pick(places).append(moves); seen.slips += 1; } };
    each.later = later;
    return () => { if (each.later === later) each.later = null; return done; };
  };
  let records = ['card', 'table', 'thread'].map((name) => JSON.stringify(PAST[name]).replaceAll(TEXT, 'Past of-first'));
  const network = Object.assign(new EventTarget(), { online: false });
  let queue = null;
  let queueOf = null;
  // The action that the queue must send at the next connection: no session and no place changed after the queue opened.
  let steady = false;
  let waits = null;
  const homes = new Map();

  const values = () => [...bound.values()].map((each) => each.value).filter(Boolean);
  const old = ['old#0'];
  const turn = (each) => {
    if (each.value) old.push(each.value);
    if (!region.isConnected || of(given) === 'none') sure = false;
    steady = false;
    waits = null;
    each.stale = false;
    each.value = each.period = `p${periods += 1}`;
    if (of(cardName) === 'none') live = false;
    each.session.change(each.value);
  };
  const finish = (each) => {
    old.push(each.value);
    if (!region.isConnected || of(given) === 'none') sure = false;
    steady = false;
    waits = null;
    each.stale = false;
    each.value = null;
    each.period = `p${periods += 1}`;
    if (of(cardName) === 'none') live = false;
    each.session.end();
  };
  const ops = {
    bind() {
      const place = (acts || nests) && !bound.size ? first : nests && !bound.has(nook) ? nook : pick([first, second, inner, nook, corner].filter((each) => !bound.has(each)));
      if (!place) return null;
      const name = `p${periods += 1}`;
      const each = { name: place.name, value: name, period: name, stale: false, shared: acts || nests || next() < 0.5 };
      bound.set(place, each);
      ({ session: each.session } = bindSession(place, { value: name,
        ...(each.shared ? { read: () => {
          const { later } = each;
          if (later && (later.calls -= 1) < 0) { each.later = null; later.call(); }
          if (each.stale === 'throws') throw new Error('no store');
          if (each.stale === 'turns') { turn(each); seen.turns += 1; }
          return each.stale ? 'other#1' : each.value;
        } } : {}) }));
      return place.name;
    },
    change() {
      if (!bound.size) return null;
      const [place, each] = pick([...bound]);
      turn(each);
      return place.name;
    },
    end() {
      if (!bound.size) return null;
      const [place, each] = pick([...bound]);
      if (each.value === null) return null;
      finish(each);
      return place.name;
    },
    // The read of the session of the queue cancels or clears its actions.
    withdraw() {
      const each = above(owners.queue)[0];
      if (!each?.shared || !queue) return null;
      const how = pick(['cancel', 'cancel', 'cancel', 'clear']);
      const call = () => {
        waits = null;
        if (how === 'clear') { queue.clear().then((total) => { if (total) seen.withdrawn += 1; }); return; }
        const items = queue.entries.filter(({ key }) => queue.cancel(key)).map((entry) => entry.arguments.item);
        for (const item of items) canceled.add(item);
        if (items.length) seen.withdrawn += 1;
        else each.later = { calls: 0, call };
      };
      each.later = { calls: Math.floor(next() * 2), call };
      return how;
    },
    // The read of a nearer session changes or ends the outer session, and gives its own value.
    outer() {
      const place = pick([...bound].filter(([each, { shared }]) => shared && above(each).length > 1).map(([each]) => each));
      if (!place) return null;
      const [each, far] = above(place);
      const how = pick(['change', 'end']);
      each.later = { calls: Math.floor(next() * 4), call: () => {
        if (above(place)[1] !== far || far.value === null) return;
        if (how === 'change') turn(far);
        else finish(far);
        seen.outer += 1;
      } };
      return `${how} from ${place.name}`;
    },
    // Another tab changes the shared record, or the read of the record fails or changes the session. It can also agree again.
    record() {
      const all = [...bound].filter(([, each]) => each.shared);
      if (!all.length) return null;
      const [place, each] = pick(all);
      each.stale = each.stale ? false : pick(['other', 'throws', 'turns']);
      if (each.stale) sure = false;
      return `${place.name} ${each.stale || 'agrees'}`;
    },
    move() {
      const [name, node] = pick(Object.entries(owners));
      // A place off the page is a rare place, so it comes first.
      const place = places.find((each) => !each.isConnected && next() < 0.5) ?? pick(places);
      place.append(node);
      return `${name} to ${place.name}`;
    },
    detach() {
      const [name, node] = pick([...Object.entries(owners), ['first', first], ['second', second], ['second', second]]);
      if (!node.parentNode) return null;
      homes.set(node, node.parentNode);
      node.remove();
      return name;
    },
    attach() {
      const away = [...Object.values(owners), first, second].filter((node) => !node.parentNode);
      if (!away.length) return null;
      const node = pick(away);
      homes.get(node).append(node);
      return node.name ?? Object.keys(owners).find((name) => owners[name] === node);
    },
    push() {
      const node = pick([owners.talk, owners.talk, talk]);
      const value = next() < 0.8 ? period(node) : pick([...old, ...values()]);
      // With no session, the content has no period. A value that the page gives does not count then.
      const name = governs(node)?.stale ? NEVER : label(node, period(node) === 'none' ? 'none' : value);
      for (const event of message(`Text of-${name}`)) node.push(event, { session: value });
      const now = above(node)[0];
      if (node.isConnected && (!now || (now.value === value && !now.stale))) {
        paint();
        if (!named(node).includes(name)) faults.push(`the thread does not show its message of ${name}`);
        else seen.messages += 1;
      }
      return `${node === talk ? 'default thread' : 'talk'} ${value}`;
    },
    read() {
      const node = pick([owners.talk, talk]);
      const name = label(node);
      const { wait, open: give } = gate();
      gates.push(give);
      node.read((async function* source() { await wait; yield* message(`Stream of-${name}`); })());
      return `${node === talk ? 'default thread' : 'talk'} ${name}`;
    },
    arrange() {
      const value = next() < 0.8 ? period(region) : pick([...old, ...values()]);
      const name = governs(region)?.stale ? NEVER : label(region, period(region) === 'none' ? 'none' : value);
      const facts = given === null ? {} : { facts: [fill('fact', { value: { bind: 'amount_due' } })] };
      const errors = on.arrange({ arrange: 'answer', items: [fill('card', { title: `Card of-${name}`, ...facts })] }, { session: value });
      const now = above(region)[0];
      if (region.isConnected && (!now || (now.value === value && !now.stale))) {
        const can = given === null || (sure && of(given) === (now?.period ?? 'none'));
        if (errors.length && can) faults.push(`arrange refused a fill of ${name}: ${errors[0]}`);
        if (!errors.length) seen[given === null ? 'items' : 'values'] += 1;
      }
      return `${value} ${errors.length ? 'refused' : 'done'}`;
    },
    surface() {
      given = next() < 0.6 ? label(region) : null;
      sure = true;
      on = given === null ? work(box) : valueSurface(box, due('80.00', `loan of-${given}`));
      return given === null ? '' : `values ${given}`;
    },
    fixed() {
      const place = pick([first, second, shelf]);
      if (place === shelf) filled = true;
      const name = label(place);
      const { errors } = bindSource(place, 'fixed', { columns: COLUMNS, key: 'id', rows: [{ ...ROWS[0], title: `Fixed of-${name}` }] });
      for (const node of [owners.fixed, kept]) node.fill = kit.outer('table', FIXED);
      return `${place.name} ${name} ${errors.length ? 'refused' : 'done'}`;
    },
    page() {
      if (next() < 0.5) { const place = pick([...places, aside]); place.append(card); return `card to ${place.name ?? 'aside'}`; }
      fillCard();
      return `card ${cardName}`;
    },
    // A press on the card in the thread. The read of its session can move the thread, and a listener can change the session.
    reply() {
      if (!nearCard.isConnected) return null;
      const fresh = !part(nearCard, 'follow-up') || next() < 0.6;
      // The read can change the session during the fill or the press, so look at the state before them.
      const now = above(nearCard)[0];
      const must = fresh && !now?.stale && now?.value !== null;
      if (fresh) nearCard.fill = kit.outer('card', { title: `Reply of-${label(nearCard)}`, follow_up: { followUp: 'ask', label: 'Ask' } });
      const same = now === above(owners.talk)[0];
      const far = above(owners.talk)[0];
      let turned = false;
      const listen = () => { turned = true; turn(far); };
      if (far && far.value !== null && next() < 0.3) corner.addEventListener('mu-follow-up', listen);
      const moved = slip(nearCard, owners.talk);
      const count = replies();
      const went = pressFollowUp(part(nearCard, 'follow-up'), { isTrusted: true });
      corner.removeEventListener('mu-follow-up', listen);
      const took = replies() - count;
      // The message is content of the thread, so the first session of the thread takes it.
      for (const name of took > 0 ? named(nearCard) : []) if (of(name) === 'none' && made.has(name)) made.get(name).node = owners.talk;
      const slipped = moved();
      if (slipped || turned) {
        // A move in the same session changes nothing. A thread off the page keeps its session.
        if (took > 0 && (turned || !same || governs(owners.talk) !== far)) faults.push('the thread took a follow-up of a session that changed');
        seen.late += 1;
        return slipped ? 'slipped' : 'turned';
      }
      if (took > 0 && !same) faults.push('the thread took a follow-up of another session');
      if (must) {
        if (!went) faults.push('the follow-up in the thread did not go out');
        if (same && took !== 1) faults.push('the thread did not take its follow-up');
        seen[same ? 'replies' : 'others'] += 1;
      }
      return `${now?.name ?? 'none'} ${took}`;
    },
    ask() {
      if (!card.isConnected) return null;
      const must = ready();
      const went = pressFollowUp(part(card, 'follow-up'), { isTrusted: true });
      const now = governs(card);
      if (went && (of(cardName) !== period(card) || now?.stale || now?.value === null)) faults.push(`the follow-up of ${cardName} went out`);
      if (must && !went) faults.push(`the follow-up of ${cardName} did not go out`);
      if (went) seen.asks += 1;
      return `${cardName} ${went}`;
    },
    capture() {
      let [name, node] = pick(Object.entries({ card, card2: card, region, talk: owners.talk, talk2: talk, rows: owners.rows, fixed: owners.fixed, kept }));
      const messageId = node.messages?.at(-1)?.messageId;
      const must = node === card && ready() && !above(card)[0]?.later;
      const moved = slip(node, { region: box, talk2: box, kept: shelf }[name] ?? node);
      const { record, errors } = captureReplay(node, { versions: { loans: 'v1', fixed: 'v1' }, ...(messageId ? { messageId } : {}) });
      const slipped = moved();
      if (slipped) name = `${name} slipped`;
      check();
      if (must && !slipped && !record) faults.push(`no record of the card ${cardName}: ${errors[0]}`);
      if (!record) return `${name} ${errors[0]}`;
      const all = above(node);
      const now = governs(node);
      // Off the page, fixed rows stay rows of an outer session while its period is present.
      const far = node === owners.fixed || node === kept ? (node.isConnected ? all : [...bound.values()]) : [];
      const can = ['none', ...[now, ...far].map((each) => each?.period)];
      const words = JSON.stringify(record);
      const wrong = [...words.matchAll(/\bof-(\w+)/g)].map((match) => match[1]).find((each) => !can.includes(of(each)));
      if (wrong) faults.push(`the record of ${name} has content of ${wrong}, and the session is ${now?.period ?? 'none'}`);
      if (now?.stale || now?.value === null) faults.push(`a record of ${name} in a session that is not current`);
      if (words.includes(' of-')) { records = [...records.slice(-5), words]; seen.captures += 1; }
      return `${name} done`;
    },
    replay() {
      const node = owners.past;
      const value = next() < 0.8 ? period(node) : pick([...old, ...values()]);
      const name = governs(node)?.stale ? NEVER : label(node, period(node) === 'none' ? 'none' : value);
      const before = node.childNodes.length;
      const moved = slip(node, node);
      const { state } = showReplay(node, JSON.parse(pick(records).replace(/\bof-\w+/g, `of-${name}`)), { session: value });
      const now = above(node)[0];
      if (moved()) return `${name} slipped ${state}`;
      if (!node.isConnected) {
        if (state !== 'refused' || node.childNodes.length > before) faults.push('a replay off the page shows');
      } else if (!now || (now.value === value && !now.stale)) {
        if (!['full', 'partial'].includes(state)) faults.push(`the replay of ${name} is ${state}`);
        else seen.replays += 1;
      }
      return `${name} ${state}`;
    },
    press() {
      if (!owners.press.isConnected) return null;
      const name = label(owners.press);
      click(button(actionIn(owners.press, name).node));
      return name;
    },
    // A person cancels or tries again, or presses the main button if the element shows no cancel.
    async exit() {
      const node = pick(buttons().filter((each) => WAITING.some((text) => shown(each).includes(text))));
      if (!node) return null;
      const name = pick(['cancel', 'retry', 'retry', 'main'].filter((each) => (each === 'main' ? !part(node, 'cancel') : part(node, each))));
      // The element can still show a retry after the page canceled the action. The retry of a person is then a new order.
      if (name === 'retry') canceled.delete(numbers.get(node));
      click(name === 'main' ? button(node) : part(node, name));
      await tick();
      seen[name] += 1;
      return `${name} ${numbers.get(node)}`;
    },
    type() {
      if (!owners.field.isConnected) return null;
      type(control(owners.field), `Typed of-${label(owners.field)}`);
      return period(owners.field);
    },
    async act() {
      const root = owners.queue;
      if (!root.isConnected) return null;
      if (queueOf !== period(root)) {
        queue = await openQueue({ store: memoryStore(), principal: 'reader', events: network, online: () => network.online,
          send: async (request) => {
            const { loan } = request.arguments;
            const now = above(root)[0];
            const can = now || root.isConnected ? [now?.period] : [...bound.values()].map((each) => each.period);
            if (of(loan) !== 'none' && !can.includes(of(loan))) faults.push(`the queue sent the action of ${loan} in ${now?.period ?? 'no session'}`);
            if ([...bound.values()].some((each) => each.stale && each.period === of(loan))) faults.push(`the queue sent the action of ${loan} with a stale record`);
            if (request.arguments.item === waits) waits = null;
            seen.sends += 1;
            return goes(request) ? { id: request.id, key: request.key, ok: true, message: `Receipt of-${loan}` } : null;
          } });
        // The read of a shared record can change the session while the queue opens.
        queueOf = period(root);
        steady = true;
        queueActions(root, queue);
      }
      const name = period(root);
      const { node, item } = actionIn(root, label(root));
      const now = above(root)[0];
      if (steady && !now?.stale && now?.value !== null) waits = item;
      click(button(node));
      await tick();
      if (!acts && next() < 0.5) { node.action = null; node.remove(); }
      return name;
    },
    network() {
      network.online = !network.online;
      network.dispatchEvent(new Event(network.online ? 'online' : 'offline'));
      return network.online ? 'online' : 'offline';
    },
    deliver() { for (const give of gates.splice(0)) give(); return ''; },
  };
  const check = () => {
    for (const node of buttons()) {
      if (!shown(node).includes('Canceled.')) continue;
      canceled.add(numbers.get(node));
      if (waits === numbers.get(node)) waits = null;
    }
    // The kit sees a queue root with no kit element in it only at the bind of its session.
    const seen = (node) => node.isConnected && (node !== owners.queue || node.childNodes.length || steps.at(-1) === `bind ${above(node)[0]?.name}`);
    for (const each of made.values()) if (each.period === 'none' && seen(each.node)) each.period = period(each.node);
    // A move of the region to another session ends the values, also if the region comes back.
    if (given !== null && region.isConnected && of(given) !== period(region)) sure = false;
    if (card.isConnected) {
      before.set(card, above(card)[0] ?? null);
      if (of(cardName) !== period(card)) live = false;
    } else if (of(cardName) === 'none' && above(card).length) live = false; // The session of a root off the page also takes the fill.
    for (const [name, node] of Object.entries({ ...owners, talk2: talk, kept })) {
      // The shelf is a page node, so the kit knows its session only after the page bound rows on it.
      if (node === shelf) { if (node.isConnected && filled) before.set(node, above(node)[0] ?? null); continue; }
      if (!node.isConnected) continue;
      const all = above(node);
      before.set(node, all[0] ?? null);
      if (node === box) before.set(region, all[0] ?? null);
      const can = ['none', ...(node === owners.fixed || node === kept ? all : all.slice(0, 1)).map((each) => each.period)];
      const wrong = content(node).find((each) => !can.includes(of(each)));
      if (wrong) faults.push(`${name} shows content of ${wrong}, and the session is ${all[0]?.period ?? 'none'}`);
    }
  };
  const viewStep = () => {
    const [node, name] = viewRandom() < 0.5 ? [owners.rows, 'table'] : [owners.grid, 'data-grid'];
    const select = part(node, 'group');
    if (!select?.isConnected) return;
    const toggle = (partName, open) => parts(node, partName).find((item) => item.getAttribute('aria-expanded') === String(open));
    const calls = [
      ['group', select, () => pickGroup(select, select.value === 'title' ? 'state' : 'title')],
      ['remove group', select.value && select, () => pickGroup(select, '')],
      ['close group', toggle('group-toggle', true), click], ['open group', toggle('group-toggle', false), click],
      ['open row', toggle('expand', false), click], ['close row', toggle('expand', true), click],
    ];
    const possible = calls.filter(([, control]) => control);
    const [action, control, press] = possible[Math.floor(viewRandom() * possible.length)];
    const stale = governs(node)?.stale;
    press(control);
    steps.push(`${name} ${action}`);
    seen[`${name} ${action}`] += 1;
    if (stale && part(node, 'group')) faults.push(`${name} shows rows after ${action} with a stale record`);
  };
  // These calls make or move content, so they come more often.
  const names = acts ? ['act', 'press', 'exit', 'exit', 'exit', 'record', 'record', 'record', 'withdraw', 'withdraw', 'withdraw', 'withdraw', 'network', 'network', 'arrange', 'change']
    : nests ? ['fixed', 'fixed', 'outer', 'outer', 'change', 'bind', 'record', 'capture', 'capture']
    : [...Object.keys(ops), 'push', 'push', 'arrange', 'move', 'move', 'detach', 'attach', 'act', 'capture', 'capture', 'replay', 'ask', 'page', 'reply', 'reply'];
  // Half of the pages give values or rows before the first bind.
  const start = [...(next() < 0.5 ? [pick(['surface', 'fixed'])] : []), 'bind', 'bind'];
  for (let step = 0; step < STEPS && !faults.length; step += 1) {
    const name = start[step] ?? pick(names);
    const words = await ops[name]();
    if (words === null) continue;
    if (['bind', 'change', 'end', 'move', 'detach', 'attach'].includes(name)) { steady = false; waits = null; }
    steps.push(`${name} ${words}`.trim());
    check();
    if (next() < 0.5) { await tick(); steps.push('frames'); check(); }
    if (viewRandom() < 0.75) { viewStep(); check(); }
  }
  if (!faults.length) {
    for (const node of [first, second, ...Object.values(owners)]) if (!node.parentNode) homes.get(node).append(node);
    check();
    ops.deliver();
    ending = true;
    // Half of the pages end with a shared record that agrees.
    if (next() < 0.5) for (const each of bound.values()) each.stale = false;
    if (network.online) ops.network();
    ops.network();
    for (let turn = 0; turn < 3; turn += 1) await tick();
    steps.push('attach all, deliver, online, frames');
    check();
    if (waits !== null && !governs(owners.queue)?.stale) faults.push(`the queue did not send the action of ${waits}`);
  }
  for (const { session } of bound.values()) session.end();
  leave(top);
  return faults.length ? `seed ${seed}: ${faults[0]}\n  ${steps.join('\n  ')}` : null;
}

test(`${SEQUENCES} random sequences from the seed ${SEED} show and send nothing of an old session`, async () => {
  const seen = { messages: 0, items: 0, values: 0, calls: 0, sends: 0, turns: 0, withdrawn: 0, outer: 0, captures: 0, replays: 0, slips: 0, asks: 0, replies: 0, others: 0, late: 0, cancel: 0, retry: 0, main: 0 };
  for (const name of GROUPED) for (const action of ['group', 'remove group', 'close group', 'open group', 'open row', 'close row']) {
    seen[`${name} ${action}`] = 0;
  }
  const found = [];
  // Each change reads each owner that is not collected, so collect the pages of the earlier sequences.
  setFlagsFromString('--expose-gc');
  const collect = runInNewContext('gc');
  for (let index = 0; index < SEQUENCES; index += 1) {
    const seed = SEED * 100000 + OFFSET + index;
    const fault = await sequence(seed, seen).catch((error) => `seed ${seed}: ${error}`);
    if (fault) found.push(fault);
    // A weak reference holds its node until the end of the task that read it.
    if (index % 20 === 19) { await tick(); collect(); await tick(); }
  }
  assert.equal(found.length, 0, `${found.length} sequences fail. The shortest one:\n${found.sort((a, b) => a.split('\n').length - b.split('\n').length)[0]}`);
  for (const [name, total] of Object.entries(seen)) assert.ok(total > SEQUENCES / 20, `only ${total} ${name}`);
});
