// The source kinds of values: where a value comes from, as the page declares it (catalog/README.md, "Source kinds").
import CONTRACT_SCHEMA from '../catalog/schema/contract.schema.json' with { type: 'json' };
import { t } from './locale.js';

const MAX_KINDS = 20;
const MAX_LABEL = 40;
const MODEL = 'model';
// The rule of a text field with the format name.
const { pattern, maxLength } = CONTRACT_SCHEMA.$defs.field_name;
const NAME = new RegExp(pattern);
const labels = new Map();

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// True for the fixed kind model and for a kind that the page declared.
export const isSourceKind = (name) => name === MODEL || (typeof name === 'string' && labels.has(name));

// The text of a declared kind. The kind model has the label of model text.
export const sourceLabel = (name) => (name === MODEL ? t('bound.model_text') : labels.get(name));

// Declares the source kinds of the page. A list that is not valid changes nothing.
export function declareSourceKinds(kinds) {
  let list;
  try {
    list = structuredClone(kinds);
  } catch {
    throw new TypeError('source kinds: must be data');
  }
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_KINDS) {
    throw new TypeError(`source kinds: must be a list of 1 to ${MAX_KINDS} kinds`);
  }
  const next = new Map(labels);
  const seen = new Set();
  for (const [index, kind] of list.entries()) {
    const at = `source kinds[${index}]`;
    if (!isObject(kind) || Object.keys(kind).some((key) => key !== 'name' && key !== 'label')) throw new TypeError(`${at}: must have only a name and a label`);
    const { name, label } = kind;
    if (typeof name !== 'string' || name.length > maxLength || !NAME.test(name)) throw new TypeError(`${at}.name: must have the format name`);
    if (name === MODEL) throw new TypeError(`${at}.name: the kit declares the kind ${MODEL}`);
    if (seen.has(name)) throw new TypeError(`${at}.name: the list has this name two times`);
    if (typeof label !== 'string' || label.trim() === '' || [...label].length > MAX_LABEL) throw new TypeError(`${at}.label: must be text of 1 to ${MAX_LABEL} characters`);
    seen.add(name);
    next.set(name, label);
  }
  if (next.size > MAX_KINDS) throw new TypeError(`source kinds: the page can declare ${MAX_KINDS} kinds in total`);
  for (const [name, label] of next) labels.set(name, label);
}

const emptyValue = (value) => value === '' || value === null || value === undefined || value.state === 'unanswered'
  || (Array.isArray(value) ? value : value.items)?.length === 0;

// The kinds of the values of one element. A kind belongs to one value, so a different value has no kind.
export class ValueSources {
  #same;
  #kinds = new Map();
  #values = new Map();

  constructor(same = Object.is) {
    this.#same = same;
  }

  // The kinds of a new binding, as a list of [id, kind].
  bind(kinds) {
    this.#kinds = new Map(kinds);
    this.#values.clear();
  }

  // The value that the kind of the binding is about.
  start(id, value) {
    this.set(id, value, this.#kinds.get(id));
  }

  // A value of a fill or a receipt. Only the first value after a binding takes the kind of the binding.
  fill(id, value) {
    if (!this.#kinds.has(id) && !this.#values.has(id)) return;
    if (!this.#values.has(id)) this.start(id, value);
    else if (!this.#same(this.#values.get(id).value, value)) this.set(id, value);
  }

  // A newer value of the page, with its kind, if it has one.
  set(id, value, kind = undefined) {
    if (kind !== undefined || this.#kinds.has(id) || this.#values.has(id)) this.#values.set(id, { value, kind });
  }

  // The text of the kind of the shown value, or an empty text.
  of(id, shown) {
    const entry = this.#values.get(id);
    return entry?.kind !== undefined && !emptyValue(shown) && this.#same(entry.value, shown) ? sourceLabel(entry.kind) : '';
  }
}
