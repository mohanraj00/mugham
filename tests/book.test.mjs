// Book samples name their checked source, as in the guides. Run the example's entry module with the real kit
// and a small DOM stand-in. The browser check uses the same HTML, module and kit in a browser.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const BOOK = new URL('docs/book/', ROOT);
const EXAMPLE = new URL('examples/book/', ROOT);
const GLOSSARY = new URL('glossary.md', BOOK);
const CHAPTERS = ['01', '02', '03', '04', '09', '10', '11', '12', '19', '20', '21'];
const BLOCK = /(?:^<!-- (?:source: (\S+)|(diagram)) -->\n)?^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
const LINK = /\]\([ \t]*(?:<([^>\n]+)>|([^\s)]+))|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*(?:<([^>\n]+)>|(\S+))/gm;
const read = (url) => readFileSync(url, 'utf8');
const label = (url) => decodeURI(url.href.slice(ROOT.href.length));
const sample = (name) => read(new URL(name, EXAMPLE));

function pages(folder) {
  return readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.md')).sort()
    .map((name) => new URL(name, folder));
}

const documents = [...pages(BOOK), ...pages(EXAMPLE)];

function headings(markdown, depth = '1,6') {
  const pattern = new RegExp(`^#{${depth}}[ \\t]+(.+)$`, 'gm');
  return [...markdown.replace(BLOCK, '').matchAll(pattern)].map(([, heading]) => heading.trim().toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-'));
}

function localLinks(page) {
  return [...read(page).replace(BLOCK, '').matchAll(LINK)]
    .map(([, ...destinations]) => destinations.find(Boolean))
    .filter((destination) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(destination));
}

test('each book code sample is an exact part of a checked source', () => {
  const checked = new Map([
    ...CHAPTERS.flatMap((number) => ['html', 'js'].map((type) => [`${number}-loan-desk.${type}`, [type]])),
    ['01-unsafe-example.txt', ['js', 'html']], ['01-errors.txt', ['text']],
    ['03-refused.json', ['json']], ['03-corrected.json', ['json']], ['03-correction.txt', ['text']],
    ['09-refusals.json', ['json']], ['09-refusals.txt', ['text']], ['10-receipts.js', ['js']],
    ['19-loan-desk.css', ['css']],
  ].map(([file, types]) => [`examples/book/${file}`, types]));
  const seen = new Set();
  for (const page of documents) {
    for (const [block, source, diagram, language, code] of read(page).matchAll(BLOCK)) {
      const where = `${label(page)}: ${block.split('\n')[0]}`;
      if (diagram) {
        assert.equal(language, 'text', where);
        continue;
      }
      assert.ok(checked.has(source), `${where}: name a checked source`);
      assert.ok(checked.get(source).includes(language), where);
      assert.ok(code.trim(), `${where}: give the sample code`);
      assert.ok(read(new URL(source, ROOT)).includes(code), `${where}: copy the sample exactly`);
      seen.add(source);
    }
  }
  assert.deepEqual(seen, new Set(checked.keys()));
});

test('the contents number the chapters in order and link to each written chapter', () => {
  const contents = read(new URL('README.md', BOOK));
  const entries = [...contents.matchAll(/^(\d+)\. (.*)$/gm)];
  assert.equal(entries.length, 25);
  for (const [index, [, number, entry]] of entries.entries()) {
    assert.equal(Number(number), index + 1);
    const prefix = number.padStart(2, '0');
    if (CHAPTERS.includes(prefix)) {
      assert.match(entry, new RegExp(`^\\[[^\\]]+\\]\\(${prefix}-[a-z-]+\\.md\\)\\.`));
    } else {
      assert.match(entry, /\(not written yet\)/);
      assert.doesNotMatch(entry, /\]\(/);
    }
  }
});

test('each relative link in the book and example plan has a target', () => {
  for (const page of documents) {
    for (const destination of localLinks(page)) {
      const target = new URL(destination, page);
      const where = `${label(page)}: ${destination}`;
      assert.ok(existsSync(fileURLToPath(target)), where);
      if (target.hash && target.pathname.endsWith('.md')) {
        assert.ok(headings(read(target)).includes(decodeURIComponent(target.hash.slice(1))), where);
      }
    }
  }
});

test('each glossary link names one defined term', () => {
  const terms = headings(read(GLOSSARY), '2');
  assert.ok(terms.length > 0);
  assert.equal(new Set(terms).size, terms.length, 'define each glossary term one time');
  for (const page of documents) {
    for (const destination of localLinks(page)) {
      const target = new URL(destination, page);
      if (target.pathname !== GLOSSARY.pathname || !target.hash) continue;
      assert.ok(terms.includes(decodeURIComponent(target.hash.slice(1))), `${label(page)}: ${target.hash}`);
    }
  }
});

class TestNode extends EventTarget {
  children = [];
  attributes = new Map();
  dataset = {};

  constructor(tag) {
    super();
    this.tag = tag;
  }

  append(...children) {
    for (const child of children) if (child instanceof TestNode) child.parent = this;
    this.children.push(...children);
  }
  replaceChildren(...children) {
    this.children = [];
    this.append(...children);
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
  get id() { return this.attributes.get('id'); }
  get firstElementChild() { return this.children.find((child) => child instanceof TestNode); }
  get textContent() { return this.children.map((child) => child.textContent ?? child).join(''); }
  set textContent(textContent) { this.replaceChildren({ textContent }); }

  contains(node) { return this === node || this.children.some((child) => child.contains?.(node)); }
  focus() {
    let root = this;
    while (root.parent) root = root.parent;
    root.activeElement = this;
  }
  querySelectorAll(selector) {
    assert.ok(['input', 'input:checked'].includes(selector), `test DOM does not support ${selector}`);
    const inputs = this.children.filter((child) => child instanceof TestNode)
      .flatMap((child) => [...(child.tag === 'input' ? [child] : []), ...child.querySelectorAll(selector)]);
    return selector === 'input:checked' ? inputs.filter((input) => input.checked) : inputs;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
}

async function loadPage(t, number) {
  const page = new URL(`${number}-loan-desk.html`, EXAMPLE);
  const html = read(page);
  assert.match(html, /<h1>Loan desk<\/h1>/);
  assert.match(html, /<section id="answer" aria-labelledby="question">\s*<h2 id="question">When must I return Tide tables\?<\/h2>/);
  const resources = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(([, url]) => new URL(url, page));
  for (const url of resources) assert.ok(existsSync(url), label(url));
  const script = [...html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)]
    .map(([, src]) => new URL(src, page)).find((url) => url.href === new URL(`${number}-loan-desk.js`, EXAMPLE).href);
  assert.ok(script, 'the page loads its sample script');

  const elements = new Map();
  const nodes = new Map();
  const root = new TestNode('html');
  const dom = {
    Node: TestNode,
    HTMLElement: TestElement,
    CSSStyleSheet: class { replaceSync() {} },
    MutationObserver: class { disconnect() {} },
    customElements: {
      get: (name) => elements.get(name),
      define: (name, element) => elements.set(name, element),
    },
    document: {
      documentElement: root,
      getElementById(id) {
        if (nodes.has(id)) return nodes.get(id);
        const match = html.match(new RegExp(`<([a-z][a-z0-9-]*)[^>]*\\bid="${id}"[^>]*>`));
        if (!match) return null;
        const node = dom.document.createElement(match[1]);
        node.hidden = /\bhidden\b/.test(match[0]);
        if (match[1] === 'select') {
          const options = html.slice(match.index + match[0].length).split('</select>')[0];
          node.value = options.match(/<option value="([^"]*)"/)[1];
        }
        nodes.set(id, node);
        return node;
      },
      createElement: (tag) => new (elements.get(tag) ?? TestNode)(tag),
      createTextNode: (textContent) => ({ textContent }),
    },
  };
  for (const [key, value] of Object.entries(dom)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  // A browser evaluates the desk modules again for each page. Give each test DOM its own copies of those modules.
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      const url = new URL(result.url);
      if (!result.url.startsWith(EXAMPLE.href) || !url.pathname.endsWith('-loan-desk.js')) return result;
      url.searchParams.set('test', t.name);
      return { ...result, url: url.href };
    },
  });
  try {
    const module = await import(script.href);
    return { module, elements, root, node: dom.document.getElementById };
  } finally {
    hook.deregister();
  }
}

class TestElement extends TestNode {
  attachShadow() { return this.shadowRoot = new TestNode(); }
}

function refusal(card) {
  const [status, details] = card.shadowRoot.children[0].children;
  return [status.textContent, details.children[0].textContent, details.children[1].textContent];
}

test('chapter 1 shows the answer and renders the false link as literal text', async (t) => {
  const { node } = await loadPage(t, '01');
  const answer = node('answer');

  assert.equal(answer.children.length, 1);
  const [card] = answer.children;
  assert.equal(card.fill.component, 'card');
  const [article] = card.shadowRoot.children;
  assert.equal(article.attributes.get('aria-label'), 'Tide tables');
  assert.match(article.textContent, /Return this book by 6 May 2026\./);
  assert.match(article.textContent, /Author: Loan helper \(agent, loan-helper\)/);

  const [assignment, output] = sample('01-unsafe-example.txt').trimEnd().split('\n\n');
  assert.match(assignment, /\.innerHTML = modelOutput;/);
  assert.match(output, /<a href="#pay-now">Pay now<\/a>/);
  for (const number of CHAPTERS) {
    for (const type of ['html', 'js']) {
      assert.doesNotMatch(sample(`${number}-loan-desk.${type}`), /innerHTML|01-unsafe-example/);
    }
  }
  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, summary: output } };
  const [, summary] = card.shadowRoot.children[0].children;
  assert.deepEqual(summary.children, [{ textContent: output }]);
});

test('chapter 1 shows the exact refusal for a number and throws before mounting an undefined card', async (t) => {
  const { elements, node } = await loadPage(t, '01');
  const answer = node('answer');
  const [card] = answer.children;
  const original = card.fill;
  const [status, detail, mountError] = sample('01-errors.txt').trimEnd().split('\n\n');
  card.fill = { ...original, data: { ...original.data, title: 6 } };
  assert.equal(card.dataset.state, 'refused');
  assert.deepEqual(refusal(card), [status, 'Technical details', detail]);
  card.fill = original;
  assert.equal(card.dataset.state, 'default');
  assert.equal(card.shadowRoot.children[0].attributes.get('aria-label'), 'Tide tables');

  const { mount } = await import('../src/kit.js');
  elements.delete('mu-card');
  const parent = new TestNode();
  assert.throws(() => mount('card', original.data, { parent }), { name: 'TypeError', message: mountError });
  assert.deepEqual(parent.children, []);
});

test('chapter 2 shows the declared date and refuses an undeclared key or an invalid date', async (t) => {
  const { node } = await loadPage(t, '02');
  const [card] = node('answer').children;
  assert.match(card.shadowRoot.textContent, /Tide tablesDue: 2026-05-06/);
  assert.doesNotMatch(card.shadowRoot.textContent, /Return this book by/);

  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, date_label: 'Return by' } };
  assert.match(card.shadowRoot.textContent, /Return by: 2026-05-06/);
  const { date_label: _label, ...withoutLabel } = original.data;
  card.fill = { ...original, data: withoutLabel };
  assert.match(card.shadowRoot.textContent, /Date: 2026-05-06/);
  const { date, ...data } = original.data;
  card.fill = { ...original, data: { ...data, due_date: date } };
  assert.equal(card.dataset.state, 'refused');
  assert.match(refusal(card)[2], /^card: data\.due_date:/);
  for (const invalid of ['6 May 2026', '2026-05-40']) {
    card.fill = { ...original, data: { ...data, date: invalid } };
    assert.equal(card.dataset.state, 'refused');
    assert.match(refusal(card)[2], /^card: data\.date:/);
  }
  card.fill = { ...original, data };
  assert.equal(card.dataset.state, 'default');
  assert.doesNotMatch(card.shadowRoot.textContent, /Due:/);
});

test('chapter 3 shows the stable error codes and correction, then accepts the corrected fill', async (t) => {
  const { node } = await loadPage(t, '03');
  const card = node('loan-card');
  assert.equal(card.dataset.state, 'refused');
  assert.equal(card.fill, null);
  assert.equal(node('codes').textContent, 'missing-required, invalid-format');
  assert.equal(node('correction').textContent, sample('03-correction.txt').trimEnd());

  node('repair').dispatchEvent(new Event('click'));
  assert.equal(card.dataset.state, 'default');
  assert.deepEqual(card.fill, JSON.parse(sample('03-corrected.json')));
  assert.match(card.shadowRoot.textContent, /Tide tablesDue: 2026-05-06/);
  assert.equal(node('codes').textContent, '');
  assert.equal(node('correction').textContent, '');
});

test('chapter 4 shows a named actor, refuses a different actor and keeps text when the card fails', async (t) => {
  const { module: { showMessage }, node } = await loadPage(t, '04');
  const article = node('message');
  const status = node('message-status');
  const card = node('loan-card');
  assert.equal(article.hidden, false);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(node('message-text').textContent, 'Here is the return date for this loan.');
  assert.match(card.shadowRoot.textContent, /Tide tablesDue: 2026-05-06.*Author: Loan helper \(agent, loan-helper\)/);

  const answer = card.fill;
  const envelope = { envelope: 1, agui: '1.0', messageId: 'loan-answer-1', actor: answer.slots.authorship, state: 'final',
    parts: [{ type: 'text', text: 'Here is the return date for this loan.' }, { type: 'component', format: 2, fill: answer }] };
  showMessage({ ...envelope, actor: { type: 'human', id: 'reader' } });
  assert.equal(article.hidden, true);
  assert.equal(status.textContent, 'Refused message. Actor check failed.');

  showMessage({ ...envelope, actor: { ...envelope.actor, name: 'Other name' } });
  assert.equal(article.hidden, false);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(status.textContent, '');

  showMessage({ ...envelope, parts: [envelope.parts[0], { ...envelope.parts[1], fill: JSON.parse(sample('03-refused.json')) }] });
  assert.equal(article.hidden, false);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(node('message-text').textContent, 'Here is the return date for this loan.');
  assert.equal(card.hidden, true);
  assert.equal(status.textContent, 'The card did not pass its checks.');
});

function findNode(root, matches) {
  if (matches(root)) return root;
  for (const child of root.children ?? []) {
    const node = findNode(child, matches);
    if (node) return node;
  }
  return null;
}

const part = (root, name) => findNode(root, (node) => node.attributes?.get('part') === name);
const click = (node) => node.dispatchEvent(new Event('click'));
const settle = () => new Promise(setImmediate);

function requestsFrom(element) {
  const requests = [];
  element.addEventListener('mu-action', (event) => requests.push(event.detail));
  return requests;
}

test('chapter 9 refuses a tool in the fill and a label that disagrees with the binding', async (t) => {
  const { node } = await loadPage(t, '09');
  const [renew] = node('renewal').children;
  const original = renew.fill;
  const requests = requestsFrom(renew);
  const fixtures = Object.values(JSON.parse(sample('09-refusals.json')));
  const { checkFill } = await import('../src/kit.js');
  assert.equal(checkFill(fixtures[0])[0].code, 'unknown-field');
  assert.deepEqual(checkFill(fixtures[1]), []);
  const details = sample('09-refusals.txt').trimEnd().split('\n\n');
  const status = sample('01-errors.txt').split('\n\n')[0];
  for (const [index, value] of fixtures.entries()) {
    renew.fill = value;
    assert.equal(renew.dataset.state, 'refused');
    assert.deepEqual(refusal(renew), [status, 'Technical details', details[index]]);
    assert.equal(part(renew.shadowRoot, 'button'), null);
  }
  assert.equal(requests.length, 0);

  renew.fill = original;
  click(part(renew.shadowRoot, 'button'));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].tool, 'loan.renew');
  assert.deepEqual(requests[0].arguments, { loan_id: 'L-1' });
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Pending');
  await settle();
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Done: Return Tide tables by 2026-05-20.');
});

test('chapter 10 applies one renewal, loses its reply and returns the stored receipt on retry', async (t) => {
  const { node } = await loadPage(t, '10');
  const [renew] = node('renewal').children;
  const events = node('renewal-events');
  const requests = requestsFrom(renew);
  const status = () => part(renew.shadowRoot, 'status').textContent;

  click(part(renew.shadowRoot, 'button'));
  assert.equal(status(), 'Pending');
  await settle();
  assert.equal(status(), 'Pending: No receipt came back.');
  assert.deepEqual(events.children.map((item) => item.textContent), [
    'Request 1 reached the service.', 'The service changed the return date to 2026-05-20.', 'The first reply did not reach the page.',
  ]);
  assert.equal(renew.receipt({ ok: true, key: 'another-key' }), false);
  assert.equal(status(), 'Pending: No receipt came back.');

  click(part(renew.shadowRoot, 'retry'));
  assert.equal(status(), 'Pending');
  assert.equal(requests.length, 2);
  assert.notEqual(requests[1].id, requests[0].id);
  assert.equal(requests[1].key, requests[0].key);
  await settle();
  assert.equal(status(), 'Done: Return Tide tables by 2026-05-20.');
  assert.equal(part(renew.shadowRoot, 'reference').textContent, 'Reference: R-1');
  assert.deepEqual(events.children.slice(3).map((item) => item.textContent), [
    'Request 2 reached the service.', 'The service found the same key and returned receipt R-1.',
  ]);
});

test('chapter 11 can cancel or escape before sending and sends only after confirmation', async (t) => {
  const { node } = await loadPage(t, '11');
  const [renew] = node('renewal').children;
  const root = renew.shadowRoot;
  const requests = requestsFrom(renew);
  const button = part(root, 'button');

  click(button);
  assert.equal(renew.dataset.state, 'confirm');
  assert.equal(part(root, 'confirm').attributes.get('aria-label'), 'Renew Tide tables for 14 more days?');
  assert.equal(root.activeElement, part(root, 'cancel'));
  click(button);
  assert.equal(renew.dataset.state, 'confirm');
  assert.equal(requests.length, 0);
  click(part(root, 'cancel'));
  assert.equal(renew.dataset.state, 'default');
  assert.equal(root.activeElement, button);

  click(button);
  part(root, 'confirm').dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
  assert.equal(renew.dataset.state, 'default');
  assert.equal(requests.length, 0);
  assert.equal(node('renewal-events').children.length, 0);

  click(button);
  const accept = part(root, 'accept');
  assert.equal(accept.textContent, 'Confirm renewal');
  click(accept);
  assert.equal(requests.length, 1);
  assert.equal(renew.dataset.state, 'pending');
  await settle();
  assert.equal(part(root, 'status').textContent, 'Pending: No receipt came back.');
});

test('chapter 12 requires an edit type and records the date, editor and the old and new values', async (t) => {
  const { node } = await loadPage(t, '12');
  const [form] = node('note-editor').children;
  const root = form.shadowRoot;
  const field = findNode(root, (item) => item.constructor?.component === 'field');
  assert.ok(field, root.textContent);
  const input = part(field.shadowRoot, 'input');
  const group = part(field.shadowRoot, 'edit-type');
  const requests = requestsFrom(form);
  const submit = () => part(root, 'form').dispatchEvent(new Event('submit', { cancelable: true }));

  assert.equal(group.hidden, true);
  input.value = 'Return to shelf C.';
  input.dispatchEvent(new Event('input'));
  assert.equal(group.hidden, false);
  submit();
  assert.equal(requests.length, 0);
  assert.equal(node('fixture-note').textContent, 'Fixture note: Return to shelf B.');
  assert.equal(part(field.shadowRoot, 'reason').textContent, 'Choose an edit type.');

  const correction = group.querySelectorAll('input').find((radio) => radio.value === 'correction');
  correction.checked = true;
  correction.dispatchEvent(new Event('change'));
  submit();
  assert.equal(requests.length, 1);
  const request = requests[0];
  assert.equal(request.tool, 'loan.save_note');
  assert.deepEqual(request.arguments, { loan_id: 'L-1', note: 'Return to shelf C.' });
  assert.equal(request.edits.length, 1);
  const [{ time, ...edit }] = request.edits;
  assert.deepEqual(edit, { field: 'note', type: 'correction', old_value: 'Return to shelf B.', new_value: 'Return to shelf C.',
    actor: { type: 'human', id: 'desk-reader' } });
  assert.equal(new Date(time).toISOString(), time);
  assert.deepEqual(JSON.parse(node('edit-record').textContent), request.edits);
  assert.equal(node('fixture-note').textContent, 'Fixture note: Return to shelf C.');
  assert.equal(part(root, 'status').textContent, 'Pending');
  await settle();
  assert.equal(part(root, 'status').textContent, 'Done: The loan note was saved.');
});

test('chapter 19 shares a declared gap across groups and finds a mistyped token', async (t) => {
  const { node } = await loadPage(t, '19');
  const html = sample('19-loan-desk.html');
  assert.match(html, /<article class="loan-group" id="message"/);
  assert.match(html, /<section class="loan-group" aria-labelledby="note-heading"/);
  assert.match(html, /<small id="fixture-note"><\/small>/);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(node('fixture-note').textContent, 'Fixture note: Return to shelf B.');
  assert.equal(node('renewal').children[0].action.confirm.label, 'Confirm renewal');

  const tokens = read(new URL('src/tokens/tokens.css', ROOT));
  const names = new Set([...tokens.matchAll(/^\s*(--mu-[a-z0-9-]+):/gm)].map(([, name]) => name));
  const unknown = (css) => [...css.matchAll(/var\((--mu-[a-z0-9-]+)/g)].map(([, name]) => name).filter((name) => !names.has(name));
  const style = sample('19-loan-desk.css');
  assert.match(style, /gap: var\(--mu-space-2\);/);
  assert.deepEqual(unknown(style), []);
  assert.deepEqual(unknown(style.replace('--mu-space-2', '--mu-space-9')), ['--mu-space-9']);
});

test('chapter 20 changes appearance while the same renewal waits for its receipt', async (t) => {
  const { node, root } = await loadPage(t, '20');
  const [renew] = node('renewal').children;
  const mode = node('color-mode');
  const density = node('density');
  assert.equal(root.attributes.has('data-mu-mode'), false);
  assert.equal(root.attributes.get('data-mu-density'), 'comfortable');
  click(part(renew.shadowRoot, 'button'));
  click(part(renew.shadowRoot, 'accept'));
  await settle();
  const key = renew.action.key;

  for (const modeValue of ['light', 'dark', '']) {
    mode.value = modeValue;
    mode.dispatchEvent(new Event('change'));
    assert.equal(root.attributes.get('data-mu-mode'), modeValue || undefined);
  }
  density.value = 'compact';
  density.dispatchEvent(new Event('change'));
  assert.equal(root.attributes.get('data-mu-density'), 'compact');
  assert.equal(node('renewal').children[0], renew);
  assert.equal(renew.action.key, key);
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Pending: No receipt came back.');
  click(part(renew.shadowRoot, 'retry'));
  await settle();
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Done: Return Tide tables by 2026-05-20.');
});

test('chapter 21 names its controls and gives the skip link a heading outside the Tab order', async (t) => {
  const { node } = await loadPage(t, '21');
  const html = sample('21-loan-desk.html');
  assert.match(html, /<a href="#renewal-heading">Skip to loan actions<\/a>/);
  assert.match(html, /<section class="loan-group" aria-labelledby="renewal-heading">\s*<h3 id="renewal-heading" tabindex="-1">Loan actions<\/h3>/);
  for (const [id, name] of [['color-mode', 'Color mode'], ['density', 'Density']]) {
    assert.ok(html.includes(`<label for="${id}">${name}</label>`));
    assert.equal(node(id).tag, 'select');
  }
  const [renew] = node('renewal').children;
  assert.equal(part(renew.shadowRoot, 'button').textContent, 'Renew');
  const [form] = node('note-editor').children;
  assert.equal(part(form.shadowRoot, 'form').attributes.get('aria-label'), 'Loan note for Tide tables');
});
