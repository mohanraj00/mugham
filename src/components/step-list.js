// A list of next steps in the order of the fill (mohanraj00/mugham#350). The page declares each step in code. A fill
// names only declared steps, so a model cannot add a step, a date or an action. The kit sorts nothing and reads no clock.
import { t, valueText } from '../locale.js';
import { MuElement } from '../primitives/base.js';
import { authorLine, between, el, setText, sheet, showsText, textNodes } from '../render/dom.js';
import { BINDING_KEYS, bindingErrors } from '../actions/action.js';
import { CONTRACTS } from '../render/registry.js';
import { watchConnect } from '../session.js';

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DATE = /^[1-9]\d{3}-\d{2}-\d{2}$/;
const DATE_TIME = /^([1-9]\d{3}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;
export const STEP_STATES = Object.freeze(['to_do', 'in_progress', 'late', 'done', 'skipped']);
const STEP_KEYS = ['id', 'title', 'state', 'reason', 'actor', 'due', 'action'];
const MAX_STEPS = 50;
// A step shows a busy action until its receipt comes back or its confirm step closes.
const BUSY = new Set(['pending', 'confirm']);
const STATE_TEXT = Object.freeze({
  to_do: 'step_list.to_do', in_progress: 'step_list.in_progress', late: 'step_list.late', done: 'step_list.done', skipped: 'step_list.skipped',
});

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max) => typeof value === 'string' && value.length > 0 && [...value].length <= max;
const isDay = (text) => {
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
};
// A due date is a date with no time, or a date and a time with a time zone.
export const isDue = (value) => typeof value === 'string'
  && (DATE.test(value) ? isDay(value) : Boolean(DATE_TIME.exec(value)) && isDay(DATE_TIME.exec(value)[1]));

// The errors of a declaration of the page, with the path of each value.
export function declarationErrors(value) {
  if (!isObject(value)) return ['the declaration must be an object'];
  const errors = [];
  for (const key of Object.keys(value)) {
    if (key !== 'empty' && key !== 'steps') errors.push(`${key}: is not a key of a declaration`);
  }
  if (!isText(value.empty, 200)) errors.push('empty: must be a text of 1 to 200 characters');
  if (!Array.isArray(value.steps)) return [...errors, 'steps: must be a list'];
  if (value.steps.length > MAX_STEPS) return [...errors, `steps: more than ${MAX_STEPS} items`];
  const ids = new Set();
  for (const [index, step] of value.steps.entries()) {
    const at = `steps[${index}]`;
    if (!isObject(step)) {
      errors.push(`${at}: must be an object`);
      continue;
    }
    for (const key of Object.keys(step)) {
      if (!STEP_KEYS.includes(key)) errors.push(`${at}.${key}: is not a key of a step`);
    }
    if (typeof step.id !== 'string' || !ID.test(step.id)) errors.push(`${at}.id: must be 1 to 64 letters, digits, ".", "_" or "-" that start with a letter or a digit`);
    else if (ids.has(step.id)) errors.push(`${at}.id: is not unique`);
    else ids.add(step.id);
    if (!isText(step.title, 120)) errors.push(`${at}.title: must be a text of 1 to 120 characters`);
    if (!STEP_STATES.includes(step.state)) errors.push(`${at}.state: must be one of ${STEP_STATES.join(', ')}`);
    if (step.reason !== undefined && !isText(step.reason, 200)) errors.push(`${at}.reason: must be a text of 1 to 200 characters`);
    if (step.actor !== undefined && !isText(step.actor, 80)) errors.push(`${at}.actor: must be a text of 1 to 80 characters`);
    if (step.due !== undefined && !isDue(step.due)) errors.push(`${at}.due: must be a date, or a date and a time with a time zone`);
    if (step.state === 'late' && step.due === undefined) errors.push(`${at}.state: a late step needs a due date`);
    if (step.action !== undefined) {
      const action = step.action;
      const keys = isObject(action) ? Object.keys(action).filter((key) => !BINDING_KEYS['action-button'].includes(key)) : [];
      const found = [...bindingErrors(action), ...keys.map((key) => `${key} is not a key of an action button binding`)];
      if (isObject(action) && action.label === undefined) found.push('the label is necessary');
      errors.push(...found.map((error) => `${at}.action: ${error}`));
    }
  }
  return errors;
}

// The checks of a fill that the contract cannot express: each ID names a declared step. defined is true when the page
// defined mu-action-button, which shows the action of a step.
export function stepListErrors(data, declared, defined) {
  if (!declared) return ['data.steps: the page declared no steps'];
  const byId = new Map(declared.steps.map((step) => [step.id, step]));
  const errors = data.steps.flatMap((id, index) => (byId.has(id) ? [] : [`data.steps[${index}]: names no step that the page declared`]));
  if (!errors.length && !defined && data.steps.some((id) => byId.get(id).action)) {
    errors.push('data.steps: a step has an action, but the page did not define mu-action-button');
  }
  return errors;
}

const freeze = (value) => {
  if (value !== null && typeof value === 'object') {
    for (const item of Object.values(value)) freeze(item);
    Object.freeze(value);
  }
  return value;
};

// The fill of the action button of a step. Its values agree with the binding.
const buttonFill = ({ label, description, icon, display }) => ({
  component: 'action-button', version: CONTRACTS['action-button'].version,
  data: { label, ...(description === undefined ? {} : { description }), ...(icon === undefined ? {} : { icon }), ...(display === undefined ? {} : { display }) },
});

// Write a text only if it changes, so that a screen reader does not say it again.
const show = (node, ...parts) => {
  if (!showsText(node, ...parts)) setText(node, ...parts);
};

const STEP_LIST_CSS = sheet(`
  :host { display: block; min-inline-size: 0; color: var(--mu-color-text); font: var(--mu-type-body); }
  [part="label"] { margin: 0 0 var(--mu-space-1); font-weight: var(--mu-type-weight-strong); overflow-wrap: anywhere; }
  [part="label"]:focus { outline: 2px solid var(--mu-color-focus); outline-offset: 2px; }
  [part="authorship"], [part="empty"] { margin: 0 0 var(--mu-space-1); overflow-wrap: anywhere; }
  [part="authorship"] { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
  [part="list"] { display: grid; gap: var(--mu-space-2); margin: 0; padding: 0; list-style: none; }
  [part="step"] {
    display: grid; gap: var(--mu-space-1); padding: var(--mu-space-2); min-inline-size: 0;
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2); overflow-wrap: anywhere;
  }
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; gap: var(--mu-space-2); }
  [part="title"] { font-weight: var(--mu-type-weight-strong); }
  [part="state"] { font: var(--mu-type-caption); }
  [part="step"][data-step-state="late"] [part="state"] { color: var(--mu-color-danger); font-weight: var(--mu-type-weight-strong); }
  [part="step-reason"], [part="actor"], [part="due"] { margin: 0; color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
  [part="action"] { margin-block-start: var(--mu-space-1); }
  [part="announcement"] {
    position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
  }
  [hidden] { display: none !important; }
  @media (forced-colors: active) {
    [part="step"] { border-color: CanvasText; }
    [part="authorship"], [part="step-reason"], [part="actor"], [part="due"], [part="step"][data-step-state="late"] [part="state"] { color: CanvasText; }
  }
`);

export class MuStepList extends MuElement {
  static component = 'step-list';
  static styles = [STEP_LIST_CSS];
  #declaration = null;
  #view = null;
  // The element of each step, by ID. A refused fill keeps them, so a pending action keeps its key.
  #rows = new Map();
  // The title and the state of each shown step after the last fill, for the polite status.
  #seen = null;

  // The page declares the steps. A model cannot set this value. A new declaration applies at the next fill.
  get declaration() {
    return this.#declaration;
  }

  set declaration(value) {
    const errors = declarationErrors(value);
    if (errors.length) throw new TypeError('declaration: ' + errors.join('; '));
    this.#declaration = freeze(structuredClone(value));
  }

  check(data) {
    return stepListErrors(data, this.#declaration, Boolean(globalThis.customElements?.get('mu-action-button')));
  }

  state(data) {
    return data.steps.length === 0 && ![...this.#rows.values()].some(busy) ? 'empty' : 'default';
  }

  refuse(errors) {
    this.#view = null;
    this.#seen = null;
    super.refuse(errors);
  }

  render(data) {
    const first = this.#view === null;
    this.#view ??= {
      label: el('p', { part: 'label', id: 'label', tabindex: '-1' }),
      byline: el('p', { part: 'authorship' }),
      list: el('ul', { part: 'list', role: 'list', 'aria-labelledby': 'label' }),
      empty: el('p', { part: 'empty' }),
      announcement: el('div', { part: 'announcement', role: 'status', 'aria-live': 'polite' }),
    };
    const { label, byline, list, empty, announcement } = this.#view;
    const declared = this.#declaration;
    show(label, data.label);
    show(byline, authorLine(this.fill.slots.authorship));
    const active = this.shadowRoot.activeElement;
    const byId = new Map(declared.steps.map((step) => [step.id, step]));
    const next = new Map();
    for (const id of data.steps) {
      const entry = this.#rows.get(id) ?? makeRow();
      updateRow(entry, byId.get(id));
      next.set(id, entry);
    }
    // A step with a pending action or an open confirm step stays after the steps of the fill until the action ends.
    let lost = false;
    for (const [id, entry] of this.#rows) {
      if (next.has(id)) continue;
      if (busy(entry)) next.set(id, entry);
      else {
        if (active && entry.row.contains(active)) lost = true;
        entry.row.remove();
      }
    }
    let before = null;
    for (const { row } of [...next.values()].reverse()) {
      // Move the other rows around the row with the focus, so that it stays in the DOM and keeps the focus.
      const focused = active && row.contains(active);
      if (!focused && (row.parentNode !== list || row.nextElementSibling !== before)) list.insertBefore(row, before);
      before = row;
    }
    this.#rows = next;
    list.hidden = next.size === 0;
    empty.hidden = next.size !== 0;
    show(empty, declared.empty);

    const now = new Map([...next].map(([id, { step }]) => [id, { title: step.title, state: step.state }]));
    const changes = first || !this.#seen ? [] : changesOf(this.#seen, now, declared.empty);
    this.#seen = now;
    // Keep the live region in the DOM. Write each change of a fill together.
    if (changes.length) setText(announcement, ...between(changes, '. '));
    // The step with the focus left the list, so the focus goes to the name of the list.
    if (lost) queueMicrotask(() => label.focus());
    return first ? [label, byline, list, empty, announcement] : null;
  }
}

function busy(entry) {
  return Boolean(entry.button && BUSY.has(entry.button.dataset.state));
}

function makeRow() {
  const title = el('span', { part: 'title' });
  const state = el('span', { part: 'state' });
  const meta = el('div', { class: 'meta' });
  const action = el('div', { part: 'action' });
  action.hidden = true;
  const row = el('li', { part: 'step' }, el('div', { class: 'row' }, title, state), meta, action);
  return { row, title, state, meta, action, button: null, actionKey: 'null', step: null };
}

function updateRow(entry, step) {
  show(entry.title, step.title);
  show(entry.state, t(STATE_TEXT[step.state]));
  entry.row.dataset.stepState = step.state;
  const old = entry.step;
  if (!old || old.reason !== step.reason || old.actor !== step.actor || old.due !== step.due) {
    entry.meta.replaceChildren(...[
      step.reason === undefined ? null : el('p', { part: 'step-reason' }, t('step_list.reason', { text: step.reason })),
      step.actor === undefined ? null : el('p', { part: 'actor' }, t('step_list.actor', { actor: step.actor })),
      step.due === undefined ? null : el('p', { part: 'due' }, ...textNodes('step_list.due', {
        date: timeOf(step.due),
      })),
    ].filter(Boolean));
  }
  entry.step = step;
  // The action of a step is a normal action button. Its state is separate from the state of the step. While the
  // action is busy, the step keeps the same button, so a new binding applies at the first fill after the end.
  const key = JSON.stringify(step.action ?? null);
  if (key === entry.actionKey || busy(entry)) return;
  const before = entry.button?.action;
  entry.button?.remove();
  entry.button = null;
  entry.actionKey = key;
  if (step.action) {
    const button = document.createElement('mu-action-button');
    button.action = step.action;
    button.action.keepStop(before);
    button.fill = buttonFill(step.action);
    entry.button = button;
    entry.action.append(button);
  }
  entry.action.hidden = !entry.button;
}

// The due date as text in a time element. The declaration check accepts only a date or a date and a time with a zone.
function timeOf(due) {
  const node = el('time', {}, valueText(due, { format: DATE.test(due) ? 'date' : 'date-time' }));
  node.setAttribute('datetime', due);
  return node;
}

// The polite status of a new fill: each new state, each added step, each removed step, a new order and an empty list.
function changesOf(before, now, emptyText) {
  const changes = [];
  for (const [id, { title, state }] of now) {
    if (!before.has(id)) changes.push(t('step_list.added', { title }));
    else if (before.get(id).state !== state) changes.push(t('step_list.change', { title, state: t(STATE_TEXT[state]) }));
  }
  for (const [id, { title }] of before) {
    if (!now.has(id)) changes.push(t('step_list.removed', { title }));
  }
  const kept = (map, other) => [...map.keys()].filter((id) => other.has(id));
  if (kept(before, now).join('\n') !== kept(now, before).join('\n')) changes.push(t('step_list.order'));
  if (now.size === 0 && before.size !== 0) changes.push(emptyText);
  return changes;
}

// Defines only mu-step-list. The define() of src/components/index.js defines it with mu-action-button, which shows the
// action of a step.
export function define(registry = customElements) {
  for (const [name, element] of [['mu-step-list', MuStepList]]) {
    if (!registry.get(name)) registry.define(name, watchConnect(element));
  }
}
