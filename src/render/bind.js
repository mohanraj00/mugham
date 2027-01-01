// Values that the page bound in code, and the fields that accept model text (catalog/schema/README.md, "Model text
// and bound values"). A fill names a binding as { "bind": "<name>" }. The kit shows the full binding as one unit: the
// value, the label, the unit, the subject and the citation. A fill cannot set one of them.
// The functions never change their arguments.
import CONTRACT_SCHEMA from '../../catalog/schema/contract.schema.json' with { type: 'json' };
import { citationErrors } from './locator.js';
import { diagnostic, errorTexts, textHint } from './diagnostics.js';
import { isSourceKind } from '../source-kinds.js';
import { BOUND_ONLY, MAX_DEPTH, NUMBER, append, dateRangeProblem, fieldErrors, fillDiagnostics, isLocalDateTime, schemaErrors, targets, timeProblem } from './validate.js';

// The context { values, bound } of an element with bound values. The kit sets it before the fill, and a fill cannot
// set it. The element checks each fill against it, also a later one.
export const BOUND_CONTEXT = Symbol('bound context');
// The bound values in the current fill of an element with a context, as a map from the path of a field to its
// binding. Without a context, it is not set.
export const BOUND_VALUES = Symbol('bound values');

// Shows the new values of a context in a mounted element that keeps its state.
export const REBIND = Symbol('new bound values');

export const MAX_VALUES = 100;
export const MAX_MEANINGS = 20;
const BINDING_NAME = /^[a-z][a-z0-9]*([_-][a-z0-9]+)*$/;
const MEANING = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MAX_NAME = 40;
// The rule of a text field with the format name.
const NAME_FORMAT = CONTRACT_SCHEMA.$defs.field_name;
const KEYS = new Set(['value', 'data', 'label', 'unit', 'subject', 'citation', 'meaning', 'source']);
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
const limitProblem = (text, { min_length = 0, max_length = Infinity }) => {
  const total = count(text);
  return total < min_length || total > max_length;
};
const either = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}` : list[0]);

// The display text of a list has this text between its items.
const SEPARATOR = ', ';
const MAX_ITEMS = 500;

// True if the display text of a binding gives its typed value again (catalog/schema/README.md, "Typed bound values").
function readsAs(text, data) {
  if (typeof data === 'string') return text === data;
  if (typeof data === 'number') return NUMBER.test(text) && Number(text) === data;
  if (typeof data === 'boolean') return text === String(data);
  if (!Array.isArray(data) || data.length > MAX_ITEMS) return false;
  const items = text.split(SEPARATOR);
  const scalar = data.every((item) => typeof item === 'string') || (data.length === 2 && data.every(Number.isFinite));
  return scalar && items.length === data.length && data.every((item, index) => readsAs(items[index], item));
}

// The value that a field of a contract gets from a binding: the display text for a text field, else the typed value.
export const boundValue = (binding, field) => (['text', 'enum'].includes(field.type) || !own(binding, 'data')
  ? (['text', 'enum', 'date'].includes(field.type) ? binding.value : undefined) : binding.data);

// What a control of the kit can keep. A value that the control changes or refuses would not be the value of the page.
const CONTROL_RULES = {
  'field.value': (value) => (/[\r\n]/.test(value) ? 'must have no line break' : ''),
  'text-cell.value': (value) => (/[\r\n]/.test(value) ? 'must have no line break' : ''),
  'long-text-field.value': (value) => (value.includes('\r') ? 'must have no carriage return' : ''),
  'time-field.value': (value) => timeProblem(value, {}) ?? '',
  'date-time-field.value': (value) => (isLocalDateTime(value) ? '' : 'must be a date and time as YYYY-MM-DDTHH:MM'),
  'date-range-field.value': (value) => (dateRangeProblem(value, {}) ? 'the end date is before the start date' : ''),
};

// A value of a field that names a binding: an object with the key bind.
export const isBindValue = (value) => isObject(value) && own(value, 'bind');

// The errors of one binding { value, label, unit, subject, citation, meaning, source }. path starts each error.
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
  if (own(binding, 'data') && !(typeof binding.value === 'string' && readsAs(binding.value, binding.data))) {
    errors.push(`${path}.data: must be the typed value that the text in value gives`);
  }
  if (!own(binding, 'meaning')) errors.push(`${path}.meaning: a required field is missing`);
  else if (!isName(binding.meaning, MEANING)) errors.push(`${path}.meaning: must be a lowercase name of 1 to ${MAX_NAME} characters`);
  if (own(binding, 'source') && !isSourceKind(binding.source)) errors.push(`${path}.source: must be a source kind that the page declared`);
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
    if (!found.length) result[name] = Object.freeze({ ...binding, ...(own(binding, 'citation') ? { citation: Object.freeze(binding.citation) } : {}),
      ...(Array.isArray(binding.data) ? { data: Object.freeze(binding.data) } : {}) });
  }
  if (errors.length) throw new TypeError(`${label}: ${errors.join('; ')}`);
  return Object.freeze(result);
}

// A frozen copy of the bound fields of a region or a mount { "<component>.<field>": [meaning, ...] }, or a TypeError.
// In such a field, a fill gives only a binding with one of the meanings.
export function boundOf(bound, catalog, label) {
  let copy;
  try {
    copy = structuredClone(bound);
  } catch {
    throw new TypeError(`${label}: must be data`);
  }
  if (!isObject(copy)) throw new TypeError(`${label}: must be an object`);
  const errors = [];
  const result = Object.create(null);
  for (const [key, meanings] of Object.entries(copy)) {
    const path = `${label}.${shown(key)}`;
    const [name, field, more] = key.split('.');
    const contract = own(catalog, name) ? catalog[name] : undefined;
    if (more !== undefined || field === undefined || !contract) {
      errors.push(`${path}: must name a component and its field, as <component>.<field>`);
      continue;
    }
    if (!own(contract.data, field) || !own(contract.data[field], 'bind')) {
      errors.push(`${path}: the field ${shown(field)} of ${name} does not take a bound value`);
    }
    if (!Array.isArray(meanings) || meanings.length < 1 || meanings.length > MAX_MEANINGS
      || !meanings.every((meaning) => isName(meaning, MEANING)) || new Set(meanings).size !== meanings.length) {
      errors.push(`${path}: must be a list of 1 to ${MAX_MEANINGS} different lowercase names`);
      continue;
    }
    result[key] = Object.freeze(meanings);
  }
  if (errors.length) throw new TypeError(errors.join('; '));
  return Object.freeze(result);
}

// The meanings that a field accepts: the list of the region or the mount, else the list of the contract, else null.
const meaningsOf = (bound, name, key, field) => (own(bound, `${name}.${key}`) ? bound[`${name}.${key}`] : field.bind?.meanings ?? null);

// The names of the bindings of the page that have one of the meanings.
const namesOf = (values, meanings) => Object.keys(values).filter((name) => meanings?.includes(values[name].meaning));

// If a fill gives only a binding in this field, and no model text.
const isBoundOnly = (bound, name, key, field) => field.model_text === false || own(bound, `${name}.${key}`);

// What a field of a component takes from the bindings of the page: { only, names }, or null if the field takes no
// binding. With only, the field refuses model text. The fill check, the schemas and the brief use the same rule.
export function fieldBinding({ values, bound }, name, key, field) {
  if (!field.bind) return null;
  return { only: isBoundOnly(bound, name, key, field), names: namesOf(values, meaningsOf(bound, name, key, field)) };
}

// Each value must fit each field that accepts its meaning. Else a fill that names the binding could never pass, and a
// model could not correct it.
function fitErrors({ values, bound }, catalog) {
  const errors = [];
  for (const [name, contract] of Object.entries(catalog)) {
    for (const [key, field] of Object.entries(contract.data)) {
      const meanings = field.bind ? meaningsOf(bound, name, key, field) : null;
      if (!meanings) continue;
      const pairs = [...(field.type === 'text' ? [['value', key]] : []), ...(field.bind.label ? [['label', field.bind.label]] : [])];
      for (const [id, binding] of Object.entries(values)) {
        if (!meanings.includes(binding.meaning)) continue;
        for (const [part, target] of pairs) {
          const { min_length, max_length, format } = contract.data[target];
          if (limitProblem(binding[part], contract.data[target])) {
            errors.push(`values.${id}.${part}: must fit ${name}.${target}. ${textHint(min_length, max_length)}`);
          } else if (format === 'name' && schemaErrors(binding[part], NAME_FORMAT).length) {
            errors.push(`values.${id}.${part}: must fit ${name}.${target}. Give lowercase words with _ between them, at most ${NAME_FORMAT.maxLength} characters.`);
          }
        }
        const typed = boundValue(binding, field);
        const problem = field.type !== 'text' && typed === undefined ? `data.${key}: give the typed value of the type ${field.type}`
          : (field.type === 'text' ? [] : errorTexts(fieldErrors(typed, field, `data.${key}`)))[0] ?? CONTROL_RULES[`${name}.${key}`]?.(typed);
        if (problem) errors.push(`values.${id}.${field.type === 'text' || !own(binding, 'data') && typed !== undefined ? 'value' : 'data'}: must fit ${name}.${key}: ${problem}`);
      }
    }
  }
  return errors;
}

// The context of a mount, a region or a check: a frozen { values, bound }, or null with no bound value. values and
// bound come from the page. values can be a copy from valuesOf. An error causes a TypeError.
export function contextOf(values, bound, catalog, label, boundLabel = `${label}: bound`) {
  if (values === undefined && bound === undefined) return null;
  if (values === undefined) throw new TypeError(`${boundLabel}: values is necessary with bound`);
  const context = Object.freeze({
    values: valuesOf(values, `${label}: values`),
    bound: boundOf(bound === undefined ? {} : bound, catalog, boundLabel),
  });
  const errors = fitErrors(context, catalog);
  if (errors.length) throw new TypeError(`${label}: ${errors.join('; ')}`);
  return context;
}

// The correction text of a field that needs a different binding. It gives the names of the bindings of the page that
// the field accepts, and never a value.
function bindingHint(values, meanings) {
  const names = namesOf(values, meanings);
  return names.length ? `Give { "bind": "<name>" } with the name ${either(names)}.` : 'No bound value fits this field. Do not use the field.';
}

// The check of the bindings in a fill, and the fill that the kit shows. context is { values, bound }. The walk follows
// the contract of each fill, as the fill check does. A value that does not have the shape of its field stays as it
// is, and the fill check gives its error.
// Returns { errors, fill, bound }: fill has the value of each binding in its field and the label of the binding in
// the label field, and bound maps the path of each bound field in the fill to its binding.
export function resolveBindings(fill, catalog, { values = {}, bound = {} } = {}, path = '') {
  const errors = [];
  const placed = new Map();
  const add = (...args) => append(errors, [diagnostic(...args)]);

  // scope gives what a fill takes from the fills around it: the columns of a grid, the label of the column of a cell, and
  // group for a field in a repeated group.
  const walkValue = (value, field, at, depth, scope) => {
    if (field?.type === 'component') {
      const name = isObject(value) ? value.component : undefined;
      if (typeof name !== 'string' || !own(catalog, name)) return value;
      return (field.field ? catalog[name].field === true : targets(field).includes(name)) ? walkFill(value, at, depth + 1, scope) : value;
    }
    if (field?.type === 'list' && Array.isArray(value) && value.length <= field.max_items) {
      return value.map((each, index) => walkValue(each, field.items, `${at}[${index}]`, depth, scope.columns ? { ...scope, label: scope.columns[index]?.data?.label } : scope));
    }
    if (field?.type === 'record' && isObject(value)) return walkData(value, field.fields, at + '.', depth, scope);
    return value;
  };

  const walkData = (data, fields, prefix, depth, scope) => {
    const copy = { ...data };
    for (const [key, field] of Object.entries(fields)) {
      if (own(copy, key)) copy[key] = walkValue(copy[key], field, prefix + key, depth, scope);
    }
    return copy;
  };

  const walkFill = (item, at, depth, scope = {}) => {
    if (depth > MAX_DEPTH || !isObject(item) || !isObject(item.data) || typeof item.component !== 'string'
      || !own(catalog, item.component)) return item;
    const contract = catalog[item.component];
    const prefix = at ? at + '.' : '';
    const inner = item.component === 'data-grid' ? { columns: Array.isArray(item.data.columns) ? item.data.columns : [] }
      : item.component === 'field-group' ? { group: true } : item.component === 'data-grid-row' ? scope : { group: scope.group };
    const data = walkData(item.data, contract.data, prefix + 'data.', depth, inner);
    for (const [key, field] of Object.entries(contract.data)) {
      if (!(field.type === 'text' || field.bind) || !own(data, key)) continue;
      const fieldPath = `${prefix}data.${key}`;
      const value = data[key];
      const meanings = meaningsOf(bound, item.component, key, field);
      if (!isBindValue(value)) {
        if ((field.type !== 'text' || typeof value === 'string') && isBoundOnly(bound, item.component, key, field)) {
          add(fieldPath, 'model-text-not-allowed', BOUND_ONLY, { hint: bindingHint(values, meanings) });
        }
        continue;
      }
      if (!field.bind) {
        add(fieldPath, 'type-mismatch', 'this field does not take a bound value', { hint: 'Give text.' });
        continue;
      }
      // A repeated group shows its fields with no place for the subject and the source of a binding.
      if (scope.group) {
        add(fieldPath, 'type-mismatch', 'a field of a repeated group does not take a bound value', { hint: 'Do not use a bound value here.' });
        continue;
      }
      const extra = Object.keys(value).filter((name) => name !== 'bind');
      for (const name of extra) add(`${fieldPath}.${shown(name)}`, 'unknown-field', 'unknown key', { correctionPath: fieldPath });
      const name = value.bind;
      if (typeof name !== 'string') {
        add(fieldPath + '.bind', 'type-mismatch', 'must be a string', { hint: bindingHint(values, meanings) });
        continue;
      }
      if (!own(values, name)) {
        add(fieldPath, 'unknown-binding', `no value has the binding name ${shown(name)}`, { hint: bindingHint(values, meanings) });
        continue;
      }
      const binding = values[name];
      if (!meanings) {
        add(fieldPath, 'meaning-mismatch', 'the field accepts no bound meaning here', { hint: bindingHint(values, meanings) });
      } else if (!meanings.includes(binding.meaning)) {
        add(fieldPath, 'meaning-mismatch', `the field accepts ${either(meanings)} here, not ${binding.meaning}`,
          { hint: bindingHint(values, meanings) });
      }
      if (field.bind.label_of) {
        // The label of the column is the label of the value, so it must be the label of the binding.
        if (scope.label !== binding.label) {
          add(fieldPath, 'label-mismatch', `the label of the column must be the label of the binding ${name}`, { hint: `Put the bound value in a column with the label ${JSON.stringify(binding.label)}.` });
        }
        data[key] = boundValue(binding, field);
        placed.set(fieldPath.slice(path ? path.length + 1 : 0), binding);
        continue;
      }
      const label = field.bind.label;
      if (own(data, label) && data[label] !== binding.label) {
        add(`${prefix}data.${label}`, 'label-mismatch', `must be the label of the binding ${name}, or absent`,
          { hint: 'Remove the label. The kit shows the label of the bound value.' });
      }
      data[key] = boundValue(binding, field);
      data[label] = binding.label;
      placed.set(fieldPath.slice(path ? path.length + 1 : 0), binding);
    }
    return { ...item, data };
  };

  const resolved = walkFill(fill, path, 0);
  return errors.length ? { errors, fill, bound: new Map() } : { errors, fill: resolved, bound: placed };
}

// The full check of a fill with a context: first its bindings, then the fill that the kit shows, with the fill check.
// Returns the value of resolveBindings with the errors of the two checks.
export function boundDiagnostics(fill, catalog, context, path = '') {
  const result = resolveBindings(fill, catalog, context, path);
  if (result.errors.length) return result;
  const placed = new Set([...result.bound.keys()].map((key) => (path ? `${path}.${key}` : key)));
  return { ...result, errors: fillDiagnostics(result.fill, catalog, path, 0, placed) };
}
