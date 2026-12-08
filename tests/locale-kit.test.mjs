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
const { el, setText } = await import('../src/render/dom.js');
const tree = (node) => (node.tag === '#text' ? node.data : [node.tag, node.attributes, ...node.children.map(tree)]);

setLocale('he-IL', { texts: { 'action.cancel': 'ביטול', 'action.retry_name': 'ניסיון חוזר: {name}', 'action.pending': 'ממתין',
  'action.waiting': 'ממתין לחיבור.', 'action.service': 'שירות: {service}.' } });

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
