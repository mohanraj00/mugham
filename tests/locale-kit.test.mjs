// The kit texts in the nodes and in the action state, with one locale for the file (mohanraj00/mugham#316).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ActionState } from '../src/actions/action.js';
import { setLocale } from '../src/kit.js';
import { t } from '../src/locale.js';

// The smallest document that el() and setText() need.
class Node {
  constructor(tag) { Object.assign(this, { tag, attributes: {}, children: [] }); }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  set textContent(value) { this.children = value === '' ? [] : [document.createTextNode(value)]; }
  get textContent() { return this.tag === '#text' ? this.data : this.children.map((child) => child.textContent).join(''); }
}
const document = { createElement: (tag) => new Node(tag), createTextNode: (data) => Object.assign(new Node('#text'), { data }) };
Object.assign(globalThis, { Node, document, CSSStyleSheet: class { replaceSync() {} } });
const { el, setText, showsText, textNodes } = await import('../src/render/dom.js');
const { memoryStore, openQueue, queueFill } = await import('../src/offline/queue.js');
const { read, statusFill } = await import('../src/offline/source.js');
const { createRunSteps } = await import('../src/envelope/run-steps-events.js');
const tree = (node) => (node.tag === '#text' ? node.data : [node.tag, node.attributes, ...node.children.map(tree)]);

setLocale('he-IL', { texts: { 'action.cancel': 'ביטול', 'action.retry_name': 'ניסיון חוזר: {name}', 'action.pending': 'ממתין',
  'action.waiting': 'ממתין לחיבור.', 'action.service': 'שירות: {service}.',
  'source.failed': 'המקור נכשל.', 'run.steps': 'ש'.repeat(300), 'author.full': 'מאת {name} ({type}, {id})', 'author.agent': 'סוכן' } });

test('a kit text has its language and its direction, and the data of the page has none', () => {
  assert.deepEqual(tree(el('button', {}, t('action.cancel'))), ['button', {}, ['span', { lang: 'he-IL', dir: 'rtl' }, 'ביטול']]);
  assert.deepEqual(tree(el('button', {}, t('action.retry'))), ['button', {}, ['span', { lang: 'en', dir: 'ltr' }, 'Retry']]);
  assert.deepEqual(tree(el('p', {}, 'Renew')), ['p', {}, 'Renew']);
  assert.deepEqual(tree(el('p', {}, t('action.retry_name', { name: 'Renew' }))), ['p', {},
    ['span', { dir: 'rtl' }, ['span', { lang: 'he-IL' }, 'ניסיון חוזר: '], ['bdi', {}, 'Renew']]]);
});

test('a kit text in a kit text keeps its own language', () => {
  const node = el('p');
  setText(node, t('action.status', { state: t('action.pending'), message: ['Tray A1'] }));
  assert.deepEqual(tree(node), ['p', {}, ['span', { dir: 'ltr' }, ['span', { lang: 'he-IL', dir: 'rtl' }, 'ממתין'], ['span', { lang: 'en' }, ': '], ['bdi', {}, 'Tray A1']]]);
  setText(node, '');
  assert.deepEqual(tree(node), ['p', {}]);
});

test('an accessible name is the plain text', () => {
  const { attributes } = el('button', { 'aria-label': t('action.cancel') });
  assert.equal(attributes['aria-label'], 'ביטול');
});

test('the outcome of an action translates the kit sentence and not the message of the service', () => {
  const action = new ActionState();
  action.bind({ tool: 'library.renew', label: 'Renew' });
  const first = action.start();
  action.hold({ key: first.key, wait: 'queued' });
  // The state keeps the English sentence, so a stored record and an event stay the same in each locale.
  assert.equal(action.message, 'Waiting for a connection.');
  assert.equal(action.outcome, 'ממתין לחיבור.');
  action.receipt({ key: first.key, ok: false, message: 'The tray is full', service: 'Seed orders' });
  assert.equal(action.outcome, 'The tray is full. שירות: \u2068Seed orders\u2069.');
});

test('a value can be a node with its own style', () => {
  const name = el('span', { class: 'author-name' }, 'Ana');
  const [node] = textNodes('author.full', { name, type: t('author.agent'), id: 'a-1' });
  assert.deepEqual(tree(node), ['span', { dir: 'rtl' }, ['span', { lang: 'he-IL' }, 'מאת '], ['bdi', {}, ['span', { class: 'author-name' }, 'Ana']],
    ['span', { lang: 'he-IL' }, ' ('], ['span', { lang: 'he-IL', dir: 'rtl' }, 'סוכן'], ['span', { lang: 'he-IL' }, ', '], ['bdi', {}, 'a-1'], ['span', { lang: 'he-IL' }, ')']]);
});

test('the kit compares a shown text without the marks that isolate a value', () => {
  const node = el('p');
  setText(node, t('action.retry_name', { name: 'Renew' }));
  assert.equal(showsText(node, t('action.retry_name', { name: 'Renew' })), true);
  assert.equal(showsText(node, t('action.retry_name', { name: 'Return' })), false);
});

test('the queue and a source keep the English sentences, and a request has no translation', async () => {
  const queue = await openQueue({ send: async () => ({ ok: true }), principal: 'member-1', store: memoryStore(), online: () => false,
    events: null, locks: null });
  const action = new ActionState();
  action.bind({ tool: 'library.renew', label: 'Renew' });
  const request = action.start();
  assert.doesNotMatch(JSON.stringify(request), /[\u0590-\u05ff]/);
  queue.perform(request, { action, hold: () => true });
  while (!queue.entries[0]?.message) await new Promise((done) => setTimeout(done, 1));
  assert.equal(queueFill('Loans', queue.entries).data.actions[0].data.message, 'Waiting for a connection.');
  await queue.close();
  const result = await read({ list: () => { throw new Error('x'); } }, { list: {} });
  assert.equal(statusFill('Loans', result).data.reason, 'The source failed.');
});

test('the default label of the run steps is a plain string in the limit of the fill', () => {
  const steps = createRunSteps({ actor: { type: 'agent', id: 'a-1' } });
  steps.push({ type: 'RUN_STARTED', threadId: 't', runId: 'r' });
  const [event] = steps.push({ type: 'STEP_STARTED', stepName: 'Search' });
  const { label } = event.content.fill.data;
  assert.equal(typeof label, 'string');
  assert.ok([...label].length < 300 && label.startsWith('שש'));
});
