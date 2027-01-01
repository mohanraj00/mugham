// The input primitives of a form. Each one has a contract in catalog/.
// A field shows the reason of a value that its contract does not accept as text. A typed field asks for the
// edit type after a change (catalog/README.md, "Typed edits").
import { MuElement } from './base.js';
import { t } from '../locale.js';
import { el, setText, sheet } from '../render/dom.js';
import { BOUND_CSS, BoundView, bindingAt } from '../render/bound-view.js';
import { CATALOG } from '../render/catalog.js';
import { isDate, NUMBER } from '../render/validate.js';
import { PERSON } from '../session.js';
import { sameTypedData } from '../offline/typed-value.js';

let fieldCount = 0;

// The edit types of a typed field, with the keys of their label and their meaning.
const TYPES = [
  ['judgment', 'form.judgment', 'form.judgment_help'],
  ['correction', 'form.correction', 'form.correction_help'],
  ['override', 'form.override', 'form.override_help'],
];

// The form and the field group set this property to true on each field of a compact group (catalog/README.md, "Compact
// questions"). A fill of a choice field or of a yes or no field can also ask for it with data.compact.
export const COMPACT = Symbol('compact field');
// Shows the value of data as an edit of the person. The value of the fill stays the old value of the edit.
export const DRAFT = Symbol('draft of a field');
// Gives a field a new old value and keeps what the person typed.
export const REBASE = Symbol('old value of a field');
// The form supplies the closed state description in addition to the field's own reason and help.
export const FIELD_STATE_DESCRIPTION = Symbol('field state description');
// In a compact field, an explanation with more characters than this starts closed.
const SHORT_EXPLANATION = 200;

const FIELD_CSS = sheet(`
  :host { display: block; color: var(--mu-color-text); font: var(--mu-type-body); }
  .box { display: flex; flex-direction: column; gap: var(--mu-space-1); }
  input, textarea {
    font: var(--mu-type-body); color: var(--mu-color-text); background: var(--mu-color-surface);
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-1); padding: var(--mu-space-2);
    min-height: var(--mu-size-control);
  }
  textarea { min-height: 6rem; resize: vertical; }
  [aria-invalid="true"] { border-color: var(--mu-color-danger); border-width: 2px; }
  .hint { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
  .error { font: var(--mu-type-caption); color: var(--mu-color-danger); }
  .label, [part="label"], .option label { overflow-wrap: anywhere; }
  /* A long choice wraps beside its radio, not below it. */
  [part="choices"] > .option { flex-wrap: nowrap; }
  .explanation { display: block; margin: 0; font: var(--mu-type-caption); overflow-wrap: anywhere; }
  summary.explanation { color: var(--mu-color-text-muted); cursor: pointer; min-block-size: var(--mu-size-control);
    align-content: center; border-radius: var(--mu-radius-1); }
  fieldset {
    margin: 0; padding: var(--mu-space-2); border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-1);
    display: flex; flex-direction: column; gap: var(--mu-space-1);
  }
  fieldset[hidden] { display: none; }
  legend { font: var(--mu-type-caption); padding: 0 var(--mu-space-1); }
  legend.label { font: var(--mu-type-body); }
  /* The radio and its label are one target of 44 by 44 CSS pixels at the minimum. The row shows hover and pressed. */
  .option { display: flex; flex-wrap: wrap; align-items: center; min-height: var(--mu-size-control); border-radius: var(--mu-radius-1);
    transition: box-shadow var(--mu-motion-fast); }
  .option input { min-height: auto; margin: 0; inline-size: 1.25rem; block-size: 1.25rem; cursor: pointer; }
  .option label { display: inline-flex; align-items: center; min-height: var(--mu-size-control); min-width: var(--mu-size-control);
    padding-inline: var(--mu-space-2); cursor: pointer; }
  /* A disabled option shows no hover and no pressed state. */
  .option:hover:not(:has(:disabled)) { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent); }
  .option:active:not(:has(:disabled)) { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 14%, transparent); }
  .option:has(:disabled) :is(input, label) { cursor: not-allowed; }
  .option:has(:disabled) label { opacity: 0.6; }
  @media (forced-colors: active) {
    .explanation { color: CanvasText; }
    input, textarea, fieldset { border-color: FieldText; }
    .option:hover:not(:has(:disabled)) { outline: 1px solid Highlight; }
    .option:has(:disabled) label { color: GrayText; opacity: 1; }
    .hint, .error { color: CanvasText; }
  }
`);

// The radios of a compact question. The classes joined and inline come from fitChoices below.
export const COMPACT_CSS = sheet(`
  .question { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--mu-space-1); }
  .room { position: absolute; inset-inline: 0; inset-block-start: 0; block-size: 1em; visibility: hidden; pointer-events: none; }
  .answer { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--mu-space-1); align-items: start; }
  .answer [part="choices"] { display: flex; flex-direction: column; min-inline-size: 0; }
  [part="choice"] {
    display: flex; align-items: center; gap: var(--mu-space-2); min-inline-size: var(--mu-size-control); min-block-size: var(--mu-size-control);
    padding: var(--mu-space-1) var(--mu-space-2); border: 1px solid var(--mu-color-border); background: var(--mu-color-surface);
    overflow-wrap: anywhere; cursor: pointer; transition: box-shadow var(--mu-motion-fast);
  }
  [part="choice"] input { flex: none; margin: 0; min-height: 0; inline-size: 1rem; block-size: 1rem; accent-color: var(--mu-color-accent); cursor: inherit; }
  [part="choice"] + [part="choice"] { margin-block-start: -1px; }
  [part="choice"]:first-child { border-start-start-radius: var(--mu-radius-1); border-start-end-radius: var(--mu-radius-1); }
  [part="choice"]:last-child { border-end-start-radius: var(--mu-radius-1); border-end-end-radius: var(--mu-radius-1); }
  /* The row keeps its natural width, so fitChoices can see that it is wider than the question. */
  .joined .answer { grid-template-columns: max-content auto; justify-content: start; }
  .joined [part="choices"] { flex-direction: row; }
  .joined [part="choice"] { justify-content: center; white-space: nowrap; }
  .joined [part="choice"] + [part="choice"] { margin-block-start: 0; margin-inline-start: -1px; }
  .joined [part="choice"]:first-child { border-radius: 0; border-start-start-radius: var(--mu-radius-1); border-end-start-radius: var(--mu-radius-1); }
  .joined [part="choice"]:last-child { border-radius: 0; border-start-end-radius: var(--mu-radius-1); border-end-end-radius: var(--mu-radius-1); }
  .question.inline { grid-template-columns: minmax(0, 1fr) auto; column-gap: var(--mu-space-2); align-items: center; }
  .inline > .answer { grid-column: 2; grid-row: 1; }
  .inline:has(> .explanation, > div > details) > .answer { grid-row: 1 / span 2; }
  /* The selected choice has its radio mark, a stronger border and a background, so it is clear without color. */
  [part="choice"]:has(:checked) { position: relative; z-index: 1; border-color: var(--mu-color-accent); box-shadow: inset 0 0 0 1px var(--mu-color-accent);
    background: color-mix(in srgb, var(--mu-color-accent) 10%, var(--mu-color-surface)); }
  [part="choice"]:hover:not(:has(:disabled), :has(:checked)) { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent); }
  [part="choice"]:has(:focus-visible) { position: relative; z-index: 2; }
  [part="choice"]:has(:disabled) { cursor: not-allowed; }
  [part="choice"]:has(:disabled) > span { opacity: 0.6; }
  [part="clear"] {
    inline-size: var(--mu-size-control); block-size: var(--mu-size-control); padding: 0; border: 0; border-radius: var(--mu-radius-1);
    font: var(--mu-type-body); color: var(--mu-color-text-muted); background: transparent; cursor: pointer;
  }
  /* With no answer, the button keeps its place, so the choices do not move. */
  [part="clear"]:disabled { visibility: hidden; }
  .sr-only { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  @media (forced-colors: active) {
    [part="choice"] { border-color: ButtonText; }
    [part="choice"]:has(:checked) { border-color: Highlight; box-shadow: none; background: Highlight; color: HighlightText; forced-color-adjust: none; }
    [part="choice"]:has(:checked) input:focus-visible { outline-color: HighlightText; }
    [part="choice"]:hover:not(:has(:disabled), :has(:checked), :has(:focus-visible)) { outline: 1px solid Highlight; }
    [part="choice"]:has(:disabled) > span { color: GrayText; opacity: 1; }
    [part="clear"] { color: ButtonText; }
  }
`);

// Selects the layout of a compact question. The choices join in one row only if each one fits on its line. The row goes
// to the end of the question line if that makes the question shorter and leaves 8rem for its text.
function fitChoices(node, answer, many) {
  const set = (joined, inline) => {
    node.classList.toggle('joined', joined);
    node.classList.toggle('inline', inline);
  };
  set(false, false);
  if (many) return;
  const room = node.getBoundingClientRect().width;
  if (!room) return;
  set(true, false);
  const row = answer.lastElementChild.getBoundingClientRect();
  const first = answer.firstElementChild.getBoundingClientRect();
  const width = Math.max(row.right, first.right) - Math.min(row.left, first.left);
  if (width > room) {
    set(false, false);
    return;
  }
  const below = node.getBoundingClientRect().height;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  if (room - width < 8 * rem) return;
  set(true, true);
  if (node.getBoundingClientRect().height > below) set(true, false);
}

// The radios of a compact question, with the button that removes the answer. choices is a list of { value, text }.
// Returns { node, group, radios, descriptionId }.
export function compactChoices(element, data, id, choices, start) {
  const label = el('span', { id: id + '-label', class: 'label', part: 'label' }, data.label);
  const status = el('span', { id: id + '-answer', class: 'sr-only', role: 'status', part: 'answer-status' });
  const radios = choices.map(({ value }, index) => {
    const radio = el('input', { type: 'radio', id: `${id}-${index}`, name: id });
    radio.value = value;
    radio.checked = value === start;
    return radio;
  });
  const group = el('div', { id, role: 'radiogroup', 'aria-labelledby': label.id, part: 'choices' },
    ...radios.map((radio, index) => el('label', { part: 'choice', for: radio.id }, radio, el('span', {}, choices[index].text))));
  const clear = el('button', { type: 'button', part: 'clear', 'aria-label': t('field.clear', { label: data.label }) }, el('span', { 'aria-hidden': 'true' }, '×'));
  const show = () => {
    const answered = radios.some((radio) => radio.checked);
    clear.disabled = !answered || Boolean(data.disabled);
    setText(status, answered ? '' : t('field.unanswered'));
  };
  for (const radio of radios) radio.addEventListener('change', () => { show(); element.changedValue(); });
  clear.addEventListener('click', () => {
    if (clear.disabled) return;
    for (const radio of radios) radio.checked = false;
    // The focus moves before the button goes, so it stays in the field.
    radios[0].focus();
    show();
    element.showProblem();
    element.changedValue();
  });
  show();
  const answer = el('div', { class: 'answer' }, group, clear);
  // The room has the width of the question and the height of one line of text. Its size does not depend on the layout, so
  // the observer sees a new width and a new text size, and a change of the layout never starts it again.
  const room = el('span', { class: 'room', 'aria-hidden': 'true' });
  const node = el('div', { class: 'question' }, room, label, answer, status);
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => fitChoices(node, answer, choices.length < 2 || choices.length > 4)).observe(room);
  return { node, group, radios, descriptionId: status.id };
}

const TOGGLE_CSS = sheet(`
  .toggle {
    display: flex; align-items: center; gap: var(--mu-space-2);
    min-inline-size: var(--mu-size-control); min-block-size: var(--mu-size-control); padding-inline: var(--mu-space-2);
    border-radius: var(--mu-radius-1); overflow-wrap: anywhere; cursor: pointer;
    transition: box-shadow var(--mu-motion-fast);
  }
  .toggle input {
    flex: none; margin: 0; padding: 0; min-height: 0; inline-size: 1.25rem; block-size: 1.25rem;
    accent-color: var(--mu-color-accent); cursor: inherit;
  }
  .toggle:hover:not(:has(:disabled)) { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent); }
  .toggle:active:not(:has(:disabled)) { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 14%, transparent); }
  .toggle:has(:disabled) { cursor: not-allowed; }
  .toggle:has(:disabled) > :is([part="label"], [part="state"]), input:disabled + .thumb { opacity: 0.6; }
  .switch { display: grid; flex: none; }
  .switch input, .thumb { grid-area: 1 / 1; }
  .switch input { appearance: none; inline-size: 2.5rem; border-radius: 1rem; }
  .switch input:checked { background-color: var(--mu-color-accent); }
  .thumb {
    align-self: center; justify-self: start; pointer-events: none; margin-inline: var(--mu-space-1);
    inline-size: 0.75rem; block-size: 0.75rem; border-radius: 50%; background-color: var(--mu-color-text);
  }
  .switch input:checked + .thumb { justify-self: end; background-color: var(--mu-color-on-accent); }
  [part="state"] { flex: none; min-inline-size: 3ch; font: var(--mu-type-caption); }
  @media (forced-colors: active) {
    .toggle:hover:not(:has(:disabled)) { outline: 1px solid Highlight; }
    .switch input, .thumb { forced-color-adjust: none; }
    .switch input { border-color: ButtonText; background-color: ButtonFace; }
    .switch input:checked { border-color: Highlight; background-color: Highlight; }
    .thumb { background-color: ButtonText; }
    .switch input:checked + .thumb { background-color: HighlightText; }
    .switch input:disabled { border-color: GrayText; background-color: ButtonFace; opacity: 1; }
    .switch input:disabled + .thumb { background-color: GrayText; opacity: 1; }
    .toggle:has(:disabled) > :is([part="label"], [part="state"]) { color: GrayText; opacity: 1; }
  }
`);

// Shared code of each input primitive. A subclass gives the control, reads its value and tells why a value
// is not valid. The value of a refused field is null, because a refused field keeps no data.
export class FieldElement extends MuElement {
  static focus = true;
  static styles = [FIELD_CSS, BOUND_CSS];
  // Enter in a single-line text, number or date control submits the form that contains the field.
  static submitOnEnter = true;

  #initial = '';
  #editedAt = null;
  #described = [];
  #targets = [];
  #problem = null;
  #fieldStateText = null;
  #shown = false;
  #group = null;
  #reason = null;
  // The binding of a field that the page mounted with no form, or null. A form shows the binding itself.
  #bound = null;

  // With no control, the value is null. The next render makes a new control with the value of the fill.
  [PERSON]() {
    this.#targets = [];
  }

  // True if the field shows the compact layout.
  get compact() {
    return this[COMPACT] === true || this.fill?.data.compact === true;
  }

  // The value of the fill. A typed edit compares the value with it.
  get initial() {
    return this.fill ? this.#initial : null;
  }

  // The form sends the value of the contract type, or the input text if the text is not valid.
  // An empty text input gives an empty text.
  get value() {
    if (!this.fill || !this.#targets.length) return null;
    const input = this.read();
    if (input === '') return '';
    const value = this.parse(input);
    return value === undefined ? input : value;
  }

  // True if the value is not the value of the fill.
  get changed() {
    return this.value !== null && !sameTypedData(this.value, this.#initial);
  }

  // The reason why the contract does not accept the value, as text. Else null.
  get problem() {
    const problem = this.problemText();
    return problem === null ? null : String(problem);
  }

  // The same reason, as the field shows it.
  problemText() {
    if (!this.fill || !this.#targets.length || this.fill.data.disabled) return null;
    const input = this.read();
    return input === '' && !this.#targets[0].required ? null : this.reason(input, this.fill.data);
  }

  get validationMessage() {
    return this.problem ?? '';
  }

  get disabled() {
    return Boolean(this.fill?.data.disabled);
  }

  // The edit type of a changed typed field: judgment, correction or override. Else null.
  get editType() {
    if (!this.#group || !this.changed) return null;
    return this.#group.querySelector('input:checked')?.value ?? null;
  }

  // The time of the last change of the value or the type, as an ISO 8601 text in UTC. Else null.
  get editedAt() {
    return this.fill && this.changed ? this.#editedAt : null;
  }

  // Shows the reason of a value that is not valid, and moves the focus to the control. Returns false if the value is valid.
  needValue() {
    if (!this.problem) return false;
    this.showProblem();
    (this.problemTarget?.() ?? this.#targets[0]).focus();
    return true;
  }

  reportValidity() {
    return !this.needValue();
  }

  showProblem() {
    this.#shown = true;
    this.#check();
  }

  // Shows the reason of a refused submit in the edit type group, and moves the focus to the group.
  // Returns false if the field needs no edit type now.
  needType() {
    if (!this.#group || !this.changed || this.editType) return false;
    this.#mark(true);
    this.#group.querySelector('input').focus();
    return true;
  }

  state(data) {
    if (data.disabled) return 'disabled';
    return data.error ? 'error' : 'default';
  }

  // The fill can give a value or a range that do not agree. The contract cannot tell this, so the element does.
  // The rules read only the data, so a form can check each field before it renders the field.
  static rules() {
    return [];
  }

  check(data) {
    return this.constructor.rules(data);
  }

  // A subclass reads the control and can parse and check its value. control() returns { node, targets }.
  // The node goes after the label. The targets get the description. A control can add descriptionIds.
  // labelled is true if the node has its own label.
  read() {
    return '';
  }

  parse(input) {
    return input;
  }

  reason() {
    return null;
  }

  // Call this after each change of the value.
  changedValue() {
    this.#editedAt = new Date().toISOString();
    this.#bound?.paint(this.value);
    this.#check();
    this.#sync();
    this.dispatchEvent(new CustomEvent('mu-edit', { bubbles: true, composed: true, detail: { field: 'value', value: this.value } }));
  }

  [DRAFT](data) {
    const initial = this.#initial;
    this.shadowRoot.replaceChildren(...this.render(data).filter(Boolean));
    this.#initial = initial;
    this.rendered();
    this.changedValue();
  }

  // typed tells if a change of the value asks for an edit type. A change that stays keeps its edit type.
  [REBASE](value, typed = Boolean(this.#group)) {
    this.#initial = value;
    if (!typed) {
      this.#group?.remove();
      this.#group = null;
    } else if (!this.#group) {
      fieldCount += 1;
      this.#group = this.#typeGroup('mu-field-' + fieldCount);
      this.shadowRoot.querySelector('.box').append(this.#group);
    }
    this.#sync();
  }

  render(data) {
    fieldCount += 1;
    const id = 'mu-field-' + fieldCount;
    this.#editedAt = null;
    this.#shown = false;
    this.#problem = el('span', { id: id + '-problem', class: 'error', part: 'problem' });
    this.#fieldStateText = el('span', { id: id + '-field-state' });
    this.#fieldStateText.hidden = true;
    const { node, targets, labelled, descriptionIds = [] } = this.control(data, id);
    const found = bindingAt(this, 'data.value');
    this.#bound = found && this.bindingView(found);
    if (this.#bound) this.#bound.node.id = id + '-bound';
    this.#described = [this.#bound ? id + '-bound' : '', data.explanation ? id + '-explanation' : '', ...descriptionIds, data.hint ? id + '-hint' : '', data.error ? id + '-error' : ''].filter(Boolean);
    this.#targets = targets;
    // The browser can change the value when the control shows it, for example CRLF to LF in a text area.
    // The old value is the value that the control shows, so such a change is not an edit.
    this.#initial = this.value ?? '';
    for (const target of targets) target.disabled = Boolean(data.disabled);
    // A change commits a value. Then a value that is not valid shows its reason.
    node.addEventListener('change', (event) => {
      if (targets.includes(event.target)) this.showProblem();
    });
    this.#check();
    // A typed field asks for the edit type after a change. A disabled field has no edit.
    this.#group = data.typed && !data.disabled ? this.#typeGroup(id) : null;
    // The explanation is between the question and the controls. A control with its own label gets it after that label.
    const explanation = data.explanation ? explain(data.explanation, id + '-explanation', this.compact) : null;
    const placed = labelled && explanation !== null && this.placeExplanation(node, explanation);
    return [el('div', { class: 'box' },
      labelled ? null : el('label', { for: targets[0].id, part: 'label' }, data.label),
      labelled ? null : explanation,
      node,
      this.#bound?.node ?? null,
      labelled && !placed ? explanation : null,
      data.hint ? el('span', { id: id + '-hint', class: 'hint' }, data.hint) : null,
      data.error ? el('span', { id: id + '-error', class: 'error' }, data.error) : null,
      this.#problem, this.#fieldStateText,
      this.#group)];
  }

  // The view of the binding of the value, for a field that takes one.
  bindingView() {
    return null;
  }

  // Puts the explanation into a control that has its own label. Returns false if it goes after the control.
  placeExplanation(node, explanation) {
    const label = node.querySelector('[part="label"]');
    label?.after(explanation);
    return Boolean(label);
  }

  // A description names a hidden element too, so the reason and its description exist only while they apply.
  #check() {
    const reason = this.#shown ? this.problemText() : null;
    setText(this.#problem, reason ?? '');
    const ids = [...this.#described, ...(reason ? [this.#problem.id] : []),
      ...(this.#fieldStateText?.textContent ? [this.#fieldStateText.id] : [])].join(' ');
    const invalid = Boolean(reason) || Boolean(this.fill?.data.error);
    for (const target of this.#describedTargets()) {
      if (ids) target.setAttribute('aria-describedby', ids);
      else target.removeAttribute('aria-describedby');
      if (invalid) target.setAttribute('aria-invalid', 'true');
      else target.removeAttribute('aria-invalid');
    }
  }

  [FIELD_STATE_DESCRIPTION](description) {
    if (!this.#fieldStateText) return;
    setText(this.#fieldStateText, description);
    for (const target of this.#describedTargets()) {
      const ids = (target.getAttribute('aria-describedby') ?? '').split(' ')
        .filter((id) => id && id !== this.#fieldStateText.id);
      if (description) {
        ids.push(this.#fieldStateText.id);
        target.setAttribute('aria-description', description);
      } else target.removeAttribute('aria-description');
      if (ids.length) target.setAttribute('aria-describedby', ids.join(' '));
      else target.removeAttribute('aria-describedby');
    }
  }

  // The radios of a choice share one description on their group. Each other control gets its own.
  #describedTargets() {
    return this.describedBy?.() ?? this.#targets;
  }

  #mark(invalid) {
    this.#group.setAttribute('aria-invalid', invalid ? 'true' : 'false');
    setText(this.#reason, invalid ? t('form.choose_type') : '');
    if (invalid) this.#group.setAttribute('aria-describedby', this.#reason.id);
    else this.#group.removeAttribute('aria-describedby');
  }

  // The group shows only while the value is not the value of the fill. The old value again clears the type.
  #sync() {
    if (!this.#group) return;
    const open = this.changed;
    this.#group.hidden = !open;
    if (!open) {
      for (const radio of this.#group.querySelectorAll('input')) radio.checked = false;
      this.#mark(false);
    }
  }

  #typeGroup(id) {
    const reason = el('span', { id: id + '-reason', class: 'error', part: 'reason' });
    const group = editTypeGroup(id, (value) => {
      this.#editedAt = new Date().toISOString();
      this.#mark(false);
      this.dispatchEvent(new CustomEvent('mu-edit', { bubbles: true, composed: true, detail: { field: 'type', value } }));
    }, reason);
    this.#reason = reason;
    return group;
  }
}

// The group with the three edit types. changed(type) runs after each selection of the person. line gives more nodes of the group.
export function editTypeGroup(id, changed, ...line) {
  const radios = TYPES.map(([value, label, meaning]) => {
    const radio = el('input', { type: 'radio', id: `${id}-${value}`, name: id + '-type', 'aria-describedby': `${id}-${value}-meaning` });
    radio.value = value;
    radio.addEventListener('change', () => changed(value));
    return el('div', { class: 'option' }, radio, el('label', { for: radio.id }, t(label)),
      el('span', { id: `${id}-${value}-meaning`, class: 'hint' }, t(meaning)));
  });
  const group = el('fieldset', { part: 'edit-type' }, el('legend', {}, t('form.edit_type')), ...radios, ...line);
  group.hidden = true;
  return group;
}

// The explanation of a question, as text. In a compact field, a long one starts closed. The element with the id always holds
// the full text, so the description of the control does not change with the state of the disclosure.
export function explain(text, id, compact) {
  if (!compact || [...text].length <= SHORT_EXPLANATION) return el('span', { id, class: 'explanation', part: 'explanation' }, text);
  const full = el('span', { id }, text);
  full.hidden = true;
  const toggle = el('summary', { class: 'explanation', part: 'explanation-toggle' }, t('field.more'));
  // Enter opens the explanation. A form takes Enter in a field as its submit, so the key stops here.
  toggle.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.stopPropagation(); });
  return el('div', {}, el('details', {}, toggle, el('p', { class: 'explanation', part: 'explanation' }, text)), full);
}

// A text input that cuts a pasted or scripted text to the limit of the contract. maxLength counts UTF-16
// units, so it never permits more code points than the limit.
function textControl(element, node, limit) {
  node.maxLength = limit;
  node.addEventListener('input', () => {
    const points = [...node.value];
    if (points.length > limit) node.value = points.slice(0, limit).join('');
    element.changedValue();
  });
  return node;
}

// A field whose contract declares bind for its value.
export class BoundFieldElement extends FieldElement {
  bindingView(found) {
    return new BoundView(found, this.constructor.component);
  }
}

export class MuField extends BoundFieldElement {
  static component = 'field';
  #input = null;

  read() {
    return this.#input.value;
  }

  control(data, id) {
    const input = el('input', { id, type: 'text', part: 'input' });
    input.value = data.value ?? '';
    this.#input = textControl(this, input, CATALOG.field.data.value.max_length);
    return { node: input, targets: [input] };
  }
}

export class MuLongTextField extends BoundFieldElement {
  static component = 'long-text-field';
  static submitOnEnter = false;
  #input = null;

  read() {
    return this.#input.value;
  }

  control(data, id) {
    const input = el('textarea', { id, part: 'input' });
    input.value = data.value ?? '';
    this.#input = textControl(this, input, CATALOG['long-text-field'].data.value.max_length);
    return { node: input, targets: [input] };
  }
}

// The text of a range with two limits, with only the low one or with only the high one.
function range(low, high, [between, min, max]) {
  // The input accepts only the raw form of a number, so a limit has no form of the locale.
  if (low !== undefined && high !== undefined) return t(between, { low: String(low), high: String(high) });
  return low !== undefined ? t(min, { low: String(low) }) : t(max, { high: String(high) });
}

export class MuNumberField extends BoundFieldElement {
  static component = 'number-field';
  #input = null;

  static rules(data) {
    if (data.minimum !== undefined && data.maximum !== undefined && data.minimum > data.maximum) {
      return ['data.minimum: the minimum is more than the maximum'];
    }
    const value = data.value;
    if (value !== undefined && ((data.minimum !== undefined && value < data.minimum) || (data.maximum !== undefined && value > data.maximum))) {
      return ['data.value: the number is outside the range'];
    }
    return [];
  }

  read() {
    return this.#input.value.trim();
  }

  parse(text) {
    const number = NUMBER.test(text) ? Number(text) : NaN;
    return Number.isFinite(number) ? number : undefined;
  }

  reason(text, data) {
    const number = this.parse(text);
    if (number === undefined) return t('field.number');
    const { minimum: low, maximum: high } = data;
    if ((low !== undefined && number < low) || (high !== undefined && number > high)) {
      return range(low, high, ['field.number_between', 'field.number_min', 'field.number_max']);
    }
    return null;
  }

  control(data, id) {
    const input = el('input', { id, type: 'text', part: 'input', autocomplete: 'off' });
    input.inputMode = 'decimal';
    input.value = data.value === undefined ? '' : String(data.value);
    input.addEventListener('input', () => this.changedValue());
    this.#input = input;
    return { node: input, targets: [input] };
  }
}

export class MuDateField extends BoundFieldElement {
  static component = 'date-field';
  #input = null;

  // A date as YYYY-MM-DD sorts as text in the order of time.
  static rules(data) {
    if (data.earliest !== undefined && data.latest !== undefined && data.earliest > data.latest) {
      return ['data.earliest: the earliest date is after the latest date'];
    }
    const value = data.value;
    if (value !== undefined && ((data.earliest !== undefined && value < data.earliest) || (data.latest !== undefined && value > data.latest))) {
      return ['data.value: the date is outside the range'];
    }
    return [];
  }

  read() {
    return this.#input.value.trim();
  }

  parse(text) {
    return isDate(text) ? text : undefined;
  }

  reason(text, data) {
    if (!isDate(text)) return t('field.date');
    const { earliest: low, latest: high } = data;
    if ((low !== undefined && text < low) || (high !== undefined && text > high)) {
      return range(low, high, ['field.date_between', 'field.date_min', 'field.date_max']);
    }
    return null;
  }

  control(data, id) {
    const input = el('input', { id, type: 'text', part: 'input', autocomplete: 'off' });
    input.value = data.value ?? '';
    input.addEventListener('input', () => this.changedValue());
    this.#input = input;
    return { node: input, targets: [input] };
  }
}

export class MuChoiceField extends BoundFieldElement {
  static component = 'choice-field';
  static styles = [...FieldElement.styles, COMPACT_CSS];
  static submitOnEnter = false;
  #group = null;

  static rules(data) {
    if (data.choices.length === 0) return ['data.choices: give at least one choice'];
    if (new Set(data.choices).size !== data.choices.length) return ['data.choices: the choices must be unique'];
    if (data.value !== undefined && data.value !== '' && !data.choices.includes(data.value)) {
      return ['data.value: the value is not one of the choices'];
    }
    return [];
  }

  read() {
    return this.#group.querySelector('input:checked')?.value ?? '';
  }

  // A radio gives only a choice of the fill, so the value is always valid.
  describedBy() {
    return [this.#group];
  }

  control(data, id) {
    if (this.compact) {
      const { node, group, radios, descriptionId } = compactChoices(this, data, id, data.choices.map((choice) => ({ value: choice, text: choice })), data.value);
      this.#group = group;
      return { node, targets: radios, labelled: true, descriptionIds: [descriptionId] };
    }
    const radios = data.choices.map((choice, index) => {
      const radio = el('input', { type: 'radio', id: `${id}-${index}`, name: id });
      radio.value = choice;
      radio.checked = choice === data.value;
      radio.addEventListener('change', () => this.changedValue());
      return radio;
    });
    this.#group = el('fieldset', { id, part: 'choices' }, el('legend', { class: 'label', part: 'label' }, data.label),
      ...radios.map((radio) => el('div', { class: 'option' }, radio, el('label', { for: radio.id }, radio.value))));
    return { node: this.#group, targets: radios, labelled: true };
  }
}

export class MuToggleField extends BoundFieldElement {
  static component = 'toggle-field';
  static styles = [...FieldElement.styles, TOGGLE_CSS];
  static submitOnEnter = false;

  #input = null;

  read() {
    return this.#input.checked;
  }

  control(data, id) {
    const isSwitch = data.display === 'switch';
    const input = el('input', { id, type: 'checkbox', part: 'input', role: isSwitch ? 'switch' : null });
    input.checked = data.value ?? false;
    this.#input = input;
    // The input gives the checked state to a screen reader. The state text is for sighted readers.
    const words = () => (input.checked ? t('field.on') : t('field.off'));
    const state = isSwitch ? el('span', { part: 'state', 'aria-hidden': 'true' }, words()) : null;
    const control = isSwitch ? el('span', { class: 'switch' }, input, el('span', { class: 'thumb', 'aria-hidden': 'true' })) : input;
    const label = el('label', { for: id, class: 'toggle', part: 'target' }, control, el('span', { part: 'label' }, data.label), state);
    input.addEventListener('change', () => {
      if (state) setText(state, words());
      this.changedValue();
    });
    return { node: label, targets: [input], labelled: true };
  }

  // The label of a toggle is a part of its target, so the explanation is after the target.
  placeExplanation() {
    return false;
  }
}
