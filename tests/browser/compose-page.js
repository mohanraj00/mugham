// The page side of tests/browser/compose.mjs: surface.compose on a blank page. Expected results come from
// docs/contracts/tree.md, "Compose". Each function gives plain data, and the check compares it. The data is synthetic.
import { define } from '../../src/components/index.js';
import { bindFollowUp, bindSession, bindSource, captureReplay, fill, onAction, surface, validateCompose } from '../../src/kit.js';
import { showReplay } from '../../src/replay/show.js';

define();

const ACTOR = { type: 'agent', id: 'desk-helper', name: 'Desk helper' };
const PARTS = ['stack', 'grid', 'tabs', 'card', 'action-button'];
const codes = (errors) => errors.map(({ code }) => code);
const texts = (errors) => errors.map(({ message }) => message);
const node = (component, data, children) => ({ ...fill(component, data), ...(children ? { children } : {}) });
const card = (title, more) => node('card', { title, ...more });
const stack = (...children) => node('stack', { label: 'Answer' }, children);
const pay = () => ({ ...node('action-button', { label: 'Pay now' }), action: 'pay-now' });
const tree = (root, compose = 'answer') => ({ compose, root });

function page(markup = '<section data-mu-region="answer"><p>Fallback</p></section><section data-mu-fixed="sources"><h2>Sources</h2><p>Ledger</p></section>') {
  const root = document.createElement('div');
  root.innerHTML = markup;
  document.querySelector('main').append(root);
  return { root, area: root.querySelector('[data-mu-region]'), fixed: root.querySelector('[data-mu-fixed]') };
}

const declaration = (more) => ({
  compose: [{ name: 'answer', allow: PARTS, children: { stack: PARTS, grid: PARTS, tabs: PARTS }, max_depth: 6, max_nodes: 60 }],
  fixed: ['sources'], actions: { 'pay-now': { tool: 'loans.pay', label: 'Pay now' } }, actor: ACTOR, ...more });

// Each conformance case through the check with no page and through the surface. After a refusal, the fixed region has
// the same nodes and the same text, and the area keeps its earlier content.
export function cases({ surface: declared, cases: list }) {
  return list.map(({ name, compose, errorCodes }) => {
    const { root, area, fixed } = page('<section data-mu-region="answer"><p>Fallback</p></section><section data-mu-region="side"></section>'
      + '<section data-mu-region="note"></section><section data-mu-fixed="sources"><h2>Sources</h2><p>Ledger</p></section>');
    bindSource(root, 'payments', { rows: [{ due: '2026-12-01', amount: 40, status: 'open', payer: 'a' }],
      columns: [{ name: 'due', type: 'date' }, { name: 'amount', type: 'number' }, { name: 'status', type: 'text' }, { name: 'payer', type: 'text' }] });
    const desk = surface(root, declared);
    const first = desk.compose(tree(card('First')));
    const shown = [...area.childNodes];
    const before = [fixed, ...fixed.querySelectorAll('*')];
    const words = fixed.textContent;
    const found = desk.compose(compose);
    const after = [...root.querySelectorAll('[data-mu-fixed]')].flatMap((each) => [each, ...each.querySelectorAll('*')]);
    const same = (left, right) => left.length === right.length && left.every((each, index) => each === right[index]);
    const result = { name, first: first.length, expected: errorCodes, page: codes(found), noPage: codes(validateCompose(compose, declared)),
      fixed: same(before, after) && fixed.textContent === words && fixed.parentNode === root,
      area: errorCodes.length ? same(shown, [...area.childNodes]) : true,
      refused: [...root.querySelectorAll('*')].filter((each) => each.dataset.state === 'refused').map((each) => each.localName) };
    root.remove();
    return result;
  });
}

// The replay of a composed tree (mohanraj00/mugham#330). Expected results come from docs/contracts/replay.md.
const pause = (time = 60) => new Promise((done) => setTimeout(done, time));
const everything = (root) => [...root.querySelectorAll('*')].flatMap((each) => [each, ...(each.shadowRoot ? everything(each.shadowRoot) : [])]);
const inside = (host, selector) => everything(host.shadowRoot).filter((each) => each.matches(selector));
// The text of a replay in its order. The children of an element come after the text of its shadow root.
const wordsOf = (at) => [...at.childNodes].map((each) => (each.nodeType === 3 ? each.data
  : each.localName === 'style' ? '' : `${each.shadowRoot ? wordsOf(each.shadowRoot) : ''} ${wordsOf(each)}`)).join(' ').replace(/\s+/g, ' ').trim();
const views = (more, ...children) => node('tabs', { label: 'Views', tabs: [{ name: 'one', label: 'First view' }, { name: 'two', label: 'Second view' }], ...more }, children);
const rowsOf = (count) => Array.from({ length: count }, (_, index) => ({ due: `2026-12-0${index + 1}`, amount: 40 + index }));
const COLUMNS = [{ name: 'due', type: 'date' }, { name: 'amount', type: 'number' }];
const payments = (label, page = { size: 2, index: 0 }) => node('table', { label, columns: ['Due', 'Amount'], source: { source: 'payments', columns: ['due', 'amount'], view: { page } } });

// A table in a closed tab, the start tab, the two kinds of text form and a source that is not open.
export async function replayTree() {
  const { root, area } = page();
  const sent = [];
  const count = (event) => sent.push(event.type);
  const types = ['mu-tabs-change', 'mu-action', 'mu-follow-up', 'mu-edit', 'mu-upload', 'mu-press', 'mu-collapse'];
  let calls = 0;
  let open;
  bindSource(root, 'payments', { columns: COLUMNS, fetch: () => { calls += 1; return new Promise((done) => { open = () => done(rowsOf(3)); }); } });
  const allow = [...PARTS, 'table', 'upload', 'editable-form'];
  bindFollowUp(root, 'ask', { label: 'Ask', template: 'Ask about {title}.' });
  onAction(root, (tool, args, id) => { sent.push(tool); return { ok: true, id, message: 'Done.' }; });
  const controls = [pay(), { ...node('action-button', { label: 'Close' }), action: 'close' }, { ...node('upload', { label: 'Proof' }), action: 'proof' },
    { ...node('editable-form', { title: 'Change', submit_label: 'Save', fields: [fill('field', { name: 'person', label: 'Name', value: 'stored' })] }), action: 'change' }];
  const desk = surface(root, declaration({ sources: { payments: ['due', 'amount'] },
    actions: { 'pay-now': { tool: 'loans.pay', label: 'Pay now' }, close: { tool: 'loans.close', label: 'Close', confirm: { message: 'Close the loan?', label: 'Close it' } },
      proof: { tool: 'loans.proof', label: 'Proof', accept: ['.txt'], max_size: 1000, max_files: 1 },
      change: { tool: 'loans.change', label: 'Save', title: 'Change', arguments: {}, editable: { person: 'Name' } } },
    compose: [{ name: 'answer', allow, children: { stack: allow, grid: allow, tabs: allow }, max_depth: 6, max_nodes: 60 }] }));
  const errors = [desk.compose(tree(stack(views({ selected: 'two' }, payments('Payments'), card('In the second view', { summary: 'Text', follow_up: { followUp: 'ask', label: 'Ask' } })), ...controls)))];
  if (errors.flat().length) throw new Error(texts(errors.flat()).join('; '));
  const options = { versions: { payments: 'v1' } };
  await pause();
  const closed = captureReplay(area, options);
  open();
  await pause();
  area.querySelector('mu-tabs').select('one');
  const taken = captureReplay(area, options);
  const before = calls;
  const stored = document.createElement('section');
  root.append(stored);
  for (const type of types) window.addEventListener(type, count, true);
  const shows = async (record) => {
    const replay = showReplay(stored, record);
    const [host] = stored.children;
    await pause();
    const tabs = inside(host, 'mu-tabs')[0];
    const result = { errors: replay.errors, state: replay.state, words: wordsOf(host.shadowRoot), selected: tabs?.selected,
      tables: inside(host, 'mu-table').length };
    // Each control of an action, a follow-up, an upload and a form. The tabs, the sort and the pages of the table stay active.
    const owners = ['mu-action-button', 'mu-upload', 'mu-editable-form', 'mu-field', 'mu-card'];
    const found = inside(host, 'button, input, select, textarea').filter((each) => owners.includes(each.getRootNode().host?.localName));
    result.controls = [found.length, found.filter((each) => !each.disabled).map((each) => each.outerHTML)];
    result.followUps = inside(host, '[part="follow-up"]').map((each) => [each.textContent, each.disabled]);
    if (tabs) {
      tabs.shadowRoot.querySelectorAll('[part="tab"]')[0].click();
      result.after = tabs.selected;
      result.visible = inside(host, 'mu-table').every((each) => each.checkVisibility()) && !inside(host, 'mu-card').some((each) => each.checkVisibility());
    }
    for (const each of found) {
      each.click();
      each.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    }
    await pause();
    result.confirm = inside(host, '[data-state="confirm"]').length;
    replay.remove();
    return result;
  };
  const change = (component) => {
    const record = structuredClone(taken.record);
    const walk = (each) => { if (each.component === component) each.version = '9.0.0'; each.children?.forEach(walk); };
    walk(record.content.root);
    record.contracts[component] = '9.0.0';
    return record;
  };
  const full = await shows(JSON.parse(JSON.stringify(taken.record)));
  const leaf = await shows(change('table'));
  const layout = await shows(change('tabs'));
  const odd = change('tabs');
  odd.content.root.children[0].data.tabs = { first: 'A later form' };
  const form = await shows(odd);
  const theme = await shows({ ...taken.record, theme: 'slate' });
  const bad = structuredClone(taken.record);
  bad.content.root.children[0].children.pop();
  const refused = showReplay(stored, bad);
  const notice = { state: refused.state, words: wordsOf(stored.children[0].shadowRoot), elements: stored.children[0].shadowRoot.querySelectorAll('*').length };
  for (const type of types) window.removeEventListener(type, count, true);
  root.remove();
  return { errors: errors.flat(), closed: { errors: closed.errors, record: closed.record }, taken: { errors: taken.errors, content: taken.record?.content, at: taken.record?.sources.map(({ at }) => at) },
    full, leaf, layout, form, theme, notice, fetches: calls - before, sent };
}

// Page code changes the elements of a tree: no record. An area with one component also has the kind compose.
export function capture() {
  const { root, area } = page();
  const desk = surface(root, declaration());
  const two = () => desk.compose(tree(views({}, card('One'), stack(card('Two'), card('Three')))));
  const fallback = captureReplay(area).errors;
  const changes = {
    add: (tabs) => tabs.append(document.createElement('p')),
    text: (tabs) => tabs.children[1].append('Page text'),
    remove: (tabs) => tabs.children[1].children[0].remove(),
    move: (tabs) => tabs.children[1].append(tabs.children[0]),
    order: (tabs) => tabs.append(tabs.children[0]),
    slot: (tabs) => { tabs.children[0].slot = 'two'; },
    fill: (tabs) => { tabs.fill = { ...tabs.fill, data: { ...tabs.fill.data, tabs: [{ name: 'x', label: 'X' }, { name: 'two', label: 'Two' }] } }; },
    area: (tabs) => tabs.after(document.createElement('p')),
  };
  const errors = [];
  const changed = Object.entries(changes).map(([name, change]) => {
    area.replaceChildren();
    errors.push(two(), captureReplay(area).errors);
    change(area.children[0]);
    const { record, errors: found } = captureReplay(area);
    return [name, record === null, found];
  });
  errors.push(desk.compose(tree(card('One'))));
  const leaf = captureReplay(area);
  root.remove();
  return { errors: errors.flat(), fallback, changed, leaf: { errors: leaf.errors, content: leaf.record?.content } };
}

// The look of a replay next to the live area, with the same width: the place of each card and the marks of the labels.
export async function replayLook() {
  const { root, area } = page();
  const value = { value: '75.00', label: 'Amount due', unit: 'EUR', subject: 'Loan L-20', meaning: 'amount-due' };
  const declared = declaration({ values: { amount_due: value } });
  declared.compose[0].bound = { 'fact.value': ['amount-due'] };
  const long = 'A long summary that uses more than one line in a narrow column of the grid.';
  const cards = [card('One', { facts: [fill('fact', { value: { bind: 'amount_due' } })] }), card('Two', { summary: long }), card('Three')];
  const errors = [surface(root, declared).compose(tree(stack(node('grid', { label: 'Cards', density: 'compact' }, cards),
    node('stack', { label: 'Row', direction: 'row' }, [card('Four'), pay()]), views({}, card('Five'), card('Six')))))];
  const taken = captureReplay(area);
  const stored = document.createElement('section');
  root.append(stored);
  const replay = showReplay(stored, taken.record);
  const top = inside(stored.children[0], 'mu-stack')[0];
  area.style.width = `${top.getBoundingClientRect().width}px`;
  await pause(200);
  const places = (first) => {
    const start = first.getBoundingClientRect();
    const found = [first, ...first.querySelectorAll('mu-grid, mu-stack, mu-card, mu-action-button, mu-tabs')].filter((each) => each.checkVisibility());
    return found.map((each) => {
      const box = each.getBoundingClientRect();
      return [each.localName, ...[box.x - start.x, box.y - start.y, box.width, box.height].map(Math.round)];
    });
  };
  const marks = (first) => [first, ...first.querySelectorAll('mu-grid, mu-stack, mu-tabs')].map((each) => each.shadowRoot.querySelector('[part="caption"]')?.textContent ?? null);
  const [live] = area.children;
  const result = { errors: [...errors.flat(), ...taken.errors], state: replay.state, live: places(live), stored: places(top), liveMarks: marks(live), storedMarks: marks(top),
    width: Math.round(top.getBoundingClientRect().width), overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  root.remove();
  return result;
}

// What a node keeps from tree to tree.
export async function identity() {
  const { root, area } = page();
  const desk = surface(root, declaration());
  const sent = [];
  onAction(root, (tool, args, id) => { sent.push(tool); return { ok: true, id, message: 'Paid.' }; });
  const collapsible = card('Kept', { summary: 'Text', collapsible: true });
  const errors = [desk.compose(tree(stack(collapsible, pay())))];
  const [layout] = area.children;
  const [kept, button] = layout.children;
  kept.shadowRoot.querySelector('[part="toggle"]').click();
  const collapsed = kept.dataset.state;
  errors.push(desk.compose(tree(stack(collapsible, pay(), card('New')))));
  const same = area.children[0] === layout && layout.children[0] === kept && layout.children[1] === button && kept.dataset.state === collapsed;
  button.shadowRoot.querySelector('button').click();
  await new Promise((done) => setTimeout(done, 50));
  const done = button.dataset.state;
  // A new layout part keeps the child at the same path. The action keeps its element at a different path.
  errors.push(desk.compose(tree(node('grid', { label: 'Cards' }, [collapsible, card('New'), pay()]))));
  const [grid] = area.children;
  const moved = { layout: grid !== layout, card: grid.children[0] === kept && kept.dataset.state === collapsed,
    action: grid.children[2] === button && button.dataset.state === done };
  // A card at a different path is a new node.
  errors.push(desk.compose(tree(node('grid', { label: 'Cards' }, [card('New'), collapsible, pay()]))));
  const path = area.children[0] === grid && grid.children[1] !== kept && grid.children[2] === button;
  const tabs = (first, ...children) => node('tabs', { label: 'Views', tabs: [{ name: first, label: 'One' }, { name: 'two', label: 'Two' }] }, children);
  errors.push(desk.compose(tree(tabs('one', card('A'), card('B')))));
  const views = area.children[0];
  const slots = [...views.children].map((each) => each.slot);
  const firstCard = views.children[0];
  views.select('two');
  errors.push(desk.compose(tree(tabs('one', card('A'), card('C')))));
  const selected = area.children[0] === views && views.selected === 'two' && views.children[0] === firstCard;
  errors.push(desk.compose(tree(tabs('start', card('A'), card('C')))));
  const renamed = area.children[0].children[0] === firstCard && firstCard.slot === 'start';
  errors.push(desk.compose(tree(card('A'))), desk.compose(tree(stack(card('A')))));
  // As for arrange, an action that left the tree and comes back is a new element.
  errors.push(desk.compose(tree(stack(card('A'), pay()))));
  const back = area.children[0].children[1];
  const returned = back !== button && back.dataset.state !== done;
  root.remove();
  return { errors: errors.flatMap(texts), collapsed, same, done, sent: sent.length, moved, path, slots, selected, renamed, returned,
    order: [...area.children].map((each) => each.localName).join() };
}

// The key of a bound field is the name of the binding. A new surface with a new value makes new nodes.
export function boundValues() {
  const { root, area } = page();
  const with_ = (value) => declaration({ values: { due: { value, label: 'Amount due', meaning: 'amount-due' } },
    compose: [{ ...declaration().compose[0], bound: { 'fact.value': ['amount-due'] } }] });
  const balance = () => tree(stack(card('Loan', { summary: 'A note', facts: [fill('fact', { value: { bind: 'due' } })] })));
  const first = surface(root, with_('80.00'));
  const errors = [first.compose(balance())];
  const before = area.children[0].children[0];
  errors.push(first.compose(balance()));
  const kept = area.children[0].children[0] === before;
  const second = surface(root, with_('75.00'));
  const older = first.compose(balance()).map(({ code, message }) => [code, message]);
  errors.push(second.compose(balance()));
  const after = area.children[0].children[0];
  const layout = area.children[0].shadowRoot;
  const views = (label) => tree(node('tabs', { label: 'Views', tabs: [{ name: 'one', label }] }, [card('Loan')]));
  const bindLabel = codes(second.compose(views({ bind: 'due' })));
  const result = { errors: errors.flatMap(texts), kept, older, fresh: after !== before,
    value: after.shadowRoot.querySelector('[part="bound"]').textContent, caption: layout.querySelector('[part="caption"]')?.textContent,
    name: layout.querySelector('[role="group"]').getAttribute('aria-label'), bindLabel };
  errors.push(second.compose(views('Loan')));
  result.errors = errors.flatMap(texts);
  const tabs = area.children[0].shadowRoot;
  result.tabs = { marks: [...tabs.querySelectorAll('[part="model-mark"]')].map((each) => each.textContent),
    before: tabs.querySelector('[part="caption"]')?.nextElementSibling === tabs.querySelector('[role="tablist"]') };
  const plain = page();
  result.errors.push(...texts(surface(plain.root, declaration()).compose(tree(stack(card('Loan'))))));
  result.plain = plain.area.children[0].shadowRoot.querySelector('[part="caption"]') === null;
  result.errors.push(...texts(surface(plain.root, declaration()).compose(views('Loan'))));
  result.plainTabs = plain.area.children[0].shadowRoot.querySelector('[part="caption"]') === null;
  root.remove();
  plain.root.remove();
  return result;
}

// The checks that need the page.
export function pageState() {
  const { root, area, fixed } = page();
  const desk = surface(root, declaration());
  const result = { first: texts(desk.compose(tree(stack(pay(), card('A'))))) };
  const shown = area.children[0];
  const button = shown.children[0];
  button.shadowRoot.querySelector('button').click();
  result.pending = button.dataset.state;
  result.busy = desk.compose(tree(card('B'))).map(({ path, code, message }) => [path, code, message]);
  result.busyStays = area.children[0] === shown && button.isConnected;
  result.busyKept = texts(desk.compose(tree(stack(card('B'), pay()))));
  result.busyMoved = area.children[0].children[1] === button && button.dataset.state === 'pending';
  // A move to a new parent takes the busy element off the page, so the tree is refused and nothing moves.
  const busyAt = area.children[0];
  result.busyBreaks = [stack(card('B'), node('grid', { label: 'Actions' }, [pay()])), node('grid', { label: 'Answer' }, [card('B'), pay()]), pay()]
    .map((each) => desk.compose(tree(each)).map(({ code, message }) => [code, message]));
  result.busyInPlace = area.children[0] === busyAt && busyAt.children[1] === button && button.dataset.state === 'pending';
  const place = fixed.parentNode;
  fixed.remove();
  result.fixedGone = texts(desk.compose(tree(stack(card('C'), pay()))));
  area.append(fixed);
  result.fixedInside = texts(desk.compose(tree(stack(card('C'), pay()))));
  result.fixedStays = fixed.isConnected;
  place.append(fixed);
  result.back = texts(desk.compose(tree(stack(card('C'), pay()))));
  const other = document.createElement('div');
  document.querySelector('main').append(other);
  other.append(area);
  result.areaMoved = texts(desk.compose(tree(stack(card('D'), pay()))));
  other.remove();
  root.remove();

  // Two actions change their order. The kit takes the second one off the page, so only an open step of the first one stays.
  const order = page();
  const two = surface(order.root, declaration({ actions: { 'pay-now': { tool: 'loans.pay', label: 'Pay now' },
    'ask-desk': { tool: 'desk.ask', label: 'Ask the desk', confirm: { message: 'Ask the desk now?', label: 'Ask' } } } }));
  const ask = () => ({ ...node('action-button', { label: 'Ask the desk' }), action: 'ask-desk' });
  const orders = [two.compose(tree(stack(pay(), ask())))];
  const second = order.area.children[0].children[1];
  second.shadowRoot.querySelector('button').click();
  result.confirm = second.dataset.state;
  orders.push(two.compose(tree(stack(ask(), pay()))));
  result.orderStays = order.area.children[0].children[1] === second && second.dataset.state === 'confirm';
  orders.push(two.compose(tree(stack(card('A'), pay(), ask()))));
  result.orderKept = order.area.children[0].children[2] === second && second.dataset.state === 'confirm';
  result.orders = orders.map(codes);
  order.root.remove();

  // The page already has an element with the operation.
  const outside = page('<mu-action-button></mu-action-button><section data-mu-region="answer"><p>Fallback</p></section><section data-mu-fixed="sources"></section>');
  const own = outside.root.querySelector('mu-action-button');
  own.action = { tool: 'loans.pay', label: 'Pay now' };
  own.fill = fill('action-button', { label: 'Pay now' });
  result.outside = surface(outside.root, declaration()).compose(tree(stack(card('A'), pay()))).map(({ path, code }) => [path, code]);
  result.fallback = outside.area.textContent;
  outside.root.remove();

  const refuse = (markup) => {
    const { root: at } = page(markup);
    try {
      surface(at, declaration());
      return '';
    } catch (error) {
      return String(error);
    } finally {
      at.remove();
    }
  };
  result.noArea = refuse('<section data-mu-fixed="sources"></section>');
  result.noFixed = refuse('<section data-mu-region="answer"></section>');
  result.twoFixed = refuse('<section data-mu-region="answer"></section><i data-mu-fixed="sources"></i><i data-mu-fixed="sources"></i>');
  result.fixedInArea = refuse('<section data-mu-region="answer"><i data-mu-fixed="sources"></i></section>');
  result.areaInFixed = refuse('<section data-mu-fixed="sources"><i data-mu-region="answer"></i></section>');
  result.areaInArea = refuse('<section data-mu-region="answer"><i data-mu-region="other"></i></section><i data-mu-fixed="sources"></i>');
  return result;
}

// The kit checks the bindings above the area before it makes an element, so a refused tree leaves no part on the page.
// Each refusal has a valid pair: the same tree after the page makes the binding, or the same component with a valid column.
export async function bindings() {
  const columns = [{ name: 'due', type: 'date' }, { name: 'amount', type: 'number' }, { name: 'status', type: 'text' }];
  const rows = [{ due: '2026-12-01', amount: 40, status: 'open' }];
  const parts = ['stack', 'card', 'table', 'chart'];
  const open = (more) => {
    const at = page();
    const desk = surface(at.root, { compose: [{ name: 'answer', allow: parts, children: { stack: parts }, max_depth: 3, max_nodes: 9 }],
      sources: { payments: ['due', 'amount', 'status'] }, actor: ACTOR, ...more });
    return { ...at, desk };
  };
  const table = (view, names = ['due', 'amount']) => node('table', { label: 'Payments', columns: names,
    source: { source: 'payments', columns: names, ...(view ? { view } : {}) } });
  const chart = (series) => node('chart', { title: 'Payments', type: 'bar', units: 'EUR', x_label: 'Due', y_label: 'Amount',
    labels: ['Amount'], source: { source: 'payments', columns: ['due', series] } });
  const short = (errors) => errors.map(({ path, code }) => [path, code]);
  const states = async (area) => {
    await new Promise((done) => setTimeout(done, 50));
    return [...area.querySelectorAll('*')].map((each) => each.dataset.state);
  };
  // Compose the first tree, then a tree that is refused. The area keeps the same node.
  const refused = ({ desk, area }, root, options) => {
    const before = [...area.childNodes];
    const errors = short(desk.compose(tree(root), options));
    return { errors, kept: before.length === area.childNodes.length && before.every((each, index) => each === area.childNodes[index]) };
  };
  const result = {};

  const unbound = open();
  const both = stack(card('Balance'), table());
  result.unbound = refused(unbound, both);
  bindSource(unbound.root, 'payments', { columns, rows });
  result.bound = { errors: short(unbound.desk.compose(tree(both))), states: await states(unbound.area) };
  result.contains = refused(unbound, stack(card('Balance'), table({ filter: { column: 'amount', contains: '4' } })));
  result.series = refused(unbound, stack(card('Balance'), chart('status')));
  result.number = { errors: short(unbound.desk.compose(tree(stack(card('Balance'), chart('amount'))))), states: await states(unbound.area) };
  unbound.root.remove();

  // The binding does not have a declared column. The kit never calls the fetch.
  let calls = 0;
  const missing = open();
  bindSource(missing.root, 'payments', { columns: columns.slice(0, 2), fetch: async () => { calls += 1; return []; } });
  result.column = refused(missing, stack(card('Balance'), table(null, ['due', 'status'])));
  result.calls = calls;
  missing.root.remove();

  // The rows belong to an earlier session until the page binds the rows of the new session.
  const changed = open();
  const { session } = bindSession(changed.root, { value: 'ana#1' });
  bindSource(changed.root, 'payments', { columns, rows });
  session.change('ben#1');
  result.earlier = refused(changed, both, { session: 'ben#1' });
  bindSource(changed.root, 'payments', { columns, rows });
  result.now = { errors: short(changed.desk.compose(tree(both), { session: 'ben#1' })), states: await states(changed.area) };
  changed.root.remove();

  // A follow-up in a card.
  const asked = open();
  const ask = stack(card('Balance'), card('Fee', { follow_up: { followUp: 'explain-fee', label: 'Explain' } }));
  result.noFollowUp = refused(asked, ask);
  bindFollowUp(asked.root, 'explain-fee', { label: 'Explain', template: 'Explain {title}.' });
  result.followUp = { errors: short(asked.desk.compose(tree(ask))), states: await states(asked.area) };
  asked.root.remove();
  return result;
}

// A late tree of an old session does not show (docs/contracts/session.md).
export function sessions() {
  const { root, area, fixed } = page();
  const { session } = bindSession(root, { value: 'ana#1' });
  const kinds = [];
  root.addEventListener('mu-session-discard', (event) => kinds.push(event.detail.kind));
  const desk = surface(root, declaration());
  const missing = desk.compose(tree(card('Ana'))).map(({ code, message }) => [code, message]);
  const own = texts(desk.compose(tree(stack(card('Ana'))), { session: 'ana#1' }));
  const shown = area.children[0].localName;
  session.change('ben#1');
  const cleared = area.textContent;
  const late = codes(desk.compose(tree(card('Ana')), { session: 'ana#1' }));
  const stays = area.textContent;
  const next = texts(desk.compose(tree(stack(card('Ben'))), { session: 'ben#1' }));
  session.end();
  const ended = codes(desk.compose(tree(card('Ben')), { session: 'ben#1' }));
  const result = { missing, own, shown, cleared, late, stays, next, ended, end: area.textContent, kinds, fixed: fixed.textContent };
  root.remove();
  return result;
}
