// In-page checks of the kit texts in a locale (docs/contracts/locale.md). tools/browser_check.mjs loads this page in each
// media mode and reads window.muChecks. The expected results come from mohanraj00/mugham#316: a kit text shows its
// translation with its language, a key with no translation shows the English text, and the data of the page does not change.
import { define } from '../../src/components/index.js';
import { fill, mount, setLocale, surface } from '../../src/kit.js';

setLocale('de-DE', {
  texts: {
    'action.retry': 'Erneut versuchen',
    'action.retry_name': 'Erneut versuchen: {name}',
    'action.pending': 'Ausstehend',
    'action.no_receipt': 'Es kam keine Quittung zurück.',
    'action.service': 'Dienst: {service}.',
    'bound.model_text': 'Modelltext',
    'refusal.reason': 'Dieser Inhalt entspricht nicht den Regeln der Anwendung.',
    'upload.to_upload': { one: '{count} Datei zum Hochladen.', other: '{count} Dateien zum Hochladen.' },
  },
});
define();

const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: String(detail) });
const stage = document.getElementById('stage');
const ACTOR = { type: 'agent', id: 'a-garden', name: 'Garden agent' };
// The language of a text is the lang attribute of its nearest element. A text of the page has none in the kit element.
const langOf = (node) => node?.querySelector('[lang]')?.getAttribute('lang') ?? null;

const part = (node, name) => node.shadowRoot.querySelector(`[part="${name}"]`);

// An action that waits with no receipt, so it shows a retry and a cancel.
function stalled(label) {
  const node = mount('action-button', { label }, { parent: stage });
  node.action = { tool: 'library.change', label, arguments: { loan_id: 'L-0001' } };
  let sent = null;
  node.addEventListener('mu-action', (event) => { sent = event.detail; });
  part(node, 'button').click();
  node.hold({ key: sent.key, wait: 'stalled', tries: 1 });
  return { node, sent };
}

// The receipt of a service has the words of the service and a kit text with its language. An isolated element has the name of the service.
const REFUSAL = { ok: false, message: 'The tray is full', service: 'Seed orders' };
const RECEIPT = 'The tray is full. Dienst: Seed orders.';
const translated = (node) => [...node.querySelectorAll('[lang="de-DE"]')].map((item) => item.textContent).join('');
const named = (node) => [...node.querySelectorAll('bdi')].some((item) => item.textContent === 'Seed orders');

// In a surface with values, the layout parts of a compose tree show the mark of a model text.
function composeChecks() {
  const root = document.createElement('div');
  const area = document.createElement('section');
  area.dataset.muRegion = 'answer';
  root.append(area);
  stage.append(root);
  const desk = surface(root, { actor: ACTOR, values: { beds: { value: '4', label: 'Beds', meaning: 'bed-count' } },
    compose: [{ name: 'answer', allow: ['stack', 'tabs', 'card'], children: { stack: ['card'], tabs: ['card'] }, max_depth: 2, max_nodes: 4 }] });
  const show = (name, data) => desk.compose({ compose: 'answer', root: { ...fill(name, data), children: [fill('card', { title: 'Tray C3' })] } });
  for (const [name, data, caption] of [['stack', { label: 'Beds to water' }, 'Modelltext Beds to water'],
    ['tabs', { label: 'Views', tabs: [{ name: 'beds', label: 'Beds' }] }, 'Modelltext']]) {
    const errors = show(name, data);
    const shown = errors.length ? null : part(area.children[0], 'caption');
    check(`locale: the mark of a ${name} in a compose tree shows the translation with its language`, shown?.textContent === caption
      && translated(shown) === 'Modelltext', errors.map(({ message }) => message).join() || shown?.innerHTML);
  }
}

function uploadChecks() {
  const label = 'Attach notes';
  const node = mount('upload', { label }, { actor: ACTOR, parent: stage,
    action: { tool: 'garden.attach', arguments: { tray: 'A1' }, label, accept: ['.txt'], max_size: 1000, max_files: 2 } });
  const limits = part(node, 'limits');
  check('locale: the limits of an upload with no translation show in English with their language', limits.textContent === 'Accepted types: .txt. Each file: 1 kB maximum. 2 files maximum.'
    && translated(limits) === '' && langOf(limits) === 'en', limits.innerHTML);
  let sent = null;
  node.addEventListener('mu-upload', (event) => { sent = event.detail; });
  const files = new DataTransfer();
  files.items.add(new File(['water'], 'note.txt', { type: 'text/plain' }));
  const input = node.shadowRoot.querySelector('input[type="file"]');
  input.files = files.files;
  input.dispatchEvent(new Event('change'));
  const summary = part(node, 'status').querySelector('p');
  check('locale: a text with a count shows its plural form with its language and an isolated count', summary.textContent === '1 Datei zum Hochladen.'
    && translated(summary) === ' Datei zum Hochladen.' && summary.querySelector('bdi')?.textContent === '1', summary.innerHTML);
  part(node, 'send').click();
  node.receipt({ id: sent.id, ...REFUSAL });
  const state = part(node, 'state');
  check('locale: the receipt of an upload shows the kit text with its language', state.textContent === 'Not done: ' + RECEIPT
    && translated(state) === 'Dienst: .' && named(state), state.innerHTML);
  check('locale: the next summary with no translation shows in English with its language', summary.textContent === 'Not done: 1 file.'
    && translated(summary) === '' && langOf(summary) === 'en', summary.innerHTML);
}

function gridChecks() {
  const node = mount('data-grid', { label: 'Tray plan', columns: [fill('data-grid-column', { key: 'note', label: 'Note', type: 'text' })],
    rows: [fill('data-grid-row', { key: 'a1', label: 'Tray A1', cells: [fill('text-cell', { value: 'Dry' })] })] }, { actor: ACTOR, parent: stage,
    action: { tool: 'garden.set_note', arguments: { plan: 'P1' }, title: 'Tray plan', rows: { a1: 'Tray A1' }, columns: { note: { label: 'Note', type: 'text' } } } });
  let sent = null;
  node.addEventListener('mu-action', (event) => { sent = event.detail; });
  const enter = (target) => target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  const cell = node.shadowRoot.querySelector('tbody td');
  cell.focus();
  enter(cell);
  const editor = node.shadowRoot.querySelector('td input');
  editor.value = 'Wet';
  enter(editor);
  node.hold({ key: sent.key, wait: 'stalled' });
  const pending = part(node, 'pending');
  check('locale: the wait of a data grid shows the kit sentence with its language', pending.textContent === 'Ausstehend: Es kam keine Quittung zurück.'
    && translated(pending) === 'AusstehendEs kam keine Quittung zurück.', pending.innerHTML);
  node.receipt({ id: sent.id, ...REFUSAL });
  const status = part(node, 'status');
  check('locale: the receipt of a data grid shows the kit text with its language', status.textContent === 'Not done: Tray A1, Note. ' + RECEIPT
    && translated(status) === 'Dienst: .' && named(status), status.innerHTML);
}

function approvalChecks() {
  const node = mount('approval-queue', { label: 'Tray approvals', items: [{ id: 'move', title: 'Move the tray', summary: 'Put the tray on the east shelf.' }] },
    { actor: ACTOR, parent: stage });
  const decision = (tool) => ({ tool, arguments: { tray: 'B1' }, confirm: { message: 'Is the decision correct?', label: 'Confirm' } });
  node.bind('move', { approve: decision('garden.approve_move'), reject: decision('garden.reject_move') });
  const sent = [];
  node.addEventListener('mu-action', (event) => sent.push(event.detail));
  const [approve, reject] = node.shadowRoot.querySelectorAll('mu-action-button');
  const send = (control) => {
    part(control, 'button').click();
    part(control, 'accept').click();
  };
  send(approve);
  node.receipt({ id: sent[0].id, ...REFUSAL });
  const [state, announcement] = [part(node, 'state'), part(node, 'announcement')];
  check('locale: a refused decision shows the kit text with its language', state.textContent === 'Not done: ' + RECEIPT && translated(state) === 'Dienst: .' && named(state), state.innerHTML);
  check('locale: the announcement of a decision has the same words and language', announcement.textContent === 'Move the tray: Not done: ' + RECEIPT
    && translated(announcement) === 'Dienst: .', announcement.innerHTML);
  send(reject);
  node.receipt({ id: sent[1].id, ok: true, message: 'The tray stays', service: 'Seed orders' });
  check('locale: a decision that is done shows the kit text with its language', state.textContent === 'Rejected: The tray stays. Dienst: Seed orders.'
    && translated(state) === 'Dienst: .', state.innerHTML);
  check('locale: the name of the approval mark is plain text', part(node, 'approval-mark')?.getAttribute('aria-label') === 'Approval: Rejected: The tray stays. Dienst: Seed orders.', state.innerHTML);
}

function run() {
  // The accessibility check of the runner reads the names of this action.
  stalled('Reserve');
  const { node: renew, sent } = stalled('Renew');
  const status = renew.shadowRoot.querySelector('[role="status"]');
  const [retry, cancel] = [part(renew, 'retry'), part(renew, 'cancel')];
  check('locale: the state and the kit sentence show the translation', status.textContent === 'Ausstehend: Es kam keine Quittung zurück.', status.textContent);
  check('locale: a control shows the translation with its language', retry.textContent === 'Erneut versuchen' && langOf(retry) === 'de-DE', retry.outerHTML);
  check('locale: the accessible name is plain text with the label of the page', retry.getAttribute('aria-label') === 'Erneut versuchen: Renew');
  check('locale: a key with no translation shows the English text with its language', cancel.textContent === 'Cancel' && langOf(cancel) === 'en', cancel.outerHTML);
  check('locale: the label of the page has no language of the kit', part(renew, 'button').textContent === 'Renew' && langOf(part(renew, 'button')) === null);
  renew.receipt({ id: sent.id, ok: false, message: 'The loan has a reservation' });
  check('locale: the message of a service stays as it is', status.textContent === 'Not done: The loan has a reservation', status.textContent);
  check('locale: the message of a service shows in an isolated element', status.querySelector('bdi')?.textContent === 'The loan has a reservation', status.innerHTML);

  const refused = mount('card', { title: 'Tray A1' }, { actor: ACTOR, parent: stage });
  refused.fill = { component: 'card', version: '1.0.0', data: { script: 'x' } };
  check('locale: a refusal shows the translation, and the English next step', part(refused, 'reason').textContent === 'Dieser Inhalt entspricht nicht den Regeln der Anwendung.'
    && langOf(part(refused, 'reason')) === 'de-DE' && langOf(part(refused, 'next')) === 'en', refused.shadowRoot.textContent);

  const card = mount('card', { title: 'Tray B2', summary: 'Water the tray.' }, { actor: ACTOR, parent: stage, bound: {},
    values: { beds: { value: '4', label: 'Beds', meaning: 'bed-count' } } });
  check('locale: the mark of a model text shows the translation, and the text does not change', part(card, 'model-mark')?.textContent === 'Modelltext'
    && card.shadowRoot.textContent.includes('Water the tray.'), card.shadowRoot.textContent);

  composeChecks();
  uploadChecks();
  gridChecks();
  approvalChecks();

  let late = '';
  try {
    setLocale('fr-FR');
  } catch (error) {
    late = error.name;
  }
  check('locale: the kit refuses a new locale after it showed a text', late === 'TypeError', late);
}

const target = mount('button', { label: 'Keyboard target' }, { parent: document.getElementById('keyboard') });
let presses = 0;
target.addEventListener('mu-press', () => { presses += 1; });
window.muPresses = () => presses;

try {
  run();
} catch (error) {
  check('the checks ran with no error', false, error && error.stack);
}
// The grid checks moved the focus. Put the Tab start point before the keyboard target.
const start = document.createElement('span');
start.tabIndex = -1;
target.before(start);
start.focus();
window.muChecks = { mode: new URLSearchParams(location.search).get('mode') || 'light', results };
