// A group of fields that a person can repeat (catalog/README.md, "Repeated groups"). Each item keeps its ID, so an
// edit names the item and the field, and a removal does not move the edits of the other items. The group sends one
// value, and it gives the edits of a typed form: an addition, a change of a field and a removal.
import { MuElement } from './base.js';
import { COMPACT, explain, FIELD_STATE_DESCRIPTION, FieldElement, REBASE, MuChoiceField, MuDateField, MuField, MuLongTextField, MuNumberField, MuToggleField } from './fields.js';
import { MuSelectField } from './select-field.js';
import { MuQuantityField, MuYesNoField } from './typed-fields.js';
import { t } from '../locale.js';
import { el, setText, sheet } from '../render/dom.js';
import { ITEM_ID, sameTypedData } from '../offline/typed-value.js';
import { PERSON } from '../session.js';

// The fields that an item can hold, with their elements.
export const MEMBERS = Object.freeze({
  field: ['mu-field', MuField],
  'long-text-field': ['mu-long-text-field', MuLongTextField],
  'number-field': ['mu-number-field', MuNumberField],
  'date-field': ['mu-date-field', MuDateField],
  'choice-field': ['mu-choice-field', MuChoiceField],
  'select-field': ['mu-select-field', MuSelectField],
  'toggle-field': ['mu-toggle-field', MuToggleField],
  'quantity-field': ['mu-quantity-field', MuQuantityField],
  'yes-no-field': ['mu-yes-no-field', MuYesNoField],
});

const NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
// The keys of the fill of a field that a template does not have, because the kit sets them for each item.
const ITEM_KEYS = ['value', 'answer'];
const TEMPLATE_KEYS = [...ITEM_KEYS, 'typed', 'disabled'];

const GROUP_CSS = sheet(`
  .group { margin: 0; padding: var(--mu-space-2); border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-1);
    display: flex; flex-direction: column; gap: var(--mu-space-3); }
  .items { display: flex; flex-direction: column; gap: var(--mu-space-3); }
  [part="item"] { gap: var(--mu-space-2); }
  [part="item-label"] { font: var(--mu-type-body); font-weight: var(--mu-type-weight-strong); }
  :is([part="item"], .member) > :is(mu-field, mu-number-field, mu-date-field, mu-choice-field, mu-select-field,
    mu-quantity-field, mu-yes-no-field) { max-inline-size: var(--mu-size-field); }
  /* In a compact group, the questions of an item have no gap, and a thin line is between two of them. */
  .compact [part="item"] { gap: 0; }
  .compact .member > :is(mu-choice-field, mu-yes-no-field) { max-inline-size: none; }
  .compact .member { padding-block: var(--mu-space-2); }
  .compact .member + .member { border-block-start: 1px solid var(--mu-color-border); }
  button {
    align-self: flex-start; font: var(--mu-type-body); min-height: var(--mu-size-control); min-width: var(--mu-size-control);
    padding: var(--mu-space-2) var(--mu-space-3); border-radius: var(--mu-radius-1); cursor: pointer;
    border: 1px solid var(--mu-color-border); background: var(--mu-color-surface); color: var(--mu-color-text);
  }
  button[aria-disabled="true"] { cursor: not-allowed; color: var(--mu-color-text-muted); }
  [part="status"]:empty { display: none; }
  @media (forced-colors: active) {
    button { background: ButtonFace; color: ButtonText; border-color: ButtonText; forced-color-adjust: none; }
    button[aria-disabled="true"] { color: GrayText; border-color: GrayText; }
  }
`);

// The data of a fill with no item keys, as a text, so that two fields can be compared.
const shape = ({ component, data }) => {
  const rest = { ...data };
  for (const key of TEMPLATE_KEYS) delete rest[key];
  return JSON.stringify([component, Object.keys(rest).sort().map((key) => [key, rest[key]])]);
};

// An ID that the kit gives an added item: item- and 32 lowercase hexadecimal digits.
const newId = (used) => {
  for (;;) {
    const id = 'item-' + crypto.randomUUID().replaceAll('-', '');
    if (!used.has(id)) return id;
  }
};

export class MuFieldGroup extends MuElement {
  static component = 'field-group';
  static focus = true;
  static submitOnEnter = false;
  static styles = [...FieldElement.styles, GROUP_CSS];

  // The text of the answer "I do not know" of each field of an item. The form gives the texts of the page.
  unknownLabels = {};
  #items = [];
  #base = new Map();
  #removed = new Map();
  #used = new Set();
  #list = null;
  #add = null;
  #status = null;
  #problem = null;
  #shown = false;

  [PERSON]() {
    this.#items = [];
    this.#base = new Map();
    this.#removed = new Map();
  }

  // The fill can give items that do not agree with the fields of an item. The contract cannot tell this.
  static rules(data) {
    if (data.maximum < Math.max(1, data.minimum)) return ['data.maximum: must not be less than the minimum'];
    const items = data.items ?? [];
    if (items.length > data.maximum) return ['data.items: more items than the maximum'];
    const names = data.fields.map(({ data: field }) => field.name);
    if (!names.every((name) => typeof name === 'string' && NAME.test(name))) return ['data.fields: each field needs a name'];
    if (new Set(names).size !== names.length) return ['data.fields: the field names must be unique'];
    for (const [index, field] of data.fields.entries()) {
      if (!Object.hasOwn(MEMBERS, field.component)) return [`data.fields[${index}].component: an item cannot hold this field`];
      const extra = TEMPLATE_KEYS.find((key) => Object.hasOwn(field.data, key));
      if (extra) return [`data.fields[${index}].data.${extra}: the fields of an item have no ${extra}`];
      const errors = MEMBERS[field.component][1].rules({ ...field.data }) ?? [];
      if (errors.length) return [`data.fields[${index}].${errors[0]}`];
    }
    const shapes = data.fields.map(shape);
    const ids = new Set();
    for (const [index, item] of items.entries()) {
      const at = `data.items[${index}]`;
      if (!ITEM_ID.test(item.data.id)) return [`${at}.data.id: must be a letter or a digit, then letters, digits, _, ., : or -`];
      if (ids.has(item.data.id)) return [`${at}.data.id: the item IDs must be unique`];
      ids.add(item.data.id);
      if (item.data.fields.length !== shapes.length) return [`${at}.data.fields: must be the fields of an item`];
      for (const [place, field] of item.data.fields.entries()) {
        if (shape(field) !== shapes[place] || ['typed', 'disabled'].some((key) => Object.hasOwn(field.data, key))) {
          return [`${at}.data.fields[${place}]: must be field ${place + 1} of an item, with a value`];
        }
        const errors = MEMBERS[field.component][1].rules({ ...field.data }) ?? [];
        if (errors.length) return [`${at}.data.fields[${place}].${errors[0]}`];
      }
    }
    return [];
  }

  check(data) {
    return this.constructor.rules(data);
  }

  state(data) {
    return data.error ? 'error' : 'default';
  }

  // The value of the request: the items in the order that the person sees, each with its ID and its fields.
  get value() {
    if (!this.fill) return null;
    return { kind: 'group', items: this.#items.map((item) => ({ id: item.id, fields: this.#fieldsOf(item) })) };
  }

  // The value of the fill.
  get initial() {
    if (!this.fill) return null;
    return { kind: 'group', items: [...this.#base].map(([id, fields]) => ({ id, fields })) };
  }

  get changed() {
    return this.fill !== null && !sameTypedData(this.value, this.initial);
  }

  get disabled() {
    return false;
  }

  [FIELD_STATE_DESCRIPTION](description) {
    const group = this.shadowRoot.querySelector('fieldset.group');
    const state = this.shadowRoot.getElementById('group-field-state');
    if (state) setText(state, description);
    if (group) {
      const ids = (group.getAttribute('aria-describedby') ?? '').split(' ').filter((id) => id && id !== 'group-field-state');
      if (description) {
        ids.push('group-field-state');
        group.setAttribute('aria-description', description);
      } else group.removeAttribute('aria-description');
      if (ids.length) group.setAttribute('aria-describedby', ids.join(' '));
      else group.removeAttribute('aria-describedby');
    }
    for (const item of this.#items) for (const { node } of item.members) node[FIELD_STATE_DESCRIPTION]?.(description);
  }

  // True if the fields of each item show the compact layout.
  get compact() {
    return this[COMPACT] === true || this.fill?.data.compact === true;
  }

  // A group has no edit type. Each changed field of an item has its own type.
  get editType() {
    return null;
  }

  // The edit types of the changed fields, so that a change of a type makes the values new.
  get editState() {
    return this.#items.flatMap((item) => item.members.map(({ node }) => node.editType ?? null));
  }

  get problem() {
    const message = this.validationMessage;
    return message || null;
  }

  // The reason of the first field that is not valid, or of a group with fewer items than the minimum.
  get validationMessage() {
    if (!this.fill) return '';
    for (const item of this.#items) {
      for (const { node } of item.members) {
        const message = node.validationMessage;
        if (message) return message;
      }
    }
    return this.#items.length < this.fill.data.minimum ? t('group.at_least', { count: this.fill.data.minimum }) : '';
  }

  // Shows the reason and moves the focus to it. Returns false if the group is valid.
  needValue() {
    if (!this.fill) return false;
    for (const item of this.#items) {
      for (const { node } of item.members) if (node.needValue()) return true;
    }
    if (this.#items.length >= this.fill.data.minimum) return false;
    this.#shown = true;
    this.#check();
    this.#add.focus();
    return true;
  }

  reportValidity() {
    return !this.needValue();
  }

  // Moves the focus to the first changed field of a saved item that has no edit type. Returns false if there is none.
  needType() {
    for (const item of this.#items) {
      if (!this.#base.has(item.id)) continue;
      for (const { node } of item.members) if (node.needType()) return true;
    }
    return false;
  }

  // The edits of a typed form, with no actor and no new value: the form and the action add them.
  groupEdits() {
    if (!this.fill) return [];
    const field = this.fill.data.name;
    const now = () => new Date().toISOString();
    const edits = [];
    for (const item of this.#items) {
      const base = this.#base.get(item.id);
      if (!base) {
        edits.push({ field, item: item.id, op: 'add', type: 'judgment', time: item.addedAt });
        continue;
      }
      for (const { name, node } of item.members) {
        if (sameTypedData(base[name], node.value)) continue;
        edits.push({ field, item: item.id, member: name, op: 'set', type: node.editType, old_value: base[name], time: node.editedAt ?? now() });
      }
    }
    for (const [id, time] of this.#removed) {
      if (this.#base.has(id) && !this.#items.some((item) => item.id === id)) {
        edits.push({ field, item: id, op: 'remove', type: 'judgment', old_value: this.#base.get(id), time });
      }
    }
    return edits;
  }

  // New saved items below the items of the person. An item that the new value does not have is an addition, and a saved
  // item that the person does not show is a removal.
  [REBASE](value) {
    const now = new Date().toISOString();
    const typed = Boolean(this.fill.data.typed);
    this.#base = new Map(value.items.map(({ id, fields }) => [id, fields]));
    for (const id of this.#base.keys()) {
      this.#used.add(id);
      if (!this.#items.some((item) => item.id === id) && !this.#removed.has(id)) this.#removed.set(id, now);
    }
    for (const item of this.#items) {
      const saved = this.#base.get(item.id);
      if (!saved) item.addedAt ??= now;
      for (const { name, node } of item.members) node[REBASE](saved ? saved[name] : node.value, Boolean(saved) && typed);
    }
  }

  focus(options) {
    (this.#items[0]?.members[0]?.node ?? this.#add)?.focus(options);
  }

  render(data) {
    this.#items = [];
    this.#base = new Map();
    this.#removed = new Map();
    this.#shown = false;
    this.#status = el('p', { class: 'hint', role: 'status', 'aria-live': 'polite', part: 'status' });
    this.#problem = el('span', { class: 'error', part: 'problem' });
    this.#list = el('div', { class: 'items' });
    this.#add = el('button', { type: 'button', part: 'add' }, t('group.add', { item: data.item_label }));
    this.#add.addEventListener('click', () => this.#addItem());
    for (const item of data.items ?? []) {
      this.#used.add(item.data.id);
      const entry = this.#item(item.data.id, item.data.fields, Boolean(data.typed));
      this.#base.set(entry.id, this.#fieldsOf(entry));
      this.#items.push(entry);
    }
    this.#list.append(...this.#items.map((item) => item.node));
    this.#number();
    const fieldStateText = el('span', { id: 'group-field-state' });
    fieldStateText.hidden = true;
    return [el('fieldset', { class: this.compact ? 'group compact' : 'group', 'aria-describedby': data.explanation ? 'group-explanation' : null },
      el('legend', { class: 'label', part: 'label' }, data.label),
      data.explanation ? explain(data.explanation, 'group-explanation', this.compact) : null,
      data.hint ? el('span', { class: 'hint' }, data.hint) : null,
      data.error ? el('span', { class: 'error' }, data.error) : null,
      this.#list, this.#add, this.#problem, this.#status, fieldStateText)];
  }

  #fieldsOf(item) {
    return Object.fromEntries(item.members.map(({ name, node }) => [name, node.value]));
  }

  // One item: a group with its label, the fields and a Remove button. A saved item of a typed group asks for the
  // edit type of each changed field. The fields of an added item are a part of its addition, so they ask for none.
  #item(id, fields, typed) {
    const legend = el('legend', { part: 'item-label' });
    const remove = el('button', { type: 'button', part: 'remove' }, t('group.remove'));
    const members = fields.map((field) => {
      const node = document.createElement(MEMBERS[field.component][0]);
      node.actor = this.actor;
      if (this.compact) node[COMPACT] = true;
      const label = this.unknownLabels?.[field.data.name];
      if (typeof label === 'string') node.unknownLabel = label;
      node.fill = { ...field, data: { ...field.data, ...(typed ? { typed: true } : {}) } };
      return { name: field.data.name, node };
    });
    const node = el('fieldset', { part: 'item' }, legend,
      ...members.map((member) => (this.compact ? el('div', { class: 'member' }, member.node) : member.node)), remove);
    node.dataset.item = id;
    const item = { id, node, legend, remove, members, addedAt: null };
    remove.addEventListener('click', () => this.#removeItem(item));
    return item;
  }

  #addItem() {
    const { data } = this.fill;
    if (this.#items.length >= data.maximum) {
      setText(this.#status, t('group.at_most', { count: data.maximum }));
      return;
    }
    const id = newId(this.#used);
    this.#used.add(id);
    const item = this.#item(id, data.fields, false);
    item.addedAt = new Date().toISOString();
    this.#items.push(item);
    this.#list.append(item.node);
    this.#number();
    this.#check();
    setText(this.#status, t('group.added', { item: item.legend.textContent }));
    item.members[0].node.focus();
    this.#changed();
  }

  #removeItem(item) {
    const { data } = this.fill;
    if (this.#items.length <= data.minimum) {
      setText(this.#status, t('group.at_least', { count: data.minimum }));
      return;
    }
    const index = this.#items.indexOf(item);
    if (index === -1) return;
    const label = item.legend.textContent;
    this.#items.splice(index, 1);
    item.node.remove();
    if (this.#base.has(item.id)) this.#removed.set(item.id, new Date().toISOString());
    this.#number();
    this.#check();
    setText(this.#status, t('group.removed', { item: label }));
    (this.#items[index]?.members[0].node ?? this.#add).focus();
    this.#changed();
  }

  // The label of each item gives its position. The buttons show the limits.
  #number() {
    const { data } = this.fill;
    for (const [index, item] of this.#items.entries()) {
      const label = t('group.item', { item: data.item_label, number: index + 1 });
      setText(item.legend, label);
      item.remove.setAttribute('aria-label', t('group.remove_item', { item: label }));
      item.remove.setAttribute('aria-disabled', String(this.#items.length <= data.minimum));
    }
    this.#add.setAttribute('aria-disabled', String(this.#items.length >= data.maximum));
  }

  #check() {
    const short = this.#shown && this.#items.length < this.fill.data.minimum;
    setText(this.#problem, short ? t('group.at_least', { count: this.fill.data.minimum }) : '');
  }

  #changed() {
    this.dispatchEvent(new CustomEvent('mu-edit', { bubbles: true, composed: true, detail: { field: 'items', value: this.value } }));
  }
}
