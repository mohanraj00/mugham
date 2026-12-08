// The kit texts in the nodes and in the action state, with one locale for the file (mohanraj00/mugham#316).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ActionState, outcomeParts, outcomeText } from '../src/actions/action.js';
import { setLocale, validateFill } from '../src/kit.js';
import { t } from '../src/locale.js';
import { CONTRACTS } from '../src/render/registry.js';
import { missingParts } from '../src/replay/record.js';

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
  'source.failed': 'המקור נכשל.', 'run.steps': 'ש'.repeat(300), 'queue.same_key': 'הפעולה כבר בתור.', 'replay.no_image': 'חסר חלק.', 'replay.no_value': 'חסר חלק.',
  'author.full': 'מאת {name} ({type}, {id})', 'author.agent': 'סוכן', 'action.not_sent': 'הפעולה לא נשלחה' } });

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

// docs/contracts/locale.md: a message that is equal to a kit sentence shows its translation, also next to a service or a code.
test('a kit sentence with a service or a code shows its translation with its language', () => {
  const service = 'שירות: \u2068Seed orders\u2069.';
  const parts = outcomeParts('Waiting for a connection.', 'Seed orders', 'E1');
  assert.deepEqual(parts.map(String), ['ממתין לחיבור.', ' ', service, ' ', 'Code: \u2068E1\u2069.']);
  assert.deepEqual([parts[0].lang, parts[0].dir], ['he-IL', 'rtl']);
  assert.equal(outcomeText('Waiting for a connection.', '', 'E1'), 'ממתין לחיבור. Code: \u2068E1\u2069.');
  // A translation with no mark at its end gets a period before the service.
  assert.equal(outcomeText('The action was not sent.', 'Seed orders'), `הפעולה לא נשלחה. ${service}`);
  for (const message of ['', null, undefined]) assert.equal(outcomeText(message, 'Seed orders'), service);
  // Each other message is a text of the service.
  for (const message of ['Waiting for a connection', 'The tray is full.']) {
    const [lead] = outcomeParts(message, 'Seed orders');
    assert.equal(lead, message.replace(/\.?$/, '.'));
  }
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

test('a second request with a kept key gives the English sentence, and a person sees the translation', async () => {
  const store = memoryStore();
  const open = () => openQueue({ send: async () => ({ ok: true }), principal: 'member-1', store, online: () => false, events: null, locks: null });
  const action = new ActionState();
  action.bind({ tool: 'library.renew', label: 'Renew' });
  const request = action.start();
  const first = await open();
  first.perform(request, { action, hold: () => true });
  while (!first.entries[0]?.message) await new Promise((done) => setTimeout(done, 1));
  await first.close();
  const second = await open();
  const receipt = await second.perform(request);
  assert.equal(receipt.message, 'The queue has an action with this key.');
  action.receipt({ ...receipt, id: request.id, key: request.key });
  assert.equal(action.outcome, 'הפעולה כבר בתור.');
  await second.close();
});

test('two omissions of a replay with the same translation are two reasons', () => {
  const author = { type: 'agent', id: 'a-1' };
  const card = { component: 'card', version: '1.0.0', data: { title: 'Tray', facts: [{ component: 'fact', version: '1.0.0', data: { label: 'Bed', value: { bind: 'bed' } } }] } };
  const image = { component: 'image', version: '1.0.0', data: { url: 'https://example.org/a.png', alt: 'Tray' } };
  const record = { theme: 'default', contracts: { card: '1.0.0', fact: '1.0.0', image: '1.0.0' }, sources: [], fixed: [],
    content: { kind: 'arrange', region: 'answer', items: [card, image, image].map((fill) => ({ ...fill, slots: { authorship: author } })) } };
  const { asText, reasons } = missingParts(record);
  assert.equal(asText.size, 3);
  assert.deepEqual(reasons.map(String), ['חסר חלק.', 'חסר חלק.']);
});

test('the label of the run steps is an English string in the limit of the fill', () => {
  const push = (label, count) => {
    const steps = createRunSteps({ actor: { type: 'agent', id: 'a-1' }, label });
    steps.push({ type: 'RUN_STARTED', threadId: 't', runId: 'r' });
    let event;
    for (let index = 0; index < count; index += 1) [event] = steps.push({ type: 'STEP_STARTED', stepName: `Search ${index}` });
    assert.deepEqual(validateFill(event.content.fill), []);
    return event.content.fill.data.label;
  };
  const shown = CONTRACTS['run-steps'].data.steps.max_items;
  assert.equal(push(undefined, 1), 'Run steps');
  assert.equal(push(undefined, shown + 1), 'Run steps (1 earlier step not shown)');
  assert.equal(push(undefined, shown + 2), 'Run steps (2 earlier steps not shown)');
  assert.equal([...push('x'.repeat(300), 1)].length, 80);
  const long = push('x'.repeat(300), shown + 2);
  assert.ok([...long].length === 80 && long.endsWith(' (2 earlier steps not shown)'), long);
});
