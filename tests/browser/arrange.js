// The flow of the arrange example: two questions give two arrangements of the answer region, a fill that is not
// valid leaves the region as it was, and the bound action of an item sends its request (docs/contracts/tree.md).
// The last three checks use a second region below the page: an item that its element refuses, an action that
// keeps its node while it is pending or done, and the state that a busy action or a kept node holds.
import { waitFor } from './wait.js';

export const ARRANGE_PAGE = 'examples/screens/arranged-answers.html';
const HELD_PAGE = 'tests/browser/arrange.html';

function readRegion() {
  const region = document.querySelector('[data-mu-region="answer"]');
  return {
    items: [...region.children].map((node) => node.localName),
    states: [...region.children].map((node) => node.dataset.state ?? null),
    status: document.getElementById('result').textContent,
    form: region.querySelector('mu-editable-form')?.dataset.state ?? null,
  };
}

// The bound value in the balance region of the example, with the size of the page and of the text.
function readBalance() {
  const card = document.querySelector('[data-mu-region="balance"] mu-card');
  if (!card) return { card: false, status: document.getElementById('result').textContent };
  const shadow = card.shadowRoot;
  const bound = shadow.querySelector('[part="bound"]');
  const open = bound?.querySelector('[part="open"]');
  const box = open?.getBoundingClientRect();
  const parts = [...shadow.querySelectorAll('[part="bound"], [part="unit"], [part="subject"], [part="model-mark"], [part="locator"], [part="open"]')];
  return {
    card: true, status: document.getElementById('result').textContent,
    label: shadow.querySelector('dt')?.textContent, value: bound?.firstElementChild.textContent,
    unit: bound?.querySelector('[part="unit"]')?.textContent, subject: bound?.querySelector('[part="subject"]')?.textContent,
    marks: [...shadow.querySelectorAll('[part="model-mark"]')].map((node) => node.parentElement.textContent),
    open: box && { x: box.x + box.width / 2, y: box.y + box.height / 2, hit: shadow.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === open,
      hover: open.matches(':hover'), focus: shadow.activeElement === open && open.matches(':focus-visible'), outline: getComputedStyle(open).outlineStyle },
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    inside: parts.every((node) => { const { left, right, height } = node.getBoundingClientRect(); return left >= 0 && right <= innerWidth && height > 0; }),
  };
}

// The surface keeps its copy of the bound values. A change of the page object after surface() changes no render.
async function frozenValues() {
  const { fill, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const root = document.createElement('div');
  root.innerHTML = '<section aria-label="Frozen values" data-mu-region="frozen"></section>';
  document.body.append(root);
  const values = { due: { value: '80.00', label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject: 'loan L-1',
    citation: { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' } } };
  const bound = { 'fact.value': ['amount-due'] };
  const place = surface(root, { regions: [{ name: 'frozen', allow: ['card'], max: 1, bound }], values,
    actor: { type: 'agent', id: 'desk-helper' } });
  values.due.citation.source = 'Changed source';
  Object.assign(values.due, { value: '0.00', label: 'Paid', unit: 'USD', subject: 'loan L-9', meaning: 'paid' });
  bound['fact.value'].push('paid');
  const errors = place.arrange({ arrange: 'frozen', items: [fill('card', { title: 'Loan L-1', facts: [fill('fact', { value: { bind: 'due' } })] })] });
  const shadow = root.querySelector('mu-card')?.shadowRoot;
  const text = [...(shadow?.querySelectorAll('dt, [part="bound"] > span, [part="bound"] [part="citation"]') ?? [])].map((node) => node.textContent);
  root.remove();
  return { errors, text };
}

// An item that passes the arrange check, but its element refuses it: the title of the form is not the title of
// the binding. The region keeps its content, with no change on the page and no refusal event.
async function lateRefusal() {
  const { fill, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const root = document.createElement('div');
  root.innerHTML = '<section aria-label="Late check" data-mu-region="late"><p>Earlier content</p></section>';
  document.body.append(root);
  const region = root.firstElementChild;
  const before = region.innerHTML;
  const changes = [];
  const observer = new MutationObserver((records) => changes.push(...records.map((record) => record.type)));
  observer.observe(region, { childList: true, subtree: true, attributes: true });
  let refusals = 0;
  const count = () => { refusals += 1; };
  document.addEventListener('mu-refused', count);
  const late = surface(root, {
    regions: [{ name: 'late', allow: ['card', 'editable-form'], max: 2 }],
    actions: { renew: { tool: 'loans.renew', label: 'Renew', title: 'Renew the due loans', editable: { note: 'Note' } } },
    actor: { type: 'agent', id: 'desk-helper' },
  });
  const errors = late.arrange({ arrange: 'late', items: [
    fill('card', { title: 'Loans due this week' }),
    { ...fill('editable-form', { title: 'Renew every loan', submit_label: 'Renew',
      fields: [fill('field', { name: 'note', label: 'Note', value: '' })] }), action: 'renew' },
  ] });
  await new Promise((done) => setTimeout(done, 50));
  observer.disconnect();
  document.removeEventListener('mu-refused', count);
  root.remove();
  return { errors, same: region.innerHTML === before, changes, refusals };
}

// A pending action keeps its node when the same item comes again, and the region refuses a fill that drops it.
// A done action also keeps its node, so a second press cannot send the same action with a new key.
async function keptAction() {
  const { fill, onAction, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const root = document.createElement('div');
  root.innerHTML = '<section aria-label="Kept action" data-mu-region="work"><p>Earlier content</p></section>';
  document.body.append(root);
  const region = root.firstElementChild;
  const keys = [];
  let release = null;
  onAction(root, (tool, args, id, request) => {
    keys.push(request.key);
    return new Promise((done) => { release = () => done({ ok: true, id }); });
  });
  const work = surface(root, {
    regions: [{ name: 'work', allow: ['card', 'editable-form'], max: 2 }],
    actions: { renew: { tool: 'loans.renew', label: 'Renew', title: 'Renew the due loans', editable: { note: 'Note' } } },
    actor: { type: 'agent', id: 'desk-helper' },
  });
  const form = { ...fill('editable-form', { title: 'Renew the due loans', submit_label: 'Renew',
    fields: [fill('field', { name: 'note', label: 'Note', value: 'Due this week' })] }), action: 'renew' };
  const wait = async (test) => {
    for (let i = 0; i < 100 && !test(); i += 1) await new Promise((done) => setTimeout(done, 20));
  };
  work.arrange({ arrange: 'work', items: [form] });
  const first = region.firstElementChild;
  first.shadowRoot.querySelector('button[type="submit"]').click();
  await wait(() => first.dataset.state === 'pending');
  const pending = first.dataset.state;
  const again = work.arrange({ arrange: 'work', items: [form] });
  const keptPending = region.firstElementChild === first;
  const dropped = work.arrange({ arrange: 'work', items: [fill('card', { title: 'Loans due this week' })] });
  const stayed = region.firstElementChild === first;
  release();
  await wait(() => first.dataset.state === 'done');
  const done = first.dataset.state;
  const afterDone = work.arrange({ arrange: 'work', items: [fill('card', { title: 'Due loans' }), form] });
  const keptDone = region.children[1] === first && first.dataset.state === 'done';
  first.shadowRoot.querySelector('button[type="submit"]').click();
  await new Promise((resolve) => setTimeout(resolve, 50));
  root.remove();
  return { pending, again, keptPending, dropped, stayed, done, afterDone, keptDone, sent: keys.length };
}

// The state that a person or the page gave to the content of a region stays while an action is busy, and an
// arranged node keeps its state when the same item comes again. A busy action can be in the default content of
// the page, in an element that the page put in an arranged card, or in the shadow root of an arranged card. The
// region refuses a fill that does not keep it. A data grid keeps the values that a receipt confirmed.
async function heldState() {
  const { define } = await import(new URL('../../src/components/index.js', location.href).href);
  define();
  const { fill, mount, onAction, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const root = document.createElement('div');
  root.innerHTML = '<section aria-label="Held state" data-mu-region="work"></section>';
  document.body.append(root);
  const region = root.firstElementChild;
  const waiting = [];
  onAction(root, (tool, args, id) => new Promise((done) => waiting.push(() => done({ ok: true, id }))));
  const release = () => { while (waiting.length) waiting.shift()(); };
  const wait = async (test) => {
    for (let i = 0; i < 100 && !test(); i += 1) await new Promise((done) => setTimeout(done, 20));
  };
  const renew = { tool: 'loans.renew', label: 'Renew', title: 'Renew the due loans', editable: { note: 'Note' } };
  const actor = { type: 'agent', id: 'desk-helper' };
  const grid = { tool: 'budget.set_cell', title: 'Synthetic budget', rows: { rent: 'Rent' },
    columns: { jan: { label: 'January', type: 'number' } } };
  const work = surface(root, {
    regions: [{ name: 'work', allow: ['card', 'data-grid'], max: 2 }],
    actions: { grid }, actor,
  });
  const result = {};
  const busy = '(arrange): the region has a pending action or an open confirm step, and the fill does not keep it';
  // A region element cannot hold another region element, declared or not.
  const nest = document.createElement('div');
  nest.innerHTML = '<section data-mu-region="outer"><div data-mu-region="inner"></div></section>';
  const thrown = (regions) => {
    try { surface(nest, { regions }); return ''; } catch (error) { return `${error.name}: ${error.message}`; }
  };
  result.nestedRegions = thrown([{ name: 'outer', allow: ['card'], max: 1 }, { name: 'inner', allow: ['card'], max: 1 }]);
  result.nestedUndeclared = thrown([{ name: 'outer', allow: ['card'], max: 1 }]);
  result.innerOnly = thrown([{ name: 'inner', allow: ['card'], max: 1 }]);
  const card = (title) => fill('card', { title });

  // A busy form in the default content of the page.
  const page = mount('editable-form', { title: 'Renew the due loans', submit_label: 'Renew',
    fields: [fill('field', { name: 'note', label: 'Note', value: 'Due this week' })] }, { action: renew, actor, parent: region });
  page.shadowRoot.querySelector('button[type="submit"]').click();
  await wait(() => page.dataset.state === 'pending');
  result.defaultBusy = work.arrange({ arrange: 'work', items: [card('Loans due this week')] });
  result.defaultStays = region.firstElementChild === page && region.children.length === 1;
  release();
  await wait(() => page.dataset.state === 'done');
  result.defaultDone = work.arrange({ arrange: 'work', items: [card('Loans due this week')] });

  // A busy button that the page put in the actions slot of an arranged card.
  const first = region.firstElementChild;
  const button = mount('action-button', { label: 'Call the desk' }, { action: { tool: 'desk.call', label: 'Call the desk' },
    parent: first, slot: 'actions' });
  button.shadowRoot.querySelector('button').click();
  await wait(() => button.dataset.state === 'pending');
  result.nestedBusy = work.arrange({ arrange: 'work', items: [card('Due loans')] });
  result.nestedStays = region.firstElementChild === first;
  result.nestedKept = work.arrange({ arrange: 'work', items: [card('Due loans'), card('Loans due this week')] });
  result.nestedKeptNode = region.children[1] === first && button.dataset.state === 'pending';
  release();
  await wait(() => button.dataset.state === 'done');
  button.remove();

  // A busy button in the shadow root of an arranged card.
  const inner = mount('action-button', { label: 'Call the desk' }, { action: { tool: 'desk.call', label: 'Call the desk' },
    parent: first.shadowRoot });
  inner.shadowRoot.querySelector('button').click();
  await wait(() => inner.dataset.state === 'pending');
  result.shadowBusy = work.arrange({ arrange: 'work', items: [card('Due loans')] });
  release();
  await wait(() => inner.dataset.state === 'done');
  inner.remove();

  // A data grid keeps the values that a receipt confirmed when the same item comes again.
  const cells = (value) => [fill('number-cell', { value })];
  const table = (value) => ({ ...fill('data-grid', { label: 'Synthetic budget',
    columns: [fill('data-grid-column', { key: 'jan', label: 'January', type: 'number' })],
    rows: [fill('data-grid-row', { key: 'rent', label: 'Rent', cells: cells(value) })] }), action: 'grid' });
  result.gridArranged = work.arrange({ arrange: 'work', items: [table(900)] });
  const sheet = region.firstElementChild;
  const td = () => region.firstElementChild.shadowRoot.querySelector('tbody td');
  const press = (name) => sheet.shadowRoot.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  td().focus();
  press('Enter');
  sheet.shadowRoot.querySelector('input').value = '950';
  press('Enter');
  await wait(() => sheet.dataset.state === 'pending');
  result.gridBusy = work.arrange({ arrange: 'work', items: [card('Due loans')] });
  release();
  await wait(() => sheet.dataset.state === 'default' && td().textContent === '950');
  result.gridSame = work.arrange({ arrange: 'work', items: [table(900)] });
  result.gridKept = region.firstElementChild === sheet && td().textContent === '950';
  result.gridChanged = work.arrange({ arrange: 'work', items: [table(960)] });
  result.gridReplaced = region.firstElementChild !== sheet && td().textContent === '960';
  root.remove();
  return { ...result, busy };
}

// One bound action has one element below the root of a surface. A fill cannot put an action in a region if an
// element in another region, or in page content that stays, already has its tool and its bound arguments. A
// kept item keeps its pending action.
async function singleOwner() {
  const { define } = await import(new URL('../../src/components/index.js', location.href).href);
  define();
  const { fill, mount, onAction, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const actor = { type: 'agent', id: 'desk-helper' };
  const renew = { tool: 'loans.renew', arguments: { due: 'this-week' }, label: 'Renew', title: 'Renew the due loans',
    editable: { note: 'Note' } };
  const attach = { tool: 'loans.attach_note', label: 'Attach a note', accept: ['.txt'], max_size: 10000, max_files: 1 };
  const declaration = {
    regions: [{ name: 'left', allow: ['card', 'editable-form', 'upload'], max: 2 },
      { name: 'right', allow: ['card', 'editable-form', 'upload'], max: 2 }],
    actions: { renew, attach }, actor,
  };
  const form = { ...fill('editable-form', { title: 'Renew the due loans', submit_label: 'Renew',
    fields: [fill('field', { name: 'note', label: 'Note', value: '' })] }), action: 'renew' };
  const upload = { ...fill('upload', { label: 'Attach a note' }), action: 'attach' };
  const card = fill('card', { title: 'Loans due this week' });
  const page = (html) => {
    const root = document.createElement('div');
    root.innerHTML = html;
    document.body.append(root);
    return root;
  };
  const result = {};

  // The same action in another region.
  let root = page('<section data-mu-region="left"></section><section data-mu-region="right"></section>');
  let desk = surface(root, declaration);
  result.left = desk.arrange({ arrange: 'left', items: [form] });
  result.otherRegion = desk.arrange({ arrange: 'right', items: [card, form] });
  result.rightEmpty = root.lastElementChild.children.length === 0;
  // A kept item keeps its pending action, and the fill is accepted.
  const waiting = [];
  onAction(root, (tool, args, id) => new Promise((done) => waiting.push(() => done({ ok: true, id }))));
  const first = root.firstElementChild.firstElementChild;
  first.shadowRoot.querySelector('button[type="submit"]').click();
  for (let i = 0; i < 100 && first.dataset.state !== 'pending'; i += 1) await new Promise((done) => setTimeout(done, 20));
  result.keptPending = desk.arrange({ arrange: 'left', items: [card, form] });
  result.keptNode = root.firstElementChild.children[1] === first && first.dataset.state === 'pending';
  while (waiting.length) waiting.shift()();
  root.remove();

  // The same action in page content that stays: a page form outside the regions, and a page upload in the
  // default content of another region.
  root = page('<section data-mu-region="left"></section><section data-mu-region="right"></section><div></div>');
  mount('editable-form', { title: 'Renew the due loans', submit_label: 'Renew',
    fields: [fill('field', { name: 'note', label: 'Note', value: '' })] }, { action: renew, actor, parent: root.lastElementChild });
  mount('upload', { label: 'Attach a note' }, { action: attach, actor, parent: root.firstElementChild });
  desk = surface(root, declaration);
  result.pageForm = desk.arrange({ arrange: 'right', items: [form] });
  result.pageUpload = desk.arrange({ arrange: 'right', items: [upload] });
  // A fill of the left region removes its default upload, so the same action can take its place.
  result.ownDefault = desk.arrange({ arrange: 'left', items: [upload] });
  root.remove();

  // A second surface over the same root binds the action again with a confirm step. The same item gives a new
  // element with the new binding, because the earlier element is from the first surface.
  root = page('<section data-mu-region="left"></section><section data-mu-region="right"></section>');
  surface(root, declaration).arrange({ arrange: 'left', items: [form] });
  const old = root.firstElementChild.firstElementChild;
  const confirm = { message: 'Renew the due loans?', label: 'Yes, renew' };
  desk = surface(root, { ...declaration, actions: { renew: { ...renew, confirm }, attach } });
  result.newSurface = desk.arrange({ arrange: 'left', items: [form] });
  const now = root.firstElementChild.firstElementChild;
  result.newBinding = now !== old && !old.isConnected && now.action.confirm?.label === confirm.label;
  root.remove();
  return result;
}

// The bounds of a surface. Only the newest surface over a root arranges its regions. A region that page code
// moves out of the root is not a region of the surface. An item that differs only in its patch number keeps its
// node and its done action. A data-state in page markup does not block a fill.
async function surfaceBounds() {
  const { define } = await import(new URL('../../src/components/index.js', location.href).href);
  define();
  const { fill, onAction, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const actor = { type: 'agent', id: 'desk-helper' };
  const renew = { tool: 'loans.renew', arguments: { due: 'this-week' }, label: 'Renew', title: 'Renew the due loans',
    editable: { note: 'Note' } };
  const confirm = { message: 'Renew the due loans?', label: 'Yes, renew' };
  const declaration = { regions: [{ name: 'left', allow: ['card', 'editable-form'], max: 2 }], actions: { renew }, actor };
  const form = (version, fieldVersion) => ({ ...fill('editable-form', { title: 'Renew the due loans', submit_label: 'Renew',
    fields: [fill('field', { name: 'note', label: 'Note', value: '' }, fieldVersion === undefined ? undefined : { version: fieldVersion })] },
  version === undefined ? undefined : { version }), action: 'renew' });
  const card = fill('card', { title: 'Loans due this week' });
  const page = (html) => {
    const root = document.createElement('div');
    root.innerHTML = html;
    document.body.append(root);
    return root;
  };
  const wait = async (test) => {
    for (let i = 0; i < 100 && !test(); i += 1) await new Promise((done) => setTimeout(done, 20));
  };
  const result = {};

  // A late response for an older surface over the same root.
  let root = page('<section data-mu-region="left"></section>');
  const older = surface(root, declaration);
  const newer = surface(root, { ...declaration, actions: { renew: { ...renew, confirm } } });
  result.newer = newer.arrange({ arrange: 'left', items: [form()] });
  const control = root.firstElementChild.firstElementChild;
  result.older = older.arrange({ arrange: 'left', items: [form()] });
  result.olderKeeps = root.firstElementChild.children.length === 1 && root.firstElementChild.firstElementChild === control
    && control.action.confirm?.label === confirm.label;
  root.remove();

  // A region that page code moves below another element.
  root = page('<section data-mu-region="left"><p>Default</p></section>');
  const other = page('');
  const moved = surface(root, declaration);
  const region = root.firstElementChild;
  other.append(region);
  result.moved = moved.arrange({ arrange: 'left', items: [card] });
  result.movedKeeps = region.children.length === 1 && region.firstElementChild.localName === 'p';
  root.remove();
  other.remove();

  // A done action and an item that differs only in its patch number.
  root = page('<section data-mu-region="left"></section>');
  const desk = surface(root, declaration);
  const waiting = [];
  onAction(root, (tool, args, id) => new Promise((done) => waiting.push(() => done({ ok: true, id }))));
  result.first = desk.arrange({ arrange: 'left', items: [form()] });
  const sent = root.firstElementChild.firstElementChild;
  sent.shadowRoot.querySelector('button[type="submit"]').click();
  await wait(() => sent.dataset.state === 'pending');
  while (waiting.length) waiting.shift()();
  await wait(() => sent.dataset.state === 'done');
  const [major, minor, patch] = form().version.split('.').map(Number);
  result.patch = desk.arrange({ arrange: 'left', items: [form(`${major}.${minor}.${patch + 1}`)] });
  result.patchKeeps = root.firstElementChild.firstElementChild === sent && sent.dataset.state === 'done';
  // A child fill in a component field that differs only in its patch number keeps the node too.
  const [fieldMajor, fieldMinor, fieldPatch] = fill('field', {}).version.split('.').map(Number);
  result.nested = desk.arrange({ arrange: 'left', items: [form(undefined, `${fieldMajor}.${fieldMinor}.${fieldPatch + 1}`)] });
  result.nestedKeeps = root.firstElementChild.firstElementChild === sent && sent.dataset.state === 'done';
  root.remove();

  // A data field with the name version is data, not the version of a fill. A new value gives a new node.
  const { MuElement, register } = await import(new URL('../../src/components/index.js', location.href).href);
  const { el } = await import(new URL('../../src/render/dom.js', location.href).href);
  class EngineNote extends MuElement {
    static component = 'engine-note';

    render(data) {
      return [el('p', {}, `${data.component} ${data.version}`)];
    }
  }
  register({
    format: 2, name: 'engine-note', version: '1.0.0', kind: 'component', description: 'The version of one engine.',
    ai_content: true, slots: { authorship: { required: true } },
    data: {
      component: { type: 'text', label: 'Engine', required: true, max_length: 40 },
      version: { type: 'text', label: 'Version', required: true, max_length: 20 },
    },
    states: ['default', 'refused'], tokens: ['color.text', 'type.body'],
    accessibility: { role: 'article', name: { field: 'component' }, keyboard: [], forced_colors: true, reduced_motion: true },
  }, EngineNote);
  root = page('<section data-mu-region="notes"></section>');
  const notes = surface(root, { regions: [{ name: 'notes', allow: ['engine-note'], max: 1 }], actor });
  const engine = (version) => fill('engine-note', { component: 'engine', version });
  result.engineFirst = notes.arrange({ arrange: 'notes', items: [engine('1.0.1')] });
  const shown = root.firstElementChild.firstElementChild;
  result.engineSecond = notes.arrange({ arrange: 'notes', items: [engine('1.0.2')] });
  const now = root.firstElementChild.firstElementChild;
  result.engineNew = now !== shown && now.shadowRoot.textContent === 'engine 1.0.2';
  root.remove();

  // A data-state in page markup: on a plain element, on an element in it and on a kit element with no fill.
  root = page('<section data-mu-region="left"><div data-state="pending"><span data-state="confirm">Held</span></div>'
    + '<mu-card data-state="pending"></mu-card></section>');
  const markup = root.querySelector('mu-card');
  result.markup = surface(root, declaration).arrange({ arrange: 'left', items: [card] });
  result.markupReplaced = root.firstElementChild.children.length === 1 && root.firstElementChild.firstElementChild !== markup
    && root.firstElementChild.firstElementChild.fill !== null;
  root.remove();
  return result;
}

// The layout parts: density from the scale of the fill, and one column below the declared width (30rem).
async function layoutParts() {
  const { define } = await import(new URL('../../src/components/index.js', location.href).href);
  define();
  const { mount } = await import(new URL('../../src/kit.js', location.href).href);
  const frame = (width, density) => {
    const box = document.createElement('div');
    box.style.inlineSize = width;
    if (density) box.dataset.muDensity = density;
    document.body.append(box);
    return box;
  };
  const items = (parent) => {
    for (const text of ['One', 'Two', 'Three']) parent.append(Object.assign(document.createElement('p'), { textContent: text }));
  };
  const read = (element) => {
    const layout = element.shadowRoot.querySelector('[part="layout"]');
    const boxes = [...element.children].map((child) => child.getBoundingClientRect());
    const width = layout.getBoundingClientRect().width;
    return { columns: new Set(boxes.map((box) => Math.round(box.left))).size,
      full: boxes.every((box) => Math.round(box.width) === Math.round(width)),
      space: getComputedStyle(element).getPropertyValue('--mu-space-2').trim(), density: element.dataset.muDensity ?? null };
  };
  const make = (name, data, width, density) => {
    const element = mount(name, data, { parent: frame(width, density) });
    items(element);
    return element;
  };
  const wideRow = make('stack', { label: 'Actions', direction: 'row', density: 'compact' }, '48rem');
  const narrowRow = make('stack', { label: 'Actions', direction: 'row' }, '20rem');
  const wideGrid = make('grid', { label: 'Plans', min_column: 'narrow' }, '48rem', 'compact');
  const narrowGrid = make('grid', { label: 'Plans', min_column: 'narrow', density: 'comfortable' }, '20rem', 'compact');
  // The one-column class comes from a resize observer, so the check waits two frames.
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const result = { wideRow: read(wideRow), narrowRow: read(narrowRow), wideGrid: read(wideGrid), narrowGrid: read(narrowGrid) };
  // A wide part that gets narrow shows one column too.
  wideRow.parentElement.style.inlineSize = '20rem';
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  result.shrunkRow = read(wideRow);
  for (const element of [wideRow, narrowRow, wideGrid, narrowGrid]) element.parentElement.remove();
  return result;
}

export async function arrangeExampleChecks(session, sessionId, base, { evaluate, open, key, pageRules }, problems) {
  const steps = [];
  const page = (code) => evaluate(session, sessionId, code);
  const read = () => page(`(${readRegion})()`);
  const ask = async (text) => {
    await page(`[...document.querySelectorAll('#questions button')].find((node) => node.textContent === ${JSON.stringify(text)}).focus()`);
    await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  };
  await open(session, sessionId, `${base}/${ARRANGE_PAGE}`, problems);
  const start = await read();
  steps.push({ page: ARRANGE_PAGE, step: 'show the default content of the page before the first fill',
    ok: JSON.stringify(start.items) === '["p"]', detail: JSON.stringify(start) });

  await ask('Send a fill that is not valid');
  const first = await waitFor(read, (value) => value.status.startsWith('The answer was refused'));
  steps.push({ page: ARRANGE_PAGE, step: 'a fill that is not valid before the first valid fill keeps the default content',
    ok: JSON.stringify(first.items) === '["p"]', detail: JSON.stringify(first) });

  await ask('Which loans are due this week?');
  const loans = await waitFor(read, (value) => value.items.length === 3);
  steps.push({ page: ARRANGE_PAGE, step: 'the loans question gives a card, a table and the bound form',
    ok: JSON.stringify(loans.items) === '["mu-card","mu-table","mu-editable-form"]'
      && !loans.states.includes('refused') && loans.status === 'The answer shows 3 items.', detail: JSON.stringify(loans) });

  await ask('Send a fill that is not valid');
  const refused = await waitFor(read, (value) => value.status.startsWith('The answer was refused')
    && value.status.includes('badge'));
  steps.push({ page: ARRANGE_PAGE, step: 'a fill that is not valid leaves the earlier arrangement',
    ok: JSON.stringify(refused.items) === JSON.stringify(loans.items)
      && refused.status.includes('items[1].component: the region answer does not permit badge'),
    detail: JSON.stringify(refused) });

  await page(`document.querySelector('mu-editable-form').shadowRoot.querySelector('button[type="submit"]').focus()`);
  await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  const done = await waitFor(read, (value) => value.form === 'done');
  steps.push({ page: ARRANGE_PAGE, step: 'the bound action of an item gets its receipt',
    ok: done.form === 'done', detail: JSON.stringify(done) });

  await ask('How do I renew a loan?');
  const renew = await waitFor(read, (value) => value.items.length === 1);
  steps.push({ page: ARRANGE_PAGE, step: 'the renew question gives one card in place of the earlier items',
    ok: JSON.stringify(renew.items) === '["mu-card"]' && renew.status === 'The answer shows 1 item.',
    detail: JSON.stringify(renew) });

  const balance = () => page(`(${readBalance})()`);
  await ask('Send an amount that the model wrote');
  const written = await waitFor(balance, (value) => value.status.startsWith('The answer was refused') && value.status.includes('facts[0]'));
  steps.push({ page: ARRANGE_PAGE, step: 'a figure that the model wrote is refused in a region with a bound field',
    ok: !written.card && written.status.includes('items[0].data.facts[0].data.value: this field takes only a value that the page bound'),
    detail: JSON.stringify(written) });
  await ask('What do I owe on loan L-1?');
  const owed = await waitFor(balance, (value) => value.card);
  steps.push({ page: ARRANGE_PAGE, step: 'a bound value shows its label, value, unit and subject, and the model note has the caption',
    ok: owed.label === 'Amount due' && owed.value === '80.00' && owed.unit === 'EUR' && owed.subject === 'loan L-1'
      && JSON.stringify(owed.marks) === JSON.stringify(['Model text The waiver applies to this loan.']), detail: JSON.stringify(owed) });
  const openSource = `document.querySelector('[data-mu-region="balance"] mu-card').shadowRoot.querySelector('[part="bound"] [part="open"]')`;
  for (const width of [1000, 375]) {
    await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
    await page(`${openSource}.scrollIntoView({ block: 'center' })`);
    const at = await balance();
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.open.x, y: at.open.y }, sessionId);
    const hovered = await waitFor(balance, (value) => value.open.hover);
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
    await page(`${openSource}.focus({ focusVisible: true })`);
    const focused = await balance();
    steps.push({ page: ARRANGE_PAGE, step: `the bound value and its Open source button fit on hover and on focus at ${width} px`,
      ok: [at, hovered, focused].every((value) => value.inside && !value.overflow) && hovered.open.hover && hovered.open.hit
        && focused.open.focus && focused.open.outline !== 'none', detail: JSON.stringify({ at, hovered, focused }) });
  }
  await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
  const frozen = await page(`(${frozenValues})()`);
  steps.push({ page: ARRANGE_PAGE, step: 'a change of the page object after surface() changes no bound value',
    ok: frozen.errors.length === 0 && JSON.stringify(frozen.text) === JSON.stringify(['Amount due', '80.00', 'EUR', 'loan L-1',
      'Source: Synthetic fee schedule']), detail: JSON.stringify(frozen) });

  const late = await page(`(${lateRefusal})()`);
  steps.push({ page: ARRANGE_PAGE, step: 'an item that its element refuses after the check leaves the region with no change',
    ok: JSON.stringify(late.errors) === JSON.stringify(['items[1].data.title: the title is not the title of the application'])
      && late.same && late.changes.length === 0 && late.refusals === 0, detail: JSON.stringify(late) });

  const kept = await page(`(${keptAction})()`);
  steps.push({ page: ARRANGE_PAGE, step: 'a pending or done action keeps its node, and a fill cannot drop a pending action',
    ok: kept.pending === 'pending' && kept.again.length === 0 && kept.keptPending
      && kept.dropped.length === 1 && kept.dropped[0].startsWith('(arrange): the region has a pending action') && kept.stayed
      && kept.done === 'done' && kept.afterDone.length === 0 && kept.keptDone && kept.sent === 1,
    detail: JSON.stringify(kept) });
  steps.push(...await pageRules(session, sessionId, ARRANGE_PAGE));
  // This check mounts components that the example does not show, so it runs on a blank test page. Then the docs
  // panel check of the example does not see them.
  await open(session, sessionId, `${base}/${HELD_PAGE}`, problems);
  const held = await page(`(${heldState})()`);
  const refusedBusy = (errors) => JSON.stringify(errors) === JSON.stringify([held.busy]);
  steps.push({ page: HELD_PAGE, step: 'a busy action at each depth stays, a kept node keeps its state, and a region cannot hold a region',
    ok: refusedBusy(held.defaultBusy) && held.defaultStays && held.defaultDone.length === 0
      && refusedBusy(held.nestedBusy) && held.nestedStays && held.nestedKept.length === 0 && held.nestedKeptNode
      && refusedBusy(held.shadowBusy) && held.gridArranged.length === 0 && refusedBusy(held.gridBusy)
      && held.gridSame.length === 0 && held.gridKept && held.gridChanged.length === 0 && held.gridReplaced
      && held.nestedRegions === 'TypeError: surface: the region outer holds the region inner'
      && held.nestedUndeclared === held.nestedRegions && held.innerOnly === '',
    detail: JSON.stringify(held) });
  const owner = await page(`(${singleOwner})()`);
  const outside = (index, id) => JSON.stringify([`items[${index}].action: an element outside this fill already has the action ${id}`]);
  steps.push({ page: HELD_PAGE, step: 'one bound action has one element below the root of a surface',
    ok: owner.left.length === 0 && JSON.stringify(owner.otherRegion) === outside(1, 'renew') && owner.rightEmpty
      && owner.keptPending.length === 0 && owner.keptNode
      && JSON.stringify(owner.pageForm) === outside(0, 'renew') && JSON.stringify(owner.pageUpload) === outside(0, 'attach')
      && owner.ownDefault.length === 0 && owner.newSurface.length === 0 && owner.newBinding,
    detail: JSON.stringify(owner) });
  const bounds = await page(`(${surfaceBounds})()`);
  steps.push({ page: HELD_PAGE, step: 'only the newest surface over a root arranges a region below it, a patch number keeps a done action, a data field named version is data, and page markup does not hold a region',
    ok: bounds.newer.length === 0
      && JSON.stringify(bounds.older) === JSON.stringify(['(arrange): a newer surface replaces this surface, so it cannot arrange a region'])
      && bounds.olderKeeps
      && JSON.stringify(bounds.moved) === JSON.stringify(['(arrange): the region left is not below the root of this surface'])
      && bounds.movedKeeps && bounds.first.length === 0 && bounds.patch.length === 0 && bounds.patchKeeps
      && bounds.nested.length === 0 && bounds.nestedKeeps
      && bounds.markup.length === 0 && bounds.markupReplaced
      && bounds.engineFirst.length === 0 && bounds.engineSecond.length === 0 && bounds.engineNew,
    detail: JSON.stringify(bounds) });
  const layout = await page(`(${layoutParts})()`);
  steps.push({ page: HELD_PAGE, step: 'a layout part uses the density of its fill and shows one column below 30rem',
    ok: layout.wideRow.columns > 1 && layout.wideRow.density === 'compact' && layout.wideRow.space === '0.375rem'
      && layout.narrowRow.columns === 1 && layout.narrowRow.full && layout.narrowRow.density === null
      && layout.narrowRow.space === '0.5rem'
      && layout.wideGrid.columns > 1 && layout.wideGrid.space === '0.375rem'
      && layout.narrowGrid.columns === 1 && layout.narrowGrid.full && layout.narrowGrid.density === 'comfortable'
      && layout.narrowGrid.space === '0.5rem' && layout.shrunkRow.columns === 1 && layout.shrunkRow.full,
    detail: JSON.stringify(layout) });
  return steps;
}
