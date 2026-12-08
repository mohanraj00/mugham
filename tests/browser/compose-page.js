// The page side of tests/browser/compose.mjs: surface.compose on a blank page. Expected results come from
// docs/contracts/tree.md, "Compose". Each function gives plain data, and the check compares it. The data is synthetic.
import { define } from '../../src/components/index.js';
import { bindSession, bindSource, captureReplay, fill, onAction, surface, validateCompose } from '../../src/kit.js';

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

// A replay record has no compose tree (docs/contracts/replay.md, "Make a record").
export function capture() {
  const { root, area } = page();
  const desk = surface(root, declaration());
  const errors = [desk.compose(tree(stack(card('One'), card('Two'))))];
  const layout = captureReplay(area);
  errors.push(desk.compose(tree(card('One'))));
  const leaf = captureReplay(area);
  root.remove();
  return { errors: errors.flat(), layout, leaf: { errors: leaf.errors, content: leaf.record?.content } };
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
  root.remove();
  return { errors: errors.flatMap(texts), collapsed, same, done, sent: sent.length, moved, path, slots, selected, renamed,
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
