import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fill, toolSchema, validateFill } from '../src/kit.js';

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
  toggleAttribute(name, force = !this.attributes.has(name)) {
    if (!force) this.attributes.delete(name);
    else if (!this.attributes.has(name)) this.attributes.set(name, '');
    return Boolean(force);
  }
  get id() { return this.getAttribute('id'); }
  get localName() { return this.tag; }
  get firstElementChild() { return this.children[0]; }
  get classList() { return { contains: (name) => (this.getAttribute('class') ?? '').split(' ').includes(name) }; }
  closest(tag) { return this.tag === tag ? this : this.parentNode?.closest(tag); }
  contains(node) { return Boolean(node && (node === this || this.contains(node.parentNode))); }
  querySelectorAll(selector) {
    const cssClass = selector.match(/^\.([a-z-]+)$/)?.[1];
    assert.ok(cssClass, `test DOM does not support ${selector}`);
    return this.children.filter((child) => child instanceof TestNode)
      .flatMap((child) => [...(child.classList.contains(cssClass) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  focus() {}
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
globalThis.MutationObserver = class { observe() {} disconnect() {} };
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
define();

const EMPTY = { title: 'No loans <found>', text: 'Try <another> search.' };
const SKELETON = { label: 'Loading loans', lines: 3 };
const BADGE = { text: 'On loan <today>', tone: 'info' };
const AVATAR = { name: 'Sample Reader' };

function make(name, data) {
  const element = new (elements.get('mu-' + name))();
  element.fill = fill(name, data);
  return element;
}

function descendant(node, matches) {
  for (const child of node.children ?? []) {
    if (matches(child)) return child;
    const nested = descendant(child, matches);
    if (nested) return nested;
  }
}

test('a returned action keeps its receipt only for the same message and binding', async () => {
  const thread = new MuThread();
  const actor = { type: 'agent', id: 'agent-check' };
  let loan = 'L-1';
  thread.bind = () => ({ tool: 'loan.renew', label: 'Renew', arguments: { loan } });
  const snapshot = (messageId, value) => ({ type: 'ACTIVITY_SNAPSHOT', messageId, activityType: 'mugham.fill',
    metadata: { mugham: { actor } }, content: { format: 2, fill: value } });
  const action = fill('action-button', { label: 'Renew' });
  const refusal = { ...action, data: {} };
  const [list] = thread.shadowRoot.children;
  const button = (index) => descendant(list.children[index], (node) => node.localName === 'mu-action-button');
  const requests = [];
  function press(node) {
    descendant(node.shadowRoot, (child) => child.tag === 'button').dispatchEvent(new Event('click'));
  }
  await thread.read([snapshot('one', action)]);
  const first = button(0);
  first.addEventListener('mu-action', (event) => requests.push(event.detail));
  press(first);
  assert.equal(first.receipt({ id: requests[0].id, ok: true, message: 'Renewed.', reference: 'R-1' }), true);
  await thread.read([snapshot('one', refusal), snapshot('two', action)]);
  assert.equal(button(0), undefined);
  assert.equal(button(1).dataset.state, 'default');
  await thread.read([snapshot('one', action)]);
  const returned = button(0);
  assert.equal(returned.dataset.state, 'done');
  assert.match(returned.shadowRoot.textContent, /Done: Renewed\./);
  assert.match(returned.shadowRoot.textContent, /Reference: R-1/);
  if (returned !== first) returned.addEventListener('mu-action', (event) => requests.push(event.detail));
  press(returned);
  assert.equal(requests.length, 1);
  await thread.read([snapshot('one', refusal)]);
  loan = 'L-2';
  await thread.read([snapshot('one', action)]);
  assert.equal(button(0).dataset.state, 'default');
  button(0).addEventListener('mu-action', (event) => requests.push(event.detail));
  press(button(0));
  assert.equal(requests.at(-1).arguments.loan, 'L-2');
  button(0).receipt({ id: requests.at(-1).id, ok: true });
});

test('a refused grid blocks old retries and resumes saved edits after a valid fill', () => {
  const grid = document.createElement('mu-data-grid');
  const actor = { type: 'agent', id: 'agent-check' };
  grid.actor = actor;
  grid.action = { tool: 'budget.set', title: 'Budget', rows: { rent: 'Rent', food: 'Food' },
    columns: { jan: { label: 'January', type: 'number' } } };
  const value = fill('data-grid', { label: 'Budget',
    columns: [fill('data-grid-column', { key: 'jan', label: 'January', type: 'number' })],
    rows: [fill('data-grid-row', { key: 'rent', label: 'Rent', cells: [fill('number-cell', { value: 100 })] }),
      fill('data-grid-row', { key: 'food', label: 'Food', cells: [fill('number-cell', { value: 50 })] })] }, { slots: { authorship: actor } });
  const requests = [];
  grid.addEventListener('mu-action', (event) => requests.push(event.detail));
  grid.fill = value;
  const table = descendant(grid.shadowRoot, (node) => node.tag === 'table');
  const body = descendant(table, (node) => node.tag === 'tbody');
  const enter = (target) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), { key: 'Enter' });
    table.dispatchEvent(Object.defineProperty(event, 'target', { value: target }));
  };
  function edit(row, value) {
    const cell = descendant(body.children[row], (node) => node.tag === 'td');
    enter(cell);
    const input = descendant(cell, (node) => node.tag === 'input');
    input.value = value;
    enter(input);
  }
  edit(0, '120');
  edit(1, '60');
  assert.equal(requests.length, 1);
  grid.noReceipt(requests[0].id);
  const retry = descendant(grid.shadowRoot, (node) => node.getAttribute?.('part') === 'retry');
  grid.fill = { ...value, data: { ...value.data, columns: [] } };
  retry.dispatchEvent(new Event('click'));
  assert.equal(requests.length, 1);
  assert.equal(grid.receipt({ id: requests[0].id, ok: true }), true);
  assert.equal(grid.dataset.state, 'refused');
  assert.equal(requests.length, 1);
  grid.fill = value;
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[1].arguments, { row: 'food', column: 'jan', value: 60 });
  assert.equal(grid.receipt({ id: requests[1].id, ok: true }), true);
});

test('the rich text renderer offers a link only for a valid mail target', (t) => {
  const rich = document.createElement('mu-rich-text');
  const actor = { type: 'agent', id: 'agent-check' };
  rich.actor = actor;
  const constructor = rich.constructor;
  const schemes = constructor.linkSchemes;
  t.after(() => { constructor.linkSchemes = schemes; });
  constructor.linkSchemes = ['mailto:'];
  const value = (url) => fill('rich-text', { blocks: [fill('rich-paragraph',
    { content: [fill('rich-link', { text: 'Mail', url })] })] }, { slots: { authorship: actor } });
  const link = () => descendant(rich.shadowRoot, (node) => node.getAttribute?.('part') === 'link');
  rich.fill = value('mailto:reader@example.org');
  assert.equal(rich.dataset.state, 'default');
  assert.equal(link().textContent, 'Mail');
  rich.fill = value('mailto:reader@example.org;other@example.org');
  assert.equal(rich.dataset.state, 'refused');
  assert.equal(link(), undefined);
});

test('Heading 3 on an empty note keeps the value and asks for Heading 1', () => {
  const value = fill('rich-text', { blocks: [] });
  const field = make('rich-text-field', { label: 'Note', value });
  const [box] = field.shadowRoot.children;
  const [controls] = box.children;
  const toolbar = controls.children.find((node) => node.getAttribute('part') === 'toolbar');
  const heading = toolbar.children.find((node) => node.getAttribute('aria-label') === 'H3 Heading 3');
  const status = controls.children.find((node) => node.getAttribute('part') === 'status');
  heading.dispatchEvent(new Event('click'));
  assert.deepEqual(field.value, value);
  assert.equal(field.changed, false);
  assert.equal(heading.getAttribute('aria-pressed'), 'false');
  assert.equal(status.textContent, 'A heading cannot skip a level. Use Heading 1 first.');
});

test('each format button has a name and shows only a symbol', () => {
  const field = make('rich-text-field', { label: 'Note' });
  const [box] = field.shadowRoot.children;
  const [controls] = box.children;
  const toolbar = controls.children.find((node) => node.getAttribute('part') === 'toolbar');
  const buttons = toolbar.children.filter((node) => node.tag === 'button');
  const names = ['Paragraph', 'H1 Heading 1', 'H2 Heading 2', 'H3 Heading 3', 'Bulleted list', 'Numbered list',
    'Quote', 'Code block', 'Strong', 'Emphasis', 'Inline code', 'Link'];
  assert.deepEqual(buttons.map((button) => button.getAttribute('aria-label')), names);
  assert.deepEqual(buttons.map((button) => button.textContent), ['P', 'H1', 'H2', 'H3', '', '', '', '', '', '', '', '']);
  const paths = buttons.slice(4).map(({ children }) => {
    assert.equal(children.length, 1);
    const [svg] = children;
    assert.equal(svg.tag, 'svg');
    assert.equal(svg.namespaceURI, 'http://www.w3.org/2000/svg');
    assert.equal(svg.getAttribute('viewBox'), '0 0 16 16');
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
    assert.equal(svg.getAttribute('focusable'), 'false');
    assert.equal(svg.children.length, 1);
    const [path] = svg.children;
    assert.equal(path.tag, 'path');
    assert.match(path.getAttribute('d'), /^M/);
    return path.getAttribute('d');
  });
  assert.equal(new Set(paths).size, paths.length);
  for (const [index, key] of ['B', 'I', 'E', 'K'].entries()) {
    const button = buttons[index + 8];
    assert.equal(button.getAttribute('aria-keyshortcuts'), `Control+${key} Meta+${key}`);
    const description = toolbar.children.find((node) => node.id === button.getAttribute('aria-describedby'));
    assert.equal(description?.textContent, `Control or Command + ${key}`);
  }
});

test('Escape stops only when it closes a tooltip from the toolbar', (t) => {
  const field = make('rich-text-field', { label: 'Note' });
  const page = new EventTarget();
  field.ownerDocument = page;
  field.connectedCallback();
  t.after(() => field.disconnectedCallback());
  const [box] = field.shadowRoot.children;
  const [controls] = box.children;
  const toolbar = controls.children.find((node) => node.getAttribute('part') === 'toolbar');
  const editor = controls.children.find((node) => node.getAttribute('part') === 'input');
  const button = toolbar.children[0];
  const [tooltip] = toolbar.children.find((node) => node.getAttribute('class') === 'tooltip-space').children;
  tooltip.isConnected = true;

  const escape = (target) => {
    const event = Object.assign(new Event('keydown', { cancelable: true }), {
      key: 'Escape',
      composedPath: () => target === button ? [button, toolbar] : [target],
    });
    // Send the event to the page first to model the capture phase.
    page.dispatchEvent(event);
    if (target === button) toolbar.dispatchEvent(event);
    return [event.defaultPrevented, event.cancelBubble];
  };

  button.dispatchEvent(new Event('focus'));
  assert.equal(tooltip.hidden, false);
  assert.deepEqual(escape(button), [true, true]);
  assert.equal(tooltip.hidden, true);
  assert.deepEqual(escape(button), [false, false]);

  button.dispatchEvent(new Event('blur'));
  button.dispatchEvent(new Event('pointerenter'));
  assert.equal(tooltip.hidden, false);
  assert.deepEqual(escape(editor), [false, false]);
  assert.equal(tooltip.hidden, true);
});

test('empty state shows scalar text and a named slot for a page control', () => {
  const empty = make('empty-state', EMPTY);
  const [group] = empty.shadowRoot.children;
  const [title, text, action] = group.children;
  assert.equal(empty.dataset.state, 'empty');
  assert.equal(group.getAttribute('role'), 'group');
  assert.equal(group.getAttribute('aria-labelledby'), title.getAttribute('id'));
  assert.equal(group.getAttribute('aria-live'), null);
  assert.equal(title.tag, 'h2');
  assert.deepEqual(title.children.map((child) => child.textContent), [EMPTY.title]);
  assert.deepEqual(text.children.map((child) => child.textContent), [EMPTY.text]);
  assert.equal(action.tag, 'slot');
  assert.equal(action.getAttribute('name'), 'action');
  assert.deepEqual(action.children, []);
});

test('skeleton exposes one name and keeps each placeholder out of the accessibility tree', () => {
  const skeleton = make('skeleton', SKELETON);
  for (const lines of [3, 1, 6]) {
    skeleton.fill = fill('skeleton', { ...SKELETON, lines });
    const [status] = skeleton.shadowRoot.children;
    assert.equal(skeleton.dataset.state, 'loading');
    assert.equal(status.getAttribute('role'), 'status');
    assert.equal(status.getAttribute('aria-label'), SKELETON.label);
    assert.equal(status.textContent, '');
    assert.equal(status.children.length, lines);
    for (const line of status.children) {
      assert.equal(line.getAttribute('aria-hidden'), 'true');
      assert.equal(line.getAttribute('part'), 'line');
    }
  }
});

test('a badge shows its text for each tone without a control', () => {
  const badge = make('badge', BADGE);
  for (const tone of ['neutral', 'info', 'success', 'warning', 'danger']) {
    badge.fill = fill('badge', { ...BADGE, tone });
    const [label] = badge.shadowRoot.children;
    assert.equal(badge.dataset.state, 'default');
    assert.equal(label.tag, 'span');
    assert.equal(label.getAttribute('class'), tone);
    assert.equal(label.getAttribute('role'), null);
    assert.equal(label.getAttribute('tabindex'), null);
    assert.deepEqual(label.children.map((child) => child.textContent), [BADGE.text]);
  }
});

test('an avatar shows up to two initials and gives the full name to assistive technology', () => {
  const avatar = make('avatar', AVATAR);
  for (const [name, expected] of [
    [AVATAR.name, 'SR'], ['  sample  desk\treader  ', 'SR'], ['sample', 'S'],
    ['e\u0301chantillon 案内', 'É案'], ['𐐷 test', '𐐏T'], ['ß test', 'ßT'], ['123 ...', '?'],
    ['<Sample> #42 Reader', 'SR'],
  ]) {
    avatar.fill = fill('avatar', { name });
    const [initials] = avatar.shadowRoot.children;
    assert.equal(avatar.dataset.state, 'default');
    assert.equal(initials.tag, 'span');
    assert.equal(initials.getAttribute('role'), 'img');
    assert.equal(initials.getAttribute('aria-label'), name);
    assert.equal(initials.getAttribute('src'), null);
    assert.equal(initials.getAttribute('href'), null);
    assert.equal(initials.getAttribute('style'), null);
    assert.deepEqual(initials.children.map((child) => child.textContent), [expected]);
  }
});

for (const [name, data, changes] of [
  ['empty-state', EMPTY, [{ title: ' ' }, { text: ['Try again.'] }, { action: 'library.search' }]],
  ['skeleton', SKELETON, [{ label: ' ' }, { lines: 0 }, { lines: 7 }, { lines: 1.5 }, { lines: '3' }]],
  ['badge', BADGE, [{ text: ' ' }, { text: 'x'.repeat(41) }, { tone: 'urgent' }]],
  ['avatar', AVATAR, [{ name: ' ' }, { name: null }, { url: 'https://example.org/sample' }, { image: '/reader.png' }]],
]) {
  test(name + ' exports its tool schema and refuses invalid fills', () => {
    const schema = toolSchema(name);
    assert.equal(schema.properties.component.const, name);
    assert.deepEqual(schema.properties.data.required, Object.keys(data));
    assert.equal(schema.properties.data.additionalProperties, false);
    assert.deepEqual(validateFill(fill(name, data)), []);
    if (name === 'skeleton') {
      const { type, minimum, maximum } = schema.properties.data.properties.lines;
      assert.deepEqual([type, minimum, maximum], ['integer', 1, 6]);
    }
    const element = make(name, data);
    const refused = [];
    element.addEventListener('mu-refused', (event) => refused.push(event.detail.errors));
    for (const change of changes) {
      const value = fill(name, { ...data, ...change });
      const errors = validateFill(value);
      assert.ok(errors[0]?.startsWith('data.' + Object.keys(change)[0] + ':'), JSON.stringify(change));
      element.fill = value;
      assert.equal(element.fill, null);
      assert.equal(element.dataset.state, 'refused');
      assert.deepEqual(refused.at(-1), errors);
    }
    assert.equal(refused.length, changes.length);
  });
}

const APPROVAL_TIME = '2026-11-26T10:00:00Z';
const APPROVER = 'Branch reviewer <north>';

function approvedDocument() {
  const actor = { type: 'agent', id: 'newsletter-agent' };
  const rich = new (elements.get('mu-rich-text'))();
  rich.actor = actor;
  const content = [fill('rich-span', { text: 'The branch opens at ten.' })];
  const paragraph = fill('rich-paragraph', { content });
  const blocks = [
    fill('rich-heading', { level: 1, content }),
    fill('rich-list', { items: [paragraph] }),
    fill('rich-code', { text: 'Branch hours' }),
    fill('rich-quote', { paragraphs: [paragraph] }),
    paragraph,
  ];
  rich.fill = { ...fill('rich-text', { blocks }), slots: { authorship: actor } };
  return rich;
}

function approvalMarks(node) {
  if (node.getAttribute?.('part') === 'approval-mark') return [node];
  return (node.children ?? []).flatMap(approvalMarks);
}

test('page code sets the text and accessible name of each approval mark', () => {
  const rich = approvedDocument();
  rich.setApprovals([
    { block: 2, state: 'rejected' },
    { block: 0, state: 'approved', by: APPROVER, at: APPROVAL_TIME },
    { block: 1, state: 'pending', at: '2028-02-29T10:00:00.123Z' },
  ], rich.fillRevision);
  assert.equal(rich.dataset.state, 'default');
  const [body] = rich.shadowRoot.children;
  const marks = approvalMarks(body);
  const expected = ['Approved', 'Pending approval', 'Rejected'];
  assert.deepEqual(marks.map((mark) => mark.children[0].textContent), expected);
  assert.deepEqual(marks.map((mark) => mark.getAttribute('aria-label')), expected.map((word) => 'Approval: ' + word));
  assert.ok(marks.every((mark) => mark.getAttribute('role') === 'group'));
  assert.equal(marks[0].textContent, 'Approved by ' + APPROVER + ' at ' + APPROVAL_TIME);
  assert.equal(marks[1].textContent, 'Pending approval at 2028-02-29T10:00:00.123Z');
  assert.deepEqual(body.children.slice(-3).map((node) => node.tag), ['blockquote', 'p', 'p']);
  assert.equal(body.children.at(-2).textContent, 'The branch opens at ten.');

  rich.setApprovals([], rich.fillRevision);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
});

test('a change of rich text policy keeps each approval mark until a new fill', (t) => {
  const MuRichText = elements.get('mu-rich-text');
  const { linkSchemes, headingLevel } = MuRichText;
  const rich = approvedDocument();
  t.after(() => {
    rich.disconnectedCallback();
    MuRichText.linkSchemes = linkSchemes;
    MuRichText.headingLevel = headingLevel;
  });

  rich.connectedCallback();
  const revision = rich.fillRevision;
  rich.setApprovals([
    { block: 0, state: 'approved', by: APPROVER, at: APPROVAL_TIME },
    { block: 1, state: 'pending' },
    { block: 2, state: 'rejected' },
  ], revision);
  const expected = [
    [`Approved by ${APPROVER} at ${APPROVAL_TIME}`, 'Approval: Approved'],
    ['Pending approval', 'Approval: Pending approval'],
    ['Rejected', 'Approval: Rejected'],
  ];
  function checkMarks(level) {
    assert.equal(rich.fillRevision, revision);
    const [body] = rich.shadowRoot.children;
    const marks = approvalMarks(body);
    assert.deepEqual(marks.map((mark) => [mark.textContent, mark.getAttribute('aria-label')]), expected);
    assert.deepEqual(marks.map((mark) => body.children[body.children.indexOf(mark) + 1].tag), [`h${level}`, 'ul', 'div']);
  }

  const [body] = rich.shadowRoot.children;
  MuRichText.linkSchemes = ['https:', 'mailto:'];
  assert.notEqual(rich.shadowRoot.children[0], body);
  checkMarks(headingLevel);

  MuRichText.headingLevel = 4;
  checkMarks(4);

  rich.fill.data.blocks[0].data.content[0].data.text = 'The branch opens at noon.';
  rich.disconnectedCallback();
  MuRichText.headingLevel = 3;
  checkMarks(4);
  rich.connectedCallback();
  checkMarks(3);
  assert.equal(rich.shadowRoot.children[0].children[1].textContent, 'The branch opens at ten.');
  rich.setApprovals([{ block: 0, state: 'pending' }], revision);
  assert.deepEqual(approvalMarks(rich.shadowRoot).map((mark) => mark.textContent), ['Pending approval']);

  rich.fill = structuredClone(rich.fill);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
  MuRichText.headingLevel = 2;
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
});

test('a new rich text fill clears its marks and refuses a late approval response', async () => {
  const rich = approvedDocument();
  const refused = [];
  rich.addEventListener('mu-refused', (event) => refused.push(event.detail.errors));
  const approvals = [{ block: 0, state: 'approved' }];
  const revision = rich.fillRevision;
  rich.setApprovals(approvals, revision);
  assert.equal(approvalMarks(rich.shadowRoot).length, 1);

  const response = Promise.resolve(approvals);
  const next = structuredClone(rich.fill);
  next.data.blocks[0].data.content[0].data.text = 'The branch opens at noon.';
  rich.fill = next;
  const current = rich.fillRevision;
  const [body] = rich.shadowRoot.children;
  assert.notEqual(current, revision);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
  const late = await response;
  assert.doesNotThrow(() => rich.setApprovals(late, revision));
  assert.deepEqual(refused.shift(), [`revision: stale, the current revision is ${current}`]);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
  assert.equal(rich.shadowRoot.children[0], body);
  assert.equal(body.children[0].textContent, 'The branch opens at noon.');

  rich.setApprovals([{ block: 0, state: 'pending' }], current);
  const [mark] = approvalMarks(rich.shadowRoot);
  assert.equal(mark.textContent, 'Pending approval');
  rich.setApprovals(late, revision);
  assert.deepEqual(refused.shift(), [`revision: stale, the current revision is ${current}`]);
  assert.equal(approvalMarks(rich.shadowRoot)[0], mark);

  rich.fill = rich.fill;
  assert.notEqual(rich.fillRevision, current);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
});

test('rich text keeps its marks when an approval update gives no revision', () => {
  const rich = approvedDocument();
  const refused = [];
  rich.addEventListener('mu-refused', (event) => refused.push(event.detail.errors));
  rich.setApprovals([{ block: 0, state: 'approved' }], rich.fillRevision);
  const [mark] = approvalMarks(rich.shadowRoot);
  const [body] = rich.shadowRoot.children;
  const unread = [{ get state() { assert.fail('The revision must be checked before the items.'); } }];
  assert.doesNotThrow(() => rich.setApprovals(unread));
  assert.deepEqual(refused, [[`revision: stale, the current revision is ${rich.fillRevision}`]]);
  assert.deepEqual(approvalMarks(rich.shadowRoot), [mark]);
  assert.equal(rich.shadowRoot.children[0], body);
});

test('rich text refuses an approval update if a new fill renders while it reads the list', () => {
  const rich = approvedDocument();
  const revision = rich.fillRevision;
  const refused = [];
  rich.addEventListener('mu-refused', (event) => refused.push(event.detail.errors));
  const approval = {
    block: 0,
    get state() {
      rich.fill = rich.fill;
      return 'approved';
    },
  };
  rich.setApprovals([approval], revision);
  assert.notEqual(rich.fillRevision, revision);
  assert.deepEqual(refused, [[`revision: stale, the current revision is ${rich.fillRevision}`]]);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
});

test('a refused rich text fill makes the old revision stale', () => {
  const rich = approvedDocument();
  const valid = rich.fill;
  const revision = rich.fillRevision;
  const approvals = [{ block: 0, state: 'approved' }];
  assert.throws(() => { rich.fillRevision = revision + 1; }, TypeError);
  assert.equal(rich.fillRevision, revision);
  rich.setApprovals(approvals, revision);
  assert.equal(approvalMarks(rich.shadowRoot).length, 1);

  rich.fill = { ...valid, data: { ...valid.data, approval: approvals } };
  assert.notEqual(rich.fillRevision, revision);
  assert.equal(rich.dataset.state, 'refused');
  const [notice] = rich.shadowRoot.children;
  const refused = [];
  rich.addEventListener('mu-refused', (event) => refused.push(event.detail.errors));
  assert.doesNotThrow(() => rich.setApprovals(approvals, revision));
  assert.deepEqual(refused, [[`revision: stale, the current revision is ${rich.fillRevision}`]]);
  assert.equal(rich.shadowRoot.children[0], notice);
  assert.deepEqual(approvalMarks(rich.shadowRoot), []);
});

test('rich text refuses an invalid approval list and reports each error with its path', () => {
  const rich = approvedDocument();
  const refused = [];
  const mark = { block: 0, state: 'approved' };
  const revision = rich.fillRevision;
  rich.addEventListener('mu-refused', (event) => {
    assert.equal(event.bubbles, true);
    assert.equal(event.composed, true);
    refused.push(event.detail.errors);
  });
  const atError = 'at: must be an ISO 8601 date and time in UTC';
  const stateError = 'state: must be approved, pending or rejected';
  for (const [changes, errors] of [
    [{ state: 'done' }, [stateError]],
    [{ by: 'x'.repeat(81) }, ['by: more than 80 characters']],
    [{ by: {} }, ['by: must be a string']],
    [{ note: 'Unknown' }, ['note: unknown key']],
    [{ block: 5 }, ['block: must be an index of a top-level block']],
    [{ at: '2026-11-26T10:00:00' }, [atError]],
    [{ at: '2026-11-26T10:00:00+01:00' }, [atError]],
    [{ at: '2026-11-26T10:00:00.1234Z' }, [atError]],
    [{ at: '2026-02-30T10:00:00Z' }, [atError]],
    [{ at: '2026-11-26T10:00:00Z\n' }, [atError]],
    [{ state: 'done', at: '2026-02-30T10:00:00Z' }, [stateError, atError]],
    [{ block: 1 }, ['block: must be unique']],
  ]) {
    rich.setApprovals([mark], revision);
    assert.equal(approvalMarks(rich.shadowRoot).length, 1);
    assert.doesNotThrow(() => rich.setApprovals([{ block: 1, state: 'pending' }, { ...mark, ...changes }], revision));
    assert.deepEqual(approvalMarks(rich.shadowRoot), []);
    assert.equal(rich.dataset.state, 'default');
    assert.deepEqual(refused.shift(), errors.map((error) => 'approvals[1].' + error));
    assert.deepEqual(refused, []);
  }

  rich.setApprovals(null, revision);
  rich.setApprovals([null], revision);
  assert.deepEqual(refused, [['approvals: must be a list'], ['approvals[0]: must be an object']]);
});

test('an empty date label of a card shows no word before the date', () => {
  const actor = { type: 'agent', id: 'agent-check' };
  const date = (data) => {
    const card = document.createElement('mu-card');
    card.actor = actor;
    card.fill = fill('card', { title: 'Tray', date: '2026-12-01', ...data }, { slots: { authorship: actor } });
    return descendant(card.shadowRoot, (node) => node.tag === 'p' && node.textContent.endsWith('2026-12-01')).textContent;
  };
  // The texts of release 1.2.1.
  assert.equal(date({ date_label: '' }), ': 2026-12-01');
  assert.equal(date({ date_label: 'Due' }), 'Due: 2026-12-01');
  assert.equal(date({}), 'Date: 2026-12-01');
});
