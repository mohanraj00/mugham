// In-page checks of the kit texts in a locale (docs/contracts/locale.md). tools/browser_check.mjs loads this page in each
// media mode and reads window.muChecks. The expected results come from mohanraj00/mugham#316: a kit text shows its
// translation with its language, a key with no translation shows the English text, and the data of the page does not change.
import { define } from '../../src/components/index.js';
import { mount, setLocale } from '../../src/kit.js';

setLocale('de-DE', {
  texts: {
    'action.retry': 'Erneut versuchen',
    'action.retry_name': 'Erneut versuchen: {name}',
    'action.pending': 'Ausstehend',
    'action.no_receipt': 'Es kam keine Quittung zurück.',
    'bound.model_text': 'Modelltext',
    'refusal.reason': 'Dieser Inhalt entspricht nicht den Regeln der Anwendung.',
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
window.muChecks = { mode: new URLSearchParams(location.search).get('mode') || 'light', results };
