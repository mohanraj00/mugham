// One request of the application before it goes (catalog/README.md#disclosure-card). Only page code fills the card. The
// person agrees or declines, and the request of that decision has a digest of the data that the card shows.
import TEXTS from '../locale/texts.json' with { type: 'json' };
import { t } from '../locale.js';
import { MuElement } from '../primitives/base.js';
import { el, setText, sheet, textNodes } from '../render/dom.js';
import { bindingErrors } from '../actions/action.js';
import { PERSON, watchConnect } from '../session.js';
import { openLocator, safeLocator } from '../render/locator.js';
import { APPROVAL_CONTROL, BLOCK_ACTION } from './pending.js';

export const SERIALIZATION = 'mu-disclosure-card/1';
const ACTION_KEYS = ['tool', 'arguments'];
// Each text is a key.
const DECISIONS = Object.freeze({
  agree: { label: 'disclosure.agree', result: 'disclosure.agreed', state: 'agreed' },
  decline: { label: 'disclosure.decline', result: 'disclosure.declined', state: 'declined' },
});
const FORMS = Object.freeze({ exact: 'disclosure.exact', generalized: 'disclosure.generalized', token: 'disclosure.token' });
const STARTS = Object.freeze({ generalized: 'disclosure.generalized_start', token: 'disclosure.token_start' });

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// The text that the digest covers. It has each value that the card shows, in a fixed order.
export function serialize(data) {
  const content = data.fields ? ['fields', data.fields.map(({ label, form, value }) => [label, form, value ?? null])]
    : ['text', data.text, (data.spans ?? []).map(({ start, end, form }) => [start, end, form])];
  return JSON.stringify([SERIALIZATION, data.purpose, data.destination, data.route, data.retention ?? null,
    data.contract_ref ?? null, data.contract_locator ?? null, ...content]);
}

// The SHA-256 of the serialization in 64 hexadecimal digits, or null if the page has no secure context.
export async function disclosureDigest(data) {
  const { subtle } = globalThis.crypto ?? {};
  if (!subtle) return null;
  const bytes = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(serialize(data))));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// The checks of a fill that the contract cannot express.
export function disclosureErrors(data) {
  const errors = [];
  // A half of a surrogate pair has no UTF-8 form, so two different texts could have one digest.
  const broken = (value) => (typeof value === 'string' ? /\p{Surrogate}/u.test(value)
    : value !== null && typeof value === 'object' && Object.values(value).some(broken));
  if (broken(data)) errors.push('data: a text has a half of a surrogate pair');
  if (data.contract_locator !== undefined) {
    if (data.contract_ref === undefined) errors.push('data.contract_locator: needs contract_ref');
    if (!safeLocator(data.contract_locator)) errors.push('data.contract_locator: must be an https: address with no user name');
  }
  for (const [index, { form, value }] of (data.fields ?? []).entries()) {
    if (form === 'token' && value !== undefined) errors.push(`data.fields[${index}].value: a token has no value`);
    if (form !== 'token' && value === undefined) errors.push(`data.fields[${index}].value: a required field is missing`);
  }
  if (data.spans && data.text === undefined) errors.push('data.spans: needs text');
  else if (data.spans) {
    const length = [...data.text].length;
    let last = 0;
    for (const [index, { start, end }] of data.spans.entries()) {
      if (end <= start) errors.push(`data.spans[${index}].end: must be after start`);
      else if (end > length) errors.push(`data.spans[${index}].end: is after the end of the text`);
      if (start < last) errors.push(`data.spans[${index}].start: must not be before the end of the earlier span`);
      last = Math.max(last, end);
    }
  }
  return errors;
}

// The errors of the two actions of the page.
export function actionsErrors(value) {
  if (!isObject(value)) return ['must be an object with agree and decline'];
  const errors = Object.keys(value).filter((key) => !Object.hasOwn(DECISIONS, key)).map((key) => `${key}: is not an action of the card`);
  for (const kind of Object.keys(DECISIONS)) {
    const binding = value[kind];
    if (!isObject(binding)) {
      errors.push(`${kind}: must be an object with a tool`);
      continue;
    }
    for (const key of Object.keys(binding)) if (!ACTION_KEYS.includes(key)) errors.push(`${kind}.${key}: the card permits only tool and arguments`);
    errors.push(...bindingErrors(binding).map((error) => `${kind}: ${error}`));
    if (isObject(binding.arguments) && Object.hasOwn(binding.arguments, 'shown')) errors.push(`${kind}.arguments.shown: the card gives this argument`);
  }
  return errors;
}

const DISCLOSURE_CSS = sheet(`
  :host { display: block; min-inline-size: 0; color: var(--mu-color-text); font: var(--mu-type-body); overflow-wrap: anywhere; }
  section { display: grid; gap: var(--mu-space-2); padding: var(--mu-space-3); border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
    background: var(--mu-color-surface); }
  p, ol, ul { margin: 0; }
  ol { padding-inline-start: 1.5em; }
  ul { padding: 0; list-style: none; }
  [part="label"], .heading, [part="state"] { font-weight: var(--mu-type-weight-strong); }
  [part="label"]:focus { outline: 2px solid var(--mu-color-focus); outline-offset: 2px; }
  [part="retention"], [part="contract"], [part="legend"], [part="form"] { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
  [part="field"] { display: grid; grid-template-columns: minmax(0, 1fr) auto; column-gap: var(--mu-space-2); padding-block: var(--mu-space-1);
    border-block-start: 1px solid var(--mu-color-border); }
  [part="value"] { grid-column: 1 / -1; white-space: pre-wrap; unicode-bidi: isolate; }
  [part="text"] { padding: var(--mu-space-2); border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2); white-space: pre-wrap;
    unicode-bidi: isolate; max-block-size: 24rem; overflow: auto; }
  [part="text"]:focus-visible { outline: 2px solid var(--mu-color-focus); outline-offset: 2px; }
  mark { background: none; color: inherit; text-decoration: underline dotted 2px; text-underline-offset: 3px; }
  mark[data-form="token"] { text-decoration-style: double; }
  [part="contract-open"] { font: inherit; min-block-size: var(--mu-size-control); padding-inline: var(--mu-space-2); cursor: pointer;
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2); background: transparent; color: var(--mu-color-text); }
  .decisions { display: flex; flex-wrap: wrap; align-items: start; gap: var(--mu-space-2); }
  :host([data-state="error"]) [part="state"] { color: var(--mu-color-danger); }
  :host([data-state="done"][data-decision="agreed"]) [part="state"] { color: var(--mu-color-success); }
  .hidden-text { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; user-select: none; }
  @media (forced-colors: active) {
    section, [part="text"], [part="field"] { border-color: CanvasText; }
    [part="contract-open"] { color: ButtonText; border-color: ButtonText; }
    [part="retention"], [part="contract"], [part="legend"], [part="form"] { color: CanvasText; }
  }
`);

const hidden = (...text) => el('span', { class: 'hidden-text' }, ...text);

function fieldRow({ label, form, value }) {
  return el('li', { part: 'field' }, el('span', {}, label), el('span', { part: 'form' }, t(FORMS[form])),
    el('span', { part: 'value' }, form === 'token' ? t('disclosure.no_value') : value));
}

// The text with a mark on each span. A screen reader gets the start and the end of each mark as text.
function markedText(text, spans) {
  const points = [...text];
  const nodes = [];
  let at = 0;
  for (const { start, end, form } of spans) {
    const mark = el('mark', { part: 'span' }, hidden(t(STARTS[form]), ' '), points.slice(start, end).join(''), hidden(' ', t('disclosure.span_end'), ' '));
    mark.dataset.form = form;
    nodes.push(points.slice(at, start).join(''), mark);
    at = end;
  }
  return [...nodes, points.slice(at).join('')].filter((node) => node !== '');
}

export class MuDisclosureCard extends MuElement {
  static component = 'disclosure-card';
  static styles = [DISCLOSURE_CSS];
  // The data and the decision of one person never show to the next person.
  static clearFillOnSessionChange = true;
  #actions = null;
  // The data that shows now, its nodes and the button of each decision.
  #data = null;
  #view = null;
  #buttons = null;
  #states = {};
  // A fill, a refusal or new actions that came while a decision is pending. They apply after its end.
  #later = null;
  // A digest of earlier data must not bind the buttons of newer data.
  #round = 0;

  [PERSON]() {
    this.#round += 1;
    for (const button of Object.values(this.#buttons ?? {})) button[PERSON]();
    this.#actions = this.#data = this.#view = this.#buttons = this.#later = null;
    this.#states = {};
    delete this.dataset.decision;
  }

  // The page binds the two decisions in code: { agree, decline }, each with a tool and fixed arguments.
  get actions() {
    return this.#actions;
  }

  set actions(value) {
    const errors = value === null ? [] : actionsErrors(value);
    if (errors.length) throw new TypeError('actions: ' + errors.join('; '));
    this.#actions = value === null ? null : Object.freeze(Object.fromEntries(Object.keys(DECISIONS).map((kind) =>
      [kind, Object.freeze({ tool: value[kind].tool, arguments: Object.freeze(structuredClone(value[kind].arguments ?? {})) })])));
    if (!this.#data) return;
    if (this.#busy) this.#later ??= { data: this.#data };
    else this.#show(this.#data);
  }

  // none, pending, agreed, declined or not_done. Only a receipt gives agreed, declined and not_done.
  get decision() {
    return this.dataset.decision ?? (this.#busy ? 'pending' : this.dataset.state === 'error' ? 'not_done' : 'none');
  }

  get #busy() {
    return Object.values(this.#states).includes('pending');
  }

  // Each action checks the id and the key of its own request.
  receipt(value) {
    return Object.values(this.#buttons ?? {}).find(({ action }) => action.matches(value))?.receipt(value) ?? false;
  }

  check(data) {
    const errors = disclosureErrors(data);
    if (!errors.length && !globalThis.customElements?.get('mu-action-button')) errors.push('the page did not define mu-action-button');
    return errors;
  }

  state() {
    return this.#busy ? 'pending' : 'disabled';
  }

  // The shown data stays until the receipt of a pending decision, also if the new fill is not valid.
  refuse(errors) {
    if (this.#busy) {
      this.#later = { errors };
      return;
    }
    this.#round += 1;
    this.#data = this.#view = this.#buttons = null;
    this.#states = {};
    delete this.dataset.decision;
    super.refuse(errors);
  }

  render(data) {
    if (this.#busy) this.#later = { data };
    else this.#show(data);
    return null;
  }

  #show(data, note = '') {
    const focused = Boolean(this.shadowRoot.activeElement);
    this.#round += 1;
    this.#data = data;
    this.#later = null;
    this.#states = {};
    delete this.dataset.decision;
    this.dataset.state = 'disabled';
    const label = el('p', { part: 'label', id: 'label', tabindex: '-1' }, data.purpose);
    const controls = el('div', { class: 'decisions' });
    // The live region stays in the DOM, so a screen reader says each change.
    const state = this.#view?.state ?? el('p', { part: 'state', role: 'status', 'aria-live': 'polite' });
    this.#view = { state, note };
    this.#buttons = this.#actions ? Object.fromEntries(Object.keys(DECISIONS).map((kind) => [kind, this.#button(kind, data.purpose)])) : null;
    if (this.#buttons) controls.append(...Object.values(this.#buttons));
    const section = el('section', { role: 'region', 'aria-labelledby': 'label' }, label,
      el('p', { part: 'destination' }, ...textNodes('disclosure.destination', { destination: data.destination })),
      el('p', { class: 'heading', id: 'route' }, t('disclosure.route')),
      el('ol', { part: 'route', role: 'list', 'aria-labelledby': 'route' }, ...data.route.map((hop, index) => el('li', {},
        hidden(t('disclosure.hop', { number: index + 1, count: data.route.length }), ' '), el('bdi', {}, hop)))),
      ...this.#content(data),
      el('p', { part: 'retention' }, ...(data.retention === undefined ? [t('disclosure.no_retention')]
        : textNodes('disclosure.retention', { retention: data.retention }))),
      this.#contract(data), state, controls);
    this.shadowRoot.replaceChildren(section);
    if (focused) label.focus();
    this.#say(this.#actions ? [t('disclosure.preparing')] : [t('disclosure.no_actions')]);
    if (this.#actions) this.#bind(this.#round, data);
  }

  #content(data) {
    const heading = el('p', { class: 'heading', id: 'content' }, t(data.fields ? 'disclosure.fields' : 'disclosure.text'));
    if (data.fields) return [heading, el('ul', { part: 'fields', role: 'list', 'aria-labelledby': 'content' }, ...data.fields.map((field) => fieldRow(field)))];
    // The text can scroll, so the keyboard must reach it.
    const marked = markedText(data.text, data.spans ?? []);
    return [heading, data.spans ? el('p', { part: 'legend' }, t('disclosure.legend')) : null,
      el('div', { part: 'text', role: 'group', tabindex: '0', 'aria-labelledby': 'content' }, ...marked)];
  }

  #contract({ contract_ref: name, contract_locator: locator }) {
    if (name === undefined) return null;
    const line = el('div', { part: 'contract' }, el('p', {}, ...textNodes('disclosure.contract', { name })));
    if (locator !== undefined) {
      const open = el('button', { type: 'button', part: 'contract-open' }, t('disclosure.open'));
      open.addEventListener('click', () => openLocator(this, locator));
      line.append(el('p', {}, safeLocator(locator).href), open);
    }
    return line;
  }

  #button(kind, purpose) {
    const { label } = DECISIONS[kind];
    const child = document.createElement('mu-action-button');
    child.setAttribute('exportparts', 'button: action-button-button, cancel: action-button-cancel, copy: action-button-copy, copy-status: action-button-copy-status, exit: action-button-exit, reference: action-button-reference, retry: action-button-retry');
    const title = el('span', { id: 'request-purpose' }, purpose);
    title.hidden = true;
    // The fill and the binding have the English label, because the offline queue stores it. The control shows the key.
    child[APPROVAL_CONTROL] = {
      title, label,
      nameControl(control, name) {
        control.id = 'decision-' + control.getAttribute('part');
        control.setAttribute('aria-label', name + ':');
        control.setAttribute('aria-labelledby', control.id + ' ' + title.id);
      },
      changed: (state, words, outcome) => this.#changed(child, kind, state, words, outcome),
    };
    child.fill = { component: 'action-button', version: '1.0.0', data: { label: TEXTS[label] } };
    return child;
  }

  async #bind(round, data) {
    const shown = await disclosureDigest(data).catch(() => null);
    if (round !== this.#round) return;
    if (shown === null) {
      this.#say([t('disclosure.insecure')]);
      return;
    }
    for (const [kind, { tool, arguments: args }] of Object.entries(this.#actions)) {
      this.#buttons[kind].action = { tool, arguments: { ...args, shown }, label: TEXTS[DECISIONS[kind].label] };
    }
  }

  #changed(button, kind, state, words, outcome) {
    if (this.#buttons?.[kind] !== button || state === 'disabled') return;
    const ended = this.#states[kind] === 'pending' && state !== 'pending';
    this.#states[kind] = state;
    const second = kind === 'agree' ? 'decline' : 'agree';
    // The button that the person did not use also reports a change, for example of the freshness. The card keeps its decision.
    if (['pending', 'done'].includes(this.#states[second])) return;
    this.#buttons[second][BLOCK_ACTION](state === 'pending' || state === 'done');
    // The second button must not hide the result of the first one.
    if (state === 'default' && !words.length && this.dataset.state === 'error') return;
    const { result, state: decision } = DECISIONS[kind];
    this.dataset.state = state;
    if (state === 'done') {
      this.dataset.decision = decision;
      words = [outcome.length ? t('action.status', { state: t(result), message: outcome }) : t(result)];
    }
    if (!words.length) words = this.#view.note ? [this.#view.note] : [t('disclosure.waiting')];
    this.#say(words);
    if (ended && this.#later) queueMicrotask(() => this.#apply(words));
  }

  // Shows what came while the decision was pending. The result of that decision is for the earlier data.
  #apply(words) {
    const later = this.#later;
    if (!later || this.#busy) return;
    this.#later = null;
    this.#states = {};
    if (later.errors) this.refuse(later.errors);
    else this.#show(later.data, t('disclosure.changed', { result: words.join('') }));
  }

  #say(words) {
    const { state } = this.#view;
    if (state.textContent !== words.join('')) setText(state, ...words);
  }
}

// Defines only mu-disclosure-card. The define() of src/components/index.js defines it with mu-action-button.
export function define(registry = customElements) {
  if (!registry.get('mu-disclosure-card')) registry.define('mu-disclosure-card', watchConnect(MuDisclosureCard));
}
