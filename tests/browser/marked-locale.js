// A page in a marked test locale: each translation is the English text between « and ». Each text of the page is in upper case.
// Thus a lowercase letter that is not in a marked text is a kit text with no key (docs/contracts/locale.md).
// tools/browser_check.mjs loads this page in each media mode and reads window.muChecks.
import { MuImage } from '../../src/components/index.js';
import { define } from '../../src/thread/index.js';
import { bindSource, captureReplay, fill, kitTexts, mount, setLocale } from '../../src/kit.js';
import { showReplay } from '../../src/replay/show.js';

const TAG = 'en-x-marked';
const mark = (text) => `«${text}»`;
setLocale(TAG, { texts: Object.fromEntries(Object.entries(kitTexts()).map(([key, text]) => [key, typeof text === 'string' ? mark(text)
  : Object.fromEntries(Object.entries(text).map(([form, words]) => [form, mark(words)]))])) });
define();
MuImage.allowedOrigins = [location.origin];

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: String(detail) });
const stage = document.getElementById('stage');
const ACTOR = { type: 'agent', id: 'A-1', name: 'GARDEN AGENT' };
const CITATION = { source: 'TRAY RULES', locator: 'https://EXAMPLE.ORG/' };
const NAMES = ['aria-label', 'aria-valuetext', 'aria-roledescription', 'title', 'placeholder', 'alt'];

const all = (node) => [node, ...[...node.childNodes].flatMap(all), ...(node.shadowRoot ? all(node.shadowRoot) : [])];
const part = (node, name) => all(node).find((item) => item.getAttribute?.('part') === name);
const parts = (node, name) => all(node).filter((item) => item.getAttribute?.('part') === name);
const click = (node) => node.dispatchEvent(new Event('click', { bubbles: true, composed: true }));
const lowercase = (text) => /[a-z]/.test(text);

// A text node of a kit text is in an element with the marked language. The option of a select has only a plain text.
function unmarked(text) {
  let words = text;
  for (let before = ''; before !== words;) [before, words] = [words, words.replace(/«[^«»]*»/g, '')];
  return lowercase(words);
}
function inLocale(node) {
  for (let at = node.parentNode; at?.getAttribute; at = at.parentNode) if (at.getAttribute('lang')) return at.getAttribute('lang') === TAG;
  return false;
}
// The errors for a developer in a refusal have no key.
function inDetails(node) {
  for (let at = node.parentNode; at?.getAttribute; at = at.parentNode) if (at.getAttribute('part') === 'details') return true;
  return false;
}
function noKey(root) {
  return all(root).flatMap((node) => {
    if (node.nodeType === 3) return unmarked(node.data) && !inLocale(node) && !inDetails(node) ? [node.data] : [];
    return NAMES.map((name) => node.getAttribute?.(name)).filter((value) => value && unmarked(value));
  });
}

const field = (name, data) => fill(name, { label: 'NOTE', name: 'note', ...data });
const DATES = { earliest: '2028-01-01', latest: '2028-02-01' };
const RICH = fill('rich-text', { blocks: [fill('rich-heading', { level: 1, content: [fill('rich-span', { text: 'CARE' })] }),
  fill('rich-code', { text: 'WATER' })] });
const CASES = {
  card: [{ title: 'TRAY A1', summary: 'DRY', date: '2028-01-01', collapsible: true, facts: [fill('fact', { label: 'BED', value: '4' })] }, { slots: { citation: CITATION } }],
  'card closed': [{ title: 'TRAY A2', collapsible: true, collapsed: true }],
  'card-grid': [{ label: 'TRAYS', cards: [fill('card', { title: 'TRAY A3', collapsible: true })], collapse_controls: true }],
  'card-grid empty': [{ label: 'TRAYS', cards: [] }],
  citation: [{ quote: 'DRY' }, { slots: { citation: CITATION } }],
  'citation empty': [{ quote: 'DRY' }],
  excerpt: [{ passage: 'WATER THE TRAY', span_start: 0, span_end: 5, clamp: 1 }, { slots: { citation: CITATION } }],
  diff: [{ title: 'PLAN', parts: [fill('diff-part', { title: 'BEDS', changes: [fill('diff-change', { label: 'A', change: 'added', after: '1' }),
    fill('diff-change', { label: 'B', change: 'removed', before: '1' }), fill('diff-change', { label: 'C', change: 'changed', before: '1', after: '' }),
    fill('diff-change', { label: 'D', change: 'unchanged', before: '1', after: '1' })] }), fill('diff-part', { title: 'PATHS', changes: [] })] }],
  'diff empty': [{ title: 'PLAN', parts: [] }],
  table: [{ label: 'TRAYS', columns: ['NAME'], rows: [fill('table-row', { cells: ['A1'], status: 'DRY' })], status_values: ['DRY'], sort_key: 0 }],
  'table empty': [{ label: 'TRAYS', columns: ['NAME'], rows: [] }],
  chart: [{ title: 'FEES', type: 'bar', units: 'EUR', x_label: 'BED', y_label: 'FEE', categories: ['A1', 'A2'], series: [fill('chart-series', { label: 'FEE', values: [1, 2] })] }],
  image: [{ url: '/examples/media/floor-plan.svg', alt: 'TRAY', width: 4, height: 4 }],
  pagination: [{ label: 'PAGES', page: 2, page_count: 9 }],
  steps: [{ label: 'STEPS', labels: ['A', 'B', 'C'], current: 1 }],
  progress: [{ label: 'WATER', maximum: 4, value: 1 }],
  'progress unknown': [{ label: 'WATER', maximum: 4 }],
  toast: [{ message: 'SAVED', kind: 'error' }],
  'service-status': [{ services: [{ label: 'PUMP', state: 'up', checked: '10:00' }, { label: 'LAMP', state: 'refused', reason: 'NO KEY', group: 'EAST' },
    { label: 'FAN', state: 'unreachable' }] }],
  'run-steps': [{ label: 'RUN', steps: [{ id: 'A', name: 'READ', state: 'done', tool_name: 'READ', tool_arguments: '{}', tool_result: '1' },
    { id: 'B', name: 'SORT', state: 'failed', detail: kitTexts()['run.stopped'] }, { id: 'C', name: 'WRITE', state: 'running' }, { id: 'D', name: 'SEND', state: 'pending' }] }],
  plan: [{ label: 'PLAN', tasks: ['pending', 'in_progress', 'done', 'failed', 'skipped'].map((state, id) => ({ id: `T${id}`, name: 'TASK', state })) }],
  'action-queue': [{ label: 'WAITING', actions: ['queued', 'sent', 'stalled', 'rejected'].map((state, key) => fill('queued-action', { key: `K${key}`, label: 'RENEW', state, queued: '10:00' })),
    recovery: [fill('queued-action', { key: 'K9', label: kitTexts()['queue.saved_unreadable'], state: 'unreadable' })] }],
  'action-queue message': [{ label: 'WAITING', actions: [fill('queued-action', { key: 'K0', label: 'RENEW', state: 'queued', message: kitTexts()['queue.earlier'] })] }],
  'action-queue empty': [{ label: 'WAITING', actions: [] }],
  'rich-text': [RICH.data],
  'range-field': [{ label: 'BEDS', value: [1, 2], minimum: 0, maximum: 4, step: 1 }],
  'multi-choice-field': [{ label: 'BEDS', choices: Array.from({ length: 9 }, (_, index) => `B${index}`), value: ['B1'], min_items: 1, max_items: 3 }],
  'date-range-field': [{ label: 'DATES', value: ['2028-01-02', '2028-01-03'], ...DATES }],
  'time-field': [{ label: 'TIME', value: '10:00', earliest: '09:00', latest: '11:00' }],
  'date-time-field': [{ label: 'TIME', value: '2028-01-02T10:00', time_zone: 'Etc/UTC' }, { skip: ['Etc/UTC'] }],
  'select-field': [{ label: 'BED', choices: ['A1', 'A2'] }],
  'toggle-field': [{ label: 'WATER', display: 'switch' }],
  'rich-text-field': [{ label: 'NOTE', value: RICH }],
};
for (const state of ['ready', 'stale', 'empty', 'error']) {
  CASES[`source-status ${state}`] = [{ label: 'LOANS', state, checked: '10:00', ...(state === 'error' ? { reason: kitTexts()['source.failed'] } : {}) }];
}
for (const state of ['pending', 'passed', 'failed', 'unknown']) CASES[`status ${state}`] = [{ state, text: 'CHECK' }];

function show(name, data, { skip = [], ...options } = {}) {
  const node = mount(name.split(' ')[0], data, { actor: ACTOR, parent: stage, ...options });
  check(`marked: ${name} shows its fill`, node.dataset.state !== 'refused', all(node).map((item) => item.data ?? '').join(' '));
  return { node, skip };
}
const clean = (name, node, skip = []) => {
  // A refused fill shows only the refusal texts, so it must not pass as a different state.
  if (node.fill === null && name !== 'a refusal') check(`marked: ${name} is not refused`, false, all(node).map((item) => item.data ?? '').join(' '));
  // The kit shows the address of a citation in its standard form.
  const found = noKey(node).filter((text) => text !== 'https://example.org/' && unmarked(skip.reduce((rest, word) => rest.replaceAll(word, ''), text)));
  check(`marked: each kit text of ${name} has a key`, !found.length, found.join(' | '));
};

// The wait, the result and the exits of an action.
function action() {
  const node = mount('action-button', { label: 'RENEW' }, { parent: stage });
  node.action = { tool: 'loan.renew', label: 'RENEW', arguments: {}, confirm: { message: 'RENEW?', label: 'YES' } };
  let sent;
  node.addEventListener('mu-action', (event) => { sent = event.detail; });
  click(part(node, 'button'));
  clean('a confirm step', node);
  click(part(node, 'accept'));
  for (const wait of ['queued', 'stalled']) {
    node.hold({ key: sent.key, wait, tries: 1 });
    clean(`a ${wait} action`, node);
  }
  node.receipt({ id: sent.id, ok: false, message: 'FULL', service: 'DESK', code: 'E1', reference: 'R1' });
  clean('a refused action', node);
}

function forms() {
  const editable = { note: 'NOTE' };
  const form = mount('editable-form', { title: 'LOAN', fields: [field('number-field', { value: 1, minimum: 0, maximum: 4, typed: true })], submit_label: 'SAVE' }, { actor: ACTOR, parent: stage });
  form.action = { tool: 'loan.save', title: 'LOAN', label: 'SAVE', arguments: {}, editable, typed: ['note'], editor: { type: 'human', id: 'P-1' } };
  clean('an editable form', form);
  const card = mount('form-card', { title: 'LOAN', sections: [fill('form-section', { title: 'BEDS', lines: [fill('form-line', { field: field('field', {}) }),
    fill('form-line', { read_only: true, field: fill('field', { label: 'BED', name: 'bed' }) })] })], submit_label: 'SAVE' }, { actor: ACTOR, parent: stage });
  clean('a form card', card);
  click(parts(card, 'value')[0]);
  clean('an open editor of a form card', card);
}

function approval() {
  const node = mount('approval-queue', { label: 'APPROVALS', items: [] }, { actor: ACTOR, parent: stage });
  clean('an empty approval queue', node);
  node.fill = fill('approval-queue', { label: 'APPROVALS', items: [{ id: 'M', title: 'MOVE', summary: 'EAST' }] }, { slots: { authorship: ACTOR } });
  clean('an approval queue with no binding', node);
  const decision = (tool) => ({ tool, arguments: {}, confirm: { message: 'SURE?', label: 'YES' } });
  node.bind('M', { approve: decision('tray.approve'), reject: decision('tray.reject') });
  let sent;
  node.addEventListener('mu-action', (event) => { sent = event.detail; });
  clean('an approval queue', node);
  click(parts(node, 'button')[0]);
  clean('an open decision', node);
  click(part(node, 'accept'));
  clean('a pending decision', node);
  node.receipt({ id: sent.id, ok: true });
  clean('a decision', node);
}

async function sources() {
  const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'open', type: 'boolean' }, { name: 'state', type: 'enum', values: ['DRY', 'WET'] }];
  const rows = [{ id: 'L1', title: 'MOSS', open: true, state: 'DRY' }, { id: 'L2', title: 'FERN', open: false, state: 'WET' }];
  bindSource(stage, 'loans', { columns, key: 'id', rows });
  const names = ['title', 'open', 'state'];
  const view = { sort: { column: 'title', order: 'ascending' }, page: { size: 1, index: 0 } };
  const label = 'LOANS';
  const nodes = {
    'a table with a source': mount('table', { label, columns: ['TITLE', 'OPEN', 'STATE'], source: { source: 'loans', columns: names, view } }, { actor: ACTOR, parent: stage }),
    'a table with groups': mount('table', { label, columns: ['TITLE', 'OPEN', 'STATE'], source: { source: 'loans', columns: names, view: { group: { column: 'state' }, expand: { key: 'L1' } } } }, { actor: ACTOR, parent: stage }),
    'a card grid with a source': mount('card-grid', { label, labels: ['TITLE', 'OPEN', 'STATE'], source: { source: 'loans', columns: names, view } }, { actor: ACTOR, parent: stage }),
    'a data grid with a source': mount('data-grid', { label, columns: [fill('data-grid-column', { key: 'title', label: 'TITLE', type: 'text' })], source: { source: 'loans', columns: ['title'] } }, { actor: ACTOR, parent: stage }),
  };
  for (const [name, node] of Object.entries(nodes)) clean(`${name} that loads`, node);
  await new Promise((done) => setTimeout(done, 50));
  for (const [name, node] of Object.entries(nodes)) {
    check(`marked: ${name} shows its rows`, all(node).some((item) => item.data?.includes('MOSS') || item.data?.includes('FERN')), node.dataset.state);
    // A column with no label shows its name, which is data of the page.
    clean(name, node, columns.map((column) => column.name));
  }
}

async function messages() {
  const thread = document.createElement('mu-thread');
  stage.append(thread);
  const metadata = { mugham: { actor: ACTOR } };
  for (const event of [{ type: 'RUN_STARTED', threadId: 'T', runId: 'R' }, { type: 'TEXT_MESSAGE_START', messageId: 'M1', role: 'assistant', metadata },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'M1', delta: 'DRY' }, { type: 'TEXT_MESSAGE_END', messageId: 'M1' },
    { type: 'TEXT_MESSAGE_START', messageId: 'M2', role: 'assistant', metadata }, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'M2', delta: 'WET' },
    { type: 'RUN_ERROR', message: 'STOP', code: 'E1' }]) thread.push(event);
  await new Promise((done) => setTimeout(done, 150));
  check('marked: a thread shows its messages', parts(thread, 'list')[0].childNodes.length >= 2);
  clean('a thread', thread);
  const card = mount('card', { title: 'TRAY A9' }, { actor: ACTOR, parent: stage });
  const { record, errors } = captureReplay(card, {});
  check('marked: the kit makes a replay record', record, errors?.join());
  const box = document.createElement('div');
  stage.append(box);
  const replay = showReplay(box, record, { theme: 'default' });
  check('marked: the replay shows', replay.state === 'full', replay.errors.join());
  // The names of the theme, the locale and the components in the record details are data of the page.
  clean('a replay', box, ['default', TAG, 'card', 'fact', 'UTC']);
  // The record has the English texts of the kit: the notice of an unknown part and the label of the run steps.
  const stored = document.createElement('div');
  stage.append(stored);
  const steps = fill('run-steps', { label: 'Run steps (2 earlier steps not shown)', steps: [{ id: 'S', name: 'DIG', state: 'done' }] }, { slots: { authorship: ACTOR } });
  const message = showReplay(stored, { ...record, contracts: { 'run-steps': steps.version }, content: { kind: 'message', messageId: 'M3', actor: ACTOR,
    parts: [{ type: 'notice', text: kitTexts()['refusal.part_type'] }, { type: 'component', fill: steps }] } }, { theme: 'default' });
  check('marked: the replay of a message shows', message.state === 'full' && parts(stored, 'step').length === 1, message.errors.join());
  clean('a replay of a message', stored, ['default', TAG, 'run-steps', 'UTC']);
  const refused = document.createElement('div');
  stage.append(refused);
  showReplay(refused, {});
  clean('a refused replay', refused);
}

async function run() {
  for (const [name, [data, options]] of Object.entries(CASES)) {
    const { node, skip } = show(name, data, options);
    clean(name, node, skip);
  }
  const refused = mount('card', { title: 'TRAY A0' }, { actor: ACTOR, parent: stage });
  refused.fill = { component: 'card', version: '1.0.0', data: { script: 'X' } };
  clean('a refusal', refused);
  action();
  forms();
  approval();
  await sources();
  await messages();
  // The check must find a text with no key.
  const missed = document.createElement('p');
  missed.append('Retry');
  stage.append(missed);
  check('marked: the check finds a text with no key', noKey(missed).join() === 'Retry');
  missed.remove();
}

const target = mount('button', { label: 'Keyboard target' }, { parent: document.getElementById('keyboard') });
let presses = 0;
target.addEventListener('mu-press', () => { presses += 1; });
window.muPresses = () => presses;

try {
  await run();
} catch (error) {
  check('the checks ran with no error', false, error && error.stack);
}
// The form checks moved the focus. Put the Tab start point before the keyboard target.
const start = document.createElement('span');
start.tabIndex = -1;
target.before(start);
start.focus();
window.muChecks = { mode: new URLSearchParams(location.search).get('mode') || 'light', results };
