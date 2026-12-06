// Values that the page bound in code, and the fields that accept model text (catalog/schema/README.md, "Model text
// and bound values"). A fill names a binding as { "bind": "<name>" }. The kit shows the full binding as one unit: the
// value, the label, the unit, the subject and the citation. A fill cannot set one of them.
// The functions never change their arguments.
import { citationErrors } from './locator.js';

// The visible caption before model text, in a surface or a mount with bound values. The locale work replaces it.
export const MODEL_TEXT_LABEL = 'Model text';
// The bound values of the context of an element, as a frozen map from the path of a field to its binding. The kit
// sets it. A fill cannot.
export const BOUND_VALUES = Symbol('bound values');

export const MAX_VALUES = 100;
export const MAX_MEANINGS = 20;
const BINDING_NAME = /^[a-z][a-z0-9]*([_-][a-z0-9]+)*$/;
const MEANING = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MAX_NAME = 40;
const KEYS = new Set(['value', 'label', 'unit', 'subject', 'citation', 'meaning']);
// The limits of the text keys of a binding: [necessary, maximum number of characters].
const TEXTS = { value: [true, 200], label: [true, 80], unit: [false, 16], subject: [false, 80] };

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (text) => {
  let total = 0;
  for (const _ of text) total += 1;
  return total;
};
const shown = (value) => {
  const text = typeof value === 'string' ? value : String(value);
  return count(text) > MAX_NAME ? [...text].slice(0, MAX_NAME).join('') + '...' : text;
};
const isName = (value, pattern) => typeof value === 'string' && value.length <= MAX_NAME && pattern.test(value);
const either = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}` : list[0]);

// A value of a field that names a binding: an object with the key bind.
export const isBindValue = (value) => isObject(value) && own(value, 'bind');

// The errors of one binding { value, label, unit, subject, citation, meaning }. path starts each error.
export function bindingErrors(binding, path) {
  if (!isObject(binding)) return [`${path}: must be an object`];
  const errors = Object.keys(binding).filter((key) => !KEYS.has(key)).map((key) => `${path}.${shown(key)}: unknown key`);
  for (const [key, [necessary, limit]] of Object.entries(TEXTS)) {
    if (!own(binding, key)) {
      if (necessary) errors.push(`${path}.${key}: a required field is missing`);
      continue;
    }
    const text = binding[key];
    if (typeof text !== 'string' || text.trim() === '' || count(text) > limit) {
      errors.push(`${path}.${key}: must be text of 1 to ${limit} characters`);
    }
  }
  if (!own(binding, 'meaning')) errors.push(`${path}.meaning: a required field is missing`);
  else if (!isName(binding.meaning, MEANING)) errors.push(`${path}.meaning: must be a lowercase name of 1 to ${MAX_NAME} characters`);
  if (own(binding, 'citation')) errors.push(...citationErrors(binding.citation, `${path}.citation`));
  return errors;
}

// A frozen copy of the bound values of the page { <name>: binding }, or a TypeError. The copy comes first, so a
// getter runs one time and a later change of the page object does not change a value.
export function valuesOf(values, label) {
  let copy;
  try {
    copy = structuredClone(values);
  } catch {
    throw new TypeError(`${label}: must be data`);
  }
  if (!isObject(copy) || Object.keys(copy).length > MAX_VALUES) {
    throw new TypeError(`${label}: must be an object with ${MAX_VALUES} values at most`);
  }
  const errors = [];
  const result = Object.create(null);
  for (const [name, binding] of Object.entries(copy)) {
    const path = `values.${shown(name)}`;
    if (!isName(name, BINDING_NAME)) errors.push(`${path}: the name must be a lowercase name of 1 to ${MAX_NAME} characters`);
    const found = bindingErrors(binding, path);
    errors.push(...found);
    if (!found.length) result[name] = Object.freeze({ ...binding, ...(own(binding, 'citation') ? { citation: Object.freeze(binding.citation) } : {}) });
  }
  if (errors.length) throw new TypeError(`${label}: ${errors.join('; ')}`);
  return Object.freeze(result);
}

// A frozen map of the bound fields of a region or a mount { "<component>.<field>": [meaning, ...] }, or a TypeError.
// In such a field, a model fill gives only a binding with one of the meanings. allow is the list of the permitted
// components, or null.
export function boundOf(bound, catalog, allow, label) {
  let copy;
  try {
    copy = structuredClone(bound);
  } catch {
    throw new TypeError(`${label}: must be data`);
  }
  if (!isObject(copy)) throw new TypeError(`${label}: must be an object`);
  const errors = [];
  const result = new Map();
  for (const [key, meanings] of Object.entries(copy)) {
    const path = `${label}.${shown(key)}`;
    const [name, field, more] = key.split('.');
    const contract = name !== undefined && own(catalog, name) ? catalog[name] : undefined;
    if (more !== undefined || field === undefined || !contract) {
      errors.push(`${path}: must name a component and its field, as <component>.<field>`);
      continue;
    }
    if (allow && !allow.includes(name)) errors.push(`${path}: the region does not permit ${name}`);
    if (!own(contract.data, field) || !own(contract.data[field], 'bind')) {
      errors.push(`${path}: the field ${shown(field)} of ${name} does not take a bound value`);
    }
    if (!Array.isArray(meanings) || meanings.length < 1 || meanings.length > MAX_MEANINGS
      || !meanings.every((meaning) => isName(meaning, MEANING)) || new Set(meanings).size !== meanings.length) {
      errors.push(`${path}: must be a list of 1 to ${MAX_MEANINGS} different lowercase names`);
    }
    result.set(key, Object.freeze([...(Array.isArray(meanings) ? meanings : [])]));
  }
  if (errors.length) throw new TypeError(`${label}: ${errors.join('; ')}`);
  return result;
}

// The check of the bindings in a fill, and the fill that the kit shows. context is { values, bound } from valuesOf
// and boundOf. The walk follows the contract of each fill, as the fill check does. A value that does not have the
// shape of its field stays as it is, and the fill check gives its error.
// Returns { errors, fill, bound }: fill has the value of each binding in its field and the label of the binding in
// the label field, and bound maps the path of each bound field to its binding.
export function resolveBindings(fill, catalog, context, path = '') {
  const errors = [];
  const placed = new Map();
  const values = context?.values ?? Object.create(null);
  const regionBound = context?.bound ?? new Map();

  const walkValue = (value, field, at) => {
    if (field?.type === 'component') return walkFill(value, at);
    if (field?.type === 'list' && Array.isArray(value)) return value.map((each, index) => walkValue(each, field.items, `${at}[${index}]`));
    if (field?.type === 'record' && isObject(value)) {
      return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, walkValue(each, field.fields?.[key], `${at}.${key}`)]));
    }
    return value;
  };

  const walkFill = (item, at) => {
    if (!isObject(item) || !isObject(item.data) || typeof item.component !== 'string' || !own(catalog, item.component)) return item;
    const contract = catalog[item.component];
    const prefix = at ? at + '.' : '';
    const data = { ...item.data };
    for (const [key, field] of Object.entries(contract.data)) {
      if (!own(data, key)) continue;
      const fieldPath = `${prefix}data.${key}`;
      const value = data[key];
      const meanings = regionBound.get(`${item.component}.${key}`) ?? field.bind?.meanings ?? null;
      const bindingOnly = field.model_text === false || regionBound.has(`${item.component}.${key}`);
      if (!isBindValue(value)) {
        if (bindingOnly && value !== undefined) {
          errors.push(`${fieldPath}: this field takes only a value that the page bound, as { "bind": "<name>" }`);
        }
        data[key] = walkValue(value, field, fieldPath);
        continue;
      }
      if (!field.bind) {
        errors.push(`${fieldPath}: this field does not take a bound value`);
        continue;
      }
      const extra = Object.keys(value).filter((name) => name !== 'bind');
      for (const name of extra) errors.push(`${fieldPath}.${shown(name)}: unknown key`);
      const name = value.bind;
      if (typeof name !== 'string' || !own(values, name)) {
        errors.push(`${fieldPath}: no value has the binding name ${shown(name)}`);
        continue;
      }
      const binding = values[name];
      if (!meanings) errors.push(`${fieldPath}: the field accepts no bound meaning here`);
      else if (!meanings.includes(binding.meaning)) {
        errors.push(`${fieldPath}: the field accepts ${either(meanings)} here, not ${binding.meaning}`);
      }
      const labelKey = field.bind.label;
      if (own(item.data, labelKey) && item.data[labelKey] !== binding.label) {
        errors.push(`${prefix}data.${labelKey}: must be the label of the binding ${name}, or absent`);
      }
      if (extra.length) continue;
      data[key] = binding.value;
      data[labelKey] = binding.label;
      placed.set(fieldPath.slice(path ? path.length + 1 : 0), binding);
    }
    return { ...item, data };
  };

  const resolved = walkFill(fill, path);
  return { errors, fill: errors.length ? fill : resolved, bound: errors.length ? new Map() : placed };
}
