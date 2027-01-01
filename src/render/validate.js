// The browser validator of a fill and of a contract. It gives the same errors as tools/catalog.py for each
// case in conformance/v1/catalog/fills.json and conformance/v1/catalog/contracts.json. A fill with an error is
// refused.
// The validator never changes the fill or the contract.
import CONTRACT_SCHEMA from '../../catalog/schema/contract.schema.json' with { type: 'json' };
import FILL_SCHEMA from '../../catalog/schema/fill.schema.json' with { type: 'json' };
import { isNumberPair, rangeDiagnostics } from './range.js';
import { sourceShapeDiagnostics } from './source.js';
import { followUpShapeDiagnostics } from '../actions/follow-up.js';
import { countHint, diagnostic, errorTexts, textHint } from './diagnostics.js';

export { parseLinkURL } from './rich-text-value.js';

const KEYWORDS = new Set(['$schema', '$id', '$defs', '$ref', 'title', 'description', 'type', 'properties', 'required',
  'additionalProperties', 'propertyNames', 'minProperties', 'maxProperties', 'items', 'minItems', 'maxItems',
  'uniqueItems', 'enum', 'const', 'pattern', 'minLength', 'maxLength', 'minimum', 'maximum', 'oneOf']);
const TYPE_NAMES = { object: 'an object', array: 'a list', string: 'a string', boolean: 'true or false',
  integer: 'an integer', number: 'a number', null: 'null' };
export const MAX_DEPTH = 8;
// The maximum number of unknown keys that get one error each. More unknown keys get one error in all.
const MAX_UNKNOWN = 10;
// A declared name has 40 characters at most. An error shows only the first 40 characters of a longer key,
// because the size of a key can have no limit.
const MAX_NAME = 40;
const shown = (key) => {
  let start = '';
  let count = 0;
  for (const character of key) {
    count += 1;
    if (count > MAX_NAME) return start + '...';
    start += character;
  }
  return key;
};
const DATE = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
// A decimal number with an optional exponent, as String() writes a number.
export const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
// The types of the items of a list that can take a bound value.
const BOUND_ITEMS = ['text', 'date', 'number'];
const TIME = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;
const TIME_ZONE = /^[A-Za-z_][A-Za-z0-9_+-]*(\/[A-Za-z_][A-Za-z0-9_+-]*)+$/;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
// Count the code points of text, but stop after limit + 1. Thus a very long text gets its error
// quickly, and the count makes no copy of the text.
const length = (text, limit = Infinity) => {
  let count = 0;
  for (const _ of text) {
    count += 1;
    if (count > limit) break;
  }
  return count;
};
// The validator keeps 100 errors at most, and then one error with the root path that says that it stopped.
// It adds the errors one at a time. Thus a fill with very many errors cannot go over the argument limit of the
// engine (#238). Each conformance case has fewer errors, so its errors stay the same as in tools/catalog.py.
const MAX_CHECK_ERRORS = 100;
const STOPPED = `more than ${MAX_CHECK_ERRORS} errors, and the validator stopped`;
const tooManyErrors = (path) => diagnostic(path, 'too-many-errors', STOPPED);
const full = (errors) => errors.at(-1)?.code === 'too-many-errors' && errors.at(-1).path === '(fill)';

// The detail of the error for a literal in a field that takes only a bound value.
export const BOUND_ONLY = 'this field takes only a value that the page bound, as { "bind": "<name>" }';

export function append(errors, more) {
  for (const error of more) {
    if (full(errors)) break;
    errors.push(errors.length >= MAX_CHECK_ERRORS ? tooManyErrors('(fill)') : error);
  }
  return errors;
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isType(value, name) {
  switch (name) {
    case 'object': return isObject(value);
    case 'array': return Array.isArray(value);
    case 'string': return typeof value === 'string';
    case 'boolean': return typeof value === 'boolean';
    case 'integer': return Number.isInteger(value);
    case 'number': return typeof value === 'number' && Number.isFinite(value);
    case 'null': return value === null;
    default: throw new Error('unknown schema type ' + name);
  }
}

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (isObject(value)) return '{' + Object.keys(value).sort().map((k) => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}

export function schemaErrors(value, schema, root = schema, path = '', label = '(value)') {
  return errorTexts(schemaDiagnostics(value, schema, root, path, label));
}

function numberHint(min, max, type = 'a number') {
  const lower = min === undefined ? '' : ` of at least ${min}`;
  const upper = max === undefined ? '' : `${lower ? ' and' : ' of'} at most ${max}`;
  return `Give ${type}${lower}${upper}.`;
}

function schemaHint(schema) {
  if (own(schema, 'const')) return `Give ${JSON.stringify(schema.const)}.`;
  if (own(schema, 'enum')) return `Give one of ${schema.enum.map((item) => JSON.stringify(item)).join(', ')}.`;
  if (own(schema, 'maxLength') || schema.minLength) return textHint(schema.minLength, schema.maxLength);
  if (own(schema, 'maxItems') || schema.minItems) return countHint(schema.minItems, schema.maxItems, 'items');
  if (own(schema, 'maxProperties') || schema.minProperties) return countHint(schema.minProperties, schema.maxProperties, 'keys');
  if (schema.type === 'number' || schema.type === 'integer') return numberHint(schema.minimum, schema.maximum, TYPE_NAMES[schema.type]);
  if (schema.type) return `Give ${TYPE_NAMES[schema.type]}.`;
  return undefined;
}

function patternHint(schema) {
  if (schema === FILL_SCHEMA.properties.version) return 'Give a version as MAJOR.MINOR.PATCH.';
  if (schema === FILL_SCHEMA.properties.component) return `Give a lowercase component name of at most ${schema.maxLength} characters.`;
  if (schema === FILL_SCHEMA.properties.slots.properties.citation.properties.locator) {
    return `Give an HTTPS address of at most ${schema.maxLength} characters.`;
  }
  return schema.maxLength === undefined ? 'Use the declared format.' : `Use the declared format with at most ${schema.maxLength} characters.`;
}

export function schemaDiagnostics(value, schema, root = schema, path = '', label = '(value)', safePath = path) {
  for (const key of Object.keys(schema)) {
    if (!KEYWORDS.has(key)) throw new Error('unsupported schema keyword ' + key);
  }
  const at = path || label;
  if (own(schema, '$ref')) {
    const ref = schema.$ref;
    if (!ref.startsWith('#/$defs/')) throw new Error('unsupported $ref ' + ref);
    return schemaDiagnostics(value, root.$defs[ref.slice('#/$defs/'.length)], root, path, label, safePath);
  }
  const correctionPath = safePath || label;
  const fail = (code, detail) => diagnostic(at, code, detail, { hint: schemaHint(schema), correctionPath });
  if (own(schema, 'oneOf')) {
    const results = schema.oneOf.map((branch) => schemaDiagnostics(value, branch, root, path, label, safePath));
    const passed = results.filter((errors) => errors.length === 0).length;
    if (passed > 1) return [diagnostic(at, 'not-allowed-value', 'matches more than one form', { correctionPath })];
    if (passed === 0) return results.reduce((best, errors) => (errors.length < best.length ? errors : best));
    // The other keywords of the schema also apply, for example the properties next to a oneOf of required keys.
  }
  if (own(schema, 'const') && canonical(value) !== canonical(schema.const)) {
    return [fail('not-allowed-value', `must be ${JSON.stringify(schema.const)}`)];
  }
  if (own(schema, 'enum') && !schema.enum.some((item) => canonical(item) === canonical(value))) {
    return [fail('not-allowed-value', `must be one of ${schema.enum.map((item) => JSON.stringify(item)).join(', ')}`)];
  }
  if (own(schema, 'type') && !isType(value, schema.type)) return [fail('type-mismatch', `must be ${TYPE_NAMES[schema.type]}`)];
  const errors = [];
  if (typeof value === 'string') {
    const count = length(value, own(schema, 'maxLength') ? schema.maxLength : (schema.minLength ?? 0));
    if (count < (schema.minLength ?? 0)) errors.push(fail('too-short', `fewer than ${schema.minLength} characters`));
    if (own(schema, 'maxLength') && count > schema.maxLength) errors.push(fail('too-long', `more than ${schema.maxLength} characters`));
    if (own(schema, 'pattern') && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push(diagnostic(at, 'invalid-format', `does not agree with the pattern ${schema.pattern}`,
        { hint: patternHint(schema), correctionPath }));
    }
  }
  if (isType(value, 'number')) {
    if (own(schema, 'minimum') && value < schema.minimum) errors.push(fail('out-of-range', `less than the minimum ${schema.minimum}`));
    if (own(schema, 'maximum') && value > schema.maximum) errors.push(fail('out-of-range', `more than the maximum ${schema.maximum}`));
  }
  if (Array.isArray(value)) {
    if (value.length < (schema.minItems ?? 0)) errors.push(fail('too-few', `fewer than ${schema.minItems} items`));
    // Do not read the items of a list that is too long. Its size can have no limit.
    if (own(schema, 'maxItems') && value.length > schema.maxItems) return [...errors, fail('too-many', `more than ${schema.maxItems} items`)];
    if (schema.uniqueItems && new Set(value.map(canonical)).size !== value.length) {
      errors.push(diagnostic(at, 'duplicate-value', 'the items are not unique', { correctionPath }));
    }
    if (own(schema, 'items')) {
      for (let index = 0; index < value.length && !full(errors); index += 1) {
        append(errors, schemaDiagnostics(value[index], schema.items, root, `${path}[${index}]`, label, `${safePath}[${index}]`));
      }
    }
  }
  if (isObject(value)) {
    const keys = Object.keys(value);
    if (keys.length < (schema.minProperties ?? 0)) errors.push(fail('too-few', `fewer than ${schema.minProperties} keys`));
    // Do not read the keys of an object that is too large. Its size can have no limit.
    if (own(schema, 'maxProperties') && keys.length > schema.maxProperties) return [...errors, fail('too-many', `more than ${schema.maxProperties} keys`)];
    // An object with no maxProperties can have very many unknown keys. Do not make an error for each of them.
    const properties = schema.properties ?? {};
    if (schema.additionalProperties === false) {
      let unknown = 0;
      for (const key of keys) {
        if (!own(properties, key) && ++unknown > MAX_UNKNOWN) {
          return [...errors, diagnostic(at, 'too-many', `more than ${MAX_UNKNOWN} unknown keys`,
            { correctionPath, hint: 'Use only declared fields.' })];
        }
      }
    }
    for (const key of schema.required ?? []) {
      if (!own(value, key)) {
        const child = safePath ? `${safePath}.${key}` : key;
        errors.push(diagnostic(at, 'missing-required', `missing key ${key}`,
          { correctionPath, hint: `Give ${child}. ${schemaHint(properties[key] ?? {}) ?? ''}`.trim() }));
      }
    }
    for (const key of keys) {
      const child = path ? `${path}.${shown(key)}` : shown(key);
      if (own(schema, 'propertyNames')) {
        for (const error of schemaDiagnostics(key, schema.propertyNames, root, child, label, safePath)) {
          errors.push(diagnostic(child, error.code, `the key name ${error.message.split(': ').slice(1).join(': ')}`,
            { correctionPath, hint: 'Use the declared format for key names.' }));
        }
      }
      if (full(errors)) break;
      if (own(properties, key)) {
        const safeChild = safePath ? `${safePath}.${key}` : key;
        append(errors, schemaDiagnostics(value[key], properties[key], root, child, label, safeChild));
      } else if (schema.additionalProperties === false) {
        const code = schema === FILL_SCHEMA.properties.slots ? 'slot-not-declared' : 'unknown-field';
        errors.push(diagnostic(path || child, code, path ? `unknown key ${shown(key)}` : 'unknown key', { correctionPath }));
      } else if (isObject(schema.additionalProperties)) {
        append(errors, schemaDiagnostics(value[key], schema.additionalProperties, root, child, label, safePath));
      }
    }
  }
  return errors;
}

// Each field of a contract, with the items of a list and the fields of a record.
function fieldsOf(contract) {
  return Object.entries(contract.data).flatMap(([name, field]) => {
    const path = 'data.' + name;
    if (field.type !== 'list') return [[path, field]];
    const item = path + '.items';
    return [[path, field], [item, field.items],
      ...Object.entries(field.items.fields ?? {}).map(([key, nested]) => [item + '.fields.' + key, nested])];
  });
}

// The component names that a component field accepts: its name, or each item of its names.
export const targets = (field) => (own(field, 'names') ? field.names : [field.name]);
export const references = (contract) => fieldsOf(contract).filter(([, field]) => field.type === 'component' && !field.field)
  .flatMap(([path, field]) => targets(field).map((target) => [path, target]));

function reaches(catalog, start, goal) {
  const seen = new Set();
  const todo = [start];
  while (todo.length) {
    const name = todo.pop();
    if (name === goal) return true;
    if (seen.has(name) || !own(catalog, name)) continue;
    seen.add(name);
    for (const [, target] of references(catalog[name])) todo.push(target);
  }
  return false;
}

// The errors of one contract, with the rules of tools/catalog.py (catalog/schema/README.md). catalog maps a
// component name to a valid contract. Each component field must name a contract in catalog.
export function contractErrors(contract, catalog) {
  return errorTexts(contractDiagnostics(contract, catalog));
}

export function contractDiagnostics(contract, catalog) {
  const errors = schemaDiagnostics(contract, CONTRACT_SCHEMA, CONTRACT_SCHEMA, '', '(contract)');
  if (full(errors)) errors[errors.length - 1] = tooManyErrors('(contract)');
  if (errors.length) return errors;
  const partNames = new Set();
  (contract.parts ?? []).forEach(({ name }, index) => {
    if (partNames.has(name)) errors.push(diagnostic(`parts[${index}].name`, 'duplicate-value', 'the part name is not unique'));
    partNames.add(name);
  });
  if (!contract.states.includes('default')) errors.push(diagnostic('states', 'not-allowed-value', 'must include default'));
  const { accessibility } = contract;
  if (accessibility.role === 'none' && own(accessibility, 'name')) {
    errors.push(diagnostic('accessibility.name', 'not-allowed-value', 'a component with the role none has no accessible name'));
  }
  if (accessibility.role !== 'none' && !own(accessibility, 'name')) {
    errors.push(diagnostic('accessibility.name', 'missing-required', 'a component with a role needs an accessible name'));
  }
  if (own(accessibility.name ?? {}, 'field')) {
    const field = own(contract.data, accessibility.name.field) ? contract.data[accessibility.name.field] : undefined;
    if (!field || field.type !== 'text' || !field.required) {
      errors.push(diagnostic('accessibility.name', 'type-mismatch', 'the field must be a required text field'));
    }
  }
  for (const [path, field] of fieldsOf(contract)) {
    if ((field.min_length ?? 0) > (field.max_length ?? Infinity)) errors.push(diagnostic(path, 'invalid-limits', 'min_length is more than max_length'));
    if ((field.min_items ?? 0) > (field.max_items ?? Infinity)) errors.push(diagnostic(path, 'invalid-limits', 'min_items is more than max_items'));
    if ((field.minimum ?? -Infinity) > (field.maximum ?? Infinity)) errors.push(diagnostic(path, 'invalid-limits', 'minimum is more than maximum'));
    if (field.format === 'currency' && !own(field, 'currency')) errors.push(diagnostic(path + '.currency', 'missing-required', 'the format currency needs a currency code'));
    if (field.format !== 'currency' && own(field, 'currency')) errors.push(diagnostic(path + '.currency', 'conflicting-fields', 'only the format currency has a currency code'));
  }
  for (const [key, field] of Object.entries(contract.data)) {
    if (!own(field, 'columns_of')) continue;
    const { field: name } = field.columns_of;
    if (own(contract.data, name) ? contract.data[name].type !== 'source' : true) {
      errors.push(diagnostic(`data.${key}.columns_of.field`, 'unknown-field', `the contract has no source field ${name}`));
    }
    if (field.required) errors.push(diagnostic(`data.${key}.columns_of`, 'conflicting-fields', `the field ${key} must be optional`));
    if (field.items.type !== 'text') errors.push(diagnostic(`data.${key}.columns_of`, 'type-mismatch', `the items of the field ${key} must be text`));
  }
  // A field that takes a value that the page bound (catalog/schema/README.md, "Model text and bound values").
  const labelled = new Map();
  for (const [path, field] of fieldsOf(contract)) {
    if (field.model_text === false && !own(field, 'bind')) {
      errors.push(diagnostic(path + '.model_text', 'conflicting-fields', 'a field with model_text false must declare bind'));
    }
    if (!own(field, 'bind')) continue;
    if (path.split('.').length !== 2) {
      errors.push(diagnostic(path + '.bind', 'not-allowed-value', 'only a top-level field can take a bound value'));
      continue;
    }
    if (field.type === 'list' && !BOUND_ITEMS.includes(field.items.type)) {
      errors.push(diagnostic(path + '.bind', 'type-mismatch', `the items of a list with a bound value must be ${BOUND_ITEMS.join(' or ')}`));
      continue;
    }
    // The cells of a data grid have no label of their own. The label of their column names the value.
    if (own(field.bind, 'label_of')) {
      if (own(field.bind, 'label')) errors.push(diagnostic(path + '.bind', 'conflicting-fields', 'must have only one of label and label_of'));
      continue;
    }
    if (!own(field.bind, 'label')) {
      errors.push(diagnostic(path + '.bind', 'missing-required', 'missing key label'));
      continue;
    }
    const name = field.bind.label;
    const sibling = own(contract.data, name) ? contract.data[name] : undefined;
    if (`data.${name}` === path || sibling?.type !== 'text' || own(sibling, 'bind')) {
      errors.push(diagnostic(path + '.bind.label', 'unknown-field', `the contract has no other text field ${name} with no bind`));
      continue;
    }
    // A binding gives the text of its label field. Thus the field cannot be a choice of the fill or have two bindings.
    if (contract.exactly_one?.some((group) => group.includes(name))) {
      errors.push(diagnostic(path + '.bind.label', 'conflicting-fields', `the field ${name} must not be in exactly_one`));
    }
    if (labelled.has(name)) errors.push(diagnostic(path + '.bind.label', 'conflicting-fields', `the field ${labelled.get(name)} uses the label field ${name}`));
    else labelled.set(name, path.slice('data.'.length));
  }
  (contract.exactly_one ?? []).forEach((group, index) => group.forEach((name, item) => {
    const path = `exactly_one[${index}][${item}]`;
    if (!own(contract.data, name)) errors.push(diagnostic(path, 'unknown-field', `the contract has no field ${name}`));
    else if (contract.data[name].required) errors.push(diagnostic(path, 'conflicting-fields', `the field ${name} must be optional`));
  }));
  if (contract.ai_content && !contract.slots?.authorship?.required) {
    errors.push(diagnostic('slots.authorship', 'missing-required', 'a contract with ai_content must declare a required authorship slot'));
  }
  if (contract.page_only && (contract.ai_content || contract.field)) {
    errors.push(diagnostic('page_only', 'conflicting-fields', 'a page-only contract must have ai_content false and no field key'));
  }
  for (const [path, target] of references(contract)) {
    if (!own(catalog, target)) errors.push(diagnostic(path, 'unknown-component', `no contract has the name ${target}`));
    else if (catalog[target].page_only) errors.push(diagnostic(path, 'conflicting-fields', `only page code can fill ${target}, so it cannot be in a different component`));
    else if (reaches(catalog, target, contract.name)) errors.push(diagnostic(path, 'recursive-contract', `the contract contains itself through ${target}`));
  }
  return errors;
}

export function isDate(value) {
  const match = typeof value === 'string' ? DATE.exec(value) : null;
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  if (year < 1) return false;
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function outsideLimits(value, { earliest, latest }) {
  return (earliest !== undefined && value < earliest) || (latest !== undefined && value > latest);
}

export function dateRangeProblem([start, end], limits) {
  for (const [index, date, exists, outside] of [
    [0, start, 'field.start_exists', 'field.start_outside'],
    [1, end, 'field.end_exists', 'field.end_outside'],
  ]) {
    if (!isDate(date)) return { index, key: exists };
    if (outsideLimits(date, limits)) return { index, key: outside };
  }
  return end < start ? { key: 'field.end_before_start' } : null;
}

function timeMinutes(value) {
  const match = TIME.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function timeProblem(value, limits) {
  return timeCheck(value, limits)?.detail ?? null;
}

function timeCheck(value, limits) {
  const minutes = timeMinutes(value);
  if (minutes === null) return { code: 'invalid-format', detail: 'must be a time as HH:MM' };
  if (outsideLimits(value, limits)) return { code: 'out-of-range', detail: 'the time is outside the range' };
  const start = timeMinutes(limits.earliest) ?? 0;
  return (minutes - start) % (limits.step ?? 1) ? { code: 'out-of-range', detail: 'the time is off a step' } : null;
}

export function isLocalDateTime(value) {
  return value.length === 16 && value[10] === 'T' && isDate(value.slice(0, 10)) && timeMinutes(value.slice(11)) !== null;
}

export function hasTimeZoneForm(name) {
  return typeof name === 'string' && TIME_ZONE.test(name);
}

function dateAndTimeErrors(name, data, prefix) {
  const { value, earliest, latest } = data;
  if (name === 'date-range-field') {
    if (earliest > latest) return [diagnostic(prefix + 'earliest', 'invalid-limits', 'the earliest date is after the latest date',
      { hint: 'Give an earliest date that is at or before latest.' })];
    const problem = dateRangeProblem(value, data);
    if (!problem) return [];
    if (problem.index !== undefined) return [diagnostic(prefix + `value[${problem.index}]`, 'out-of-range', 'the date is outside the range',
      { hint: 'Give a date within earliest and latest.' })];
    return [diagnostic(prefix + 'value', 'invalid-limits', 'the end date is before the start date',
      { hint: 'Give an end date at or after the start date.' })];
  }
  if (name === 'time-field') {
    for (const [key, bound] of [['earliest', earliest], ['latest', latest]]) {
      if (bound !== undefined && timeMinutes(bound) === null) {
        return [diagnostic(prefix + key, 'invalid-format', 'must be a time as HH:MM', { hint: 'Give a time as HH:MM.' })];
      }
    }
    if (earliest > latest) return [diagnostic(prefix + 'earliest', 'invalid-limits', 'the earliest time is after the latest time',
      { hint: 'Give an earliest time that is at or before latest.' })];
    const problem = timeCheck(value, data);
    return problem ? [diagnostic(prefix + 'value', problem.code, problem.detail,
      { hint: 'Give a time as HH:MM within earliest and latest, on a permitted step.' })] : [];
  }
  if (!isLocalDateTime(value)) return [diagnostic(prefix + 'value', 'invalid-format', 'must be a date and time as YYYY-MM-DDTHH:MM',
    { hint: 'Give a date and time as YYYY-MM-DDTHH:MM.' })];
  return hasTimeZoneForm(data.time_zone) ? [] : [diagnostic(prefix + 'time_zone', 'invalid-format', 'must have the form Area/Location',
    { hint: 'Give a time zone in the form Area/Location.' })];
}

function fieldHint(field) {
  switch (field?.type) {
    case 'text': return textHint(field.min_length, field.max_length);
    case 'integer':
    case 'number': return numberHint(field.minimum, field.maximum, TYPE_NAMES[field.type]);
    case 'boolean': return 'Give true or false.';
    case 'number-or-pair': return 'Give a number or a pair of numbers.';
    case 'date': return 'Give a date as YYYY-MM-DD.';
    case 'enum': return `Give one of ${field.values.map((item) => JSON.stringify(item)).join(', ')}.`;
    case 'list': return countHint(field.min_items, field.max_items, 'items');
    case 'record': return 'Give an object.';
    case 'component': return field.field ? 'Give a fill for a declared field.' : `Give a fill for ${targets(field).join(' or ')}.`;
    case 'source': return 'Give a source reference with source and columns.';
    case 'follow_up': return 'Give a follow-up reference with followUp and label.';
    default: return undefined;
  }
}

// The errors of a value for a field of a contract, with no check of the source of the value.
export const fieldErrors = (value, field, path) => valueErrors(value, field, path, {}, 0, new Set([path]));

function valueErrors(value, field, path, catalog, depth, placed) {
  const fail = (code, detail) => [diagnostic(path, code, detail, { hint: fieldHint(field) })];
  if (field.model_text === false && !placed?.has(path) && !(field.type === 'text' && typeof value !== 'string')) {
    return [diagnostic(path, 'model-text-not-allowed', BOUND_ONLY)];
  }
  switch (field.type) {
    case 'text':
      if (typeof value !== 'string') return fail('type-mismatch', 'must be a string');
      if (length(value, field.max_length) > field.max_length) return fail('too-long', `more than ${field.max_length} characters`);
      if (length(value, field.max_length) < (field.min_length ?? 0)) return fail('too-short', `fewer than ${field.min_length} characters`);
      if (field.format === 'name') return schemaDiagnostics(value, CONTRACT_SCHEMA.$defs.field_name, CONTRACT_SCHEMA, path);
      return [];
    case 'number':
    case 'integer':
      if (!isType(value, field.type)) return fail('type-mismatch', `must be ${TYPE_NAMES[field.type]}`);
      if (own(field, 'minimum') && value < field.minimum) return fail('out-of-range', `less than the minimum ${field.minimum}`);
      if (own(field, 'maximum') && value > field.maximum) return fail('out-of-range', `more than the maximum ${field.maximum}`);
      return [];
    case 'boolean':
      return typeof value === 'boolean' ? [] : fail('type-mismatch', 'must be true or false');
    case 'number-or-pair':
      return Number.isFinite(value) || isNumberPair(value) ? [] : fail('type-mismatch', 'must be a number or a pair of numbers');
    case 'date':
      return isDate(value) ? [] : fail(typeof value === 'string' ? 'invalid-format' : 'type-mismatch', 'must be a date as YYYY-MM-DD');
    case 'enum':
      return typeof value === 'string' && field.values.includes(value) ? []
        : fail('not-allowed-value', `must be one of ${field.values.join(', ')}`);
    case 'list': {
      if (!Array.isArray(value)) return fail('type-mismatch', 'must be a list');
      if (value.length < (field.min_items ?? 0)) return fail('too-few', `fewer than ${field.min_items} items`);
      if (value.length > field.max_items) return fail('too-many', `more than ${field.max_items} items`);
      const errors = [];
      for (let index = 0; index < value.length && !full(errors); index += 1) {
        append(errors, valueErrors(own(value, index) ? value[index] : undefined, field.items, `${path}[${index}]`, catalog, depth, placed));
      }
      if (!errors.length && field.unique_items && new Set(value.map(canonical)).size !== value.length) {
        errors.push(diagnostic(path, 'duplicate-value', 'the items are not unique'));
      }
      return errors;
    }
    case 'record':
      return isObject(value) ? dataErrors(value, field.fields, path + '.', catalog, depth, placed) : fail('type-mismatch', 'must be an object');
    case 'component':
      if (isObject(value)) {
        const name = value.component;
        if (field.field) {
          if (typeof name === 'string' && own(catalog, name) && catalog[name].field !== true) {
            return [diagnostic(path + '.component', 'not-allowed-value', 'must be a field', { hint: fieldHint(field) })];
          }
        } else if (!targets(field).includes(name)) {
          return [diagnostic(path + '.component', 'not-allowed-value', `must be ${targets(field).join(' or ')}`, { hint: fieldHint(field) })];
        }
      }
      return fillDiagnostics(value, catalog, path, depth + 1, placed);
    case 'source':
      return sourceShapeDiagnostics(value, field.operations, path);
    case 'follow_up':
      return followUpShapeDiagnostics(value, path);
    default:
      throw new Error('unknown field type ' + field.type);
  }
}

// A contract can name groups of optional fields, and a fill gives exactly one field of each group. For example, a
// table gives its rows, or a source that the page bound.
function exactlyOneErrors(contract, data, prefix) {
  return (contract.exactly_one ?? []).flatMap((group) => {
    const given = group.filter((key) => own(data, key));
    return given.length === 1 ? [] : [diagnostic(prefix + 'data', 'conflicting-fields', `give exactly one of the fields ${group.join(' and ')}`,
      { hint: `Give exactly one of these fields: ${group.join(', ')}.` })];
  });
}

// A list field can label the columns of a source field: one item for each source column, after the first skip
// columns. The list goes only with the source. For example, a card grid gives one label for each shown column.
function columnsOfErrors(contract, data, prefix) {
  const errors = [];
  for (const [key, field] of Object.entries(contract.data)) {
    if (!own(field, 'columns_of')) continue;
    const { field: name, skip } = field.columns_of;
    const each = `one for each column of the field ${name}${skip ? ' after the first' : ''}`;
    const at = `${prefix}data.${key}`;
    if (!own(data, name)) {
      if (own(data, key)) errors.push(diagnostic(at, 'conflicting-fields', `give this field only with the field ${name}`,
        { hint: `Give this field only with ${name}.` }));
      continue;
    }
    const count = data[name].columns.length - skip;
    const hint = `Give ${each}.`;
    if (count < 1) errors.push(diagnostic(`${prefix}data.${name}.columns`, 'too-few', `give at least ${skip + 1} columns`,
      { hint: `Give at least ${skip + 1} columns.` }));
    else if (!own(data, key)) errors.push(diagnostic(at, 'missing-required', `give ${count} ${count === 1 ? 'item' : 'items'}, ${each}`, { hint }));
    else if (data[key].length !== count) {
      errors.push(diagnostic(at, 'count-mismatch', `must have ${count} ${count === 1 ? 'item' : 'items'}, ${each}`, { hint }));
    }
  }
  return errors;
}

export function multiChoiceCountLimit(count, { min_items = 0, max_items = 500 }) {
  if (count < min_items) return 'min_items';
  if (count > max_items) return 'max_items';
  return null;
}

// Use the same code points and grammar as is_navigation_href in tools/catalog.py.
const NAVIGATION_FORBIDDEN = /[\x00-\x20\x7f-\x9f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff\\]/;
const NAVIGATION_HTTPS = /^https:\/\/([^:/?#]+)(?::([0-9]{1,5}))?(?:[/?#].*)?$/i;
const DNS_LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

export function navigationHref(value) {
  if (typeof value !== 'string' || !value || NAVIGATION_FORBIDDEN.test(value)) return null;
  const address = NAVIGATION_HTTPS.exec(value);
  if (!address) {
    return value.startsWith('//') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(value) ? null : value;
  }
  const [, host, port] = address;
  if (/^[0-9.]+$/.test(host) || !host.split('.').every((label) => DNS_LABEL.test(label))) return null;
  return port === undefined || Number(port) <= 65535 ? value : null;
}

function multiChoiceErrors({ choices, value = [], ...limits }, prefix) {
  if (limits.min_items > limits.max_items) {
    return [diagnostic(prefix + 'min_items', 'invalid-limits', 'must be at most max_items', { hint: 'Give min_items at or below max_items.' })];
  }
  const limit = multiChoiceCountLimit(value.length, limits);
  if (limit) {
    const few = limit === 'min_items';
    return [diagnostic(prefix + 'value', few ? 'too-few' : 'too-many', `${few ? 'fewer' : 'more'} than ${limits[limit]} items`,
      { hint: 'Follow the stated min_items and max_items.' })];
  }
  const positions = new Map(choices.map((choice, index) => [choice, index]));
  let previous = -1;
  for (const [index, choice] of value.entries()) {
    const position = positions.get(choice);
    if (position === undefined) return [diagnostic(prefix + `value[${index}]`, 'not-allowed-value', 'the value is not one of the choices',
      { hint: 'Use a value from choices.' })];
    if (position <= previous) return [diagnostic(prefix + 'value', 'invalid-format', 'use the order of the choices',
      { hint: 'Use the order of choices.' })];
    previous = position;
  }
  return [];
}

function dataErrors(data, fields, prefix, catalog, depth, placed) {
  const keys = Object.keys(data);
  const max = FILL_SCHEMA.properties.data.maxProperties;
  const path = prefix.slice(0, -1);
  if (keys.length > max) return [diagnostic(path, 'too-many', `more than ${max} keys`, { hint: countHint(0, max, 'keys') })];
  const errors = [];
  for (const key of keys) {
    if (full(errors)) break;
    if (!own(fields, key)) append(errors, [diagnostic(prefix + shown(key), 'unknown-field', 'the contract does not declare this field',
      { correctionPath: path })]);
  }
  for (const [key, field] of Object.entries(fields)) {
    if (full(errors)) break;
    if (own(data, key)) append(errors, valueErrors(data[key], field, prefix + key, catalog, depth, placed));
    else if (field.required) append(errors, [diagnostic(prefix + key, 'missing-required', 'a required field is missing',
      { hint: fieldHint(field) })]);
  }
  return errors;
}

const WORK_ITEMS = new Map([
  ['run-steps', ['steps', 'name']],
  ['plan', ['tasks', 'name']],
  ['approval-queue', ['items', 'title', 'summary']],
]);

const PAGE_TEXT_FIELDS = new Map([
  ['empty-state', ['title', 'text']], ['skeleton', ['label']], ['badge', ['text']], ['avatar', ['name']],
]);

// The problem of a fill version for a contract version, or null. A contract of major version 0 needs the exact
// version. From major version 1, the fill needs the same major version and a minor version that is not larger.
// Thus a fill stays valid after a contract gets a new optional field. The patch number does not count.
export function versionProblem(fillVersion, contractVersion) {
  const [major, minor] = contractVersion.split('.').map(Number);
  if (major === 0) return fillVersion === contractVersion ? null : `must be ${contractVersion}`;
  const [fillMajor, fillMinor] = fillVersion.split('.').map(Number);
  if (fillMajor === major && fillMinor <= minor) return null;
  return `must have the major version ${major} and a minor version of ${minor} maximum`;
}

// The part of a valid fill version that the version rule reads. From major version 1, it is the major and the
// minor version, because the patch number does not count. For major version 0, it is the full version. Two fill
// versions with the same key are equal for the rule.
export function versionKey(fillVersion) {
  const [major, minor] = fillVersion.split('.').map(Number);
  return major === 0 ? fillVersion : `${major}.${minor}`;
}

// catalog maps a component name to its contract. CI validates each contract with tools/catalog.py.
export function fillErrors(fill, catalog, path = '', depth = 0) {
  return errorTexts(fillDiagnostics(fill, catalog, path, depth));
}

// placed is the set of the paths whose text comes from a bound value (bind.js), or nothing. Only such a text can be in a
// field with model_text false.
export function fillDiagnostics(fill, catalog, path = '', depth = 0, placed = undefined) {
  const prefix = path ? path + '.' : '';
  if (depth > MAX_DEPTH) return [diagnostic(path || '(fill)', 'too-deep', 'the fill is nested too deep',
    { hint: `Use at most ${MAX_DEPTH} levels of nested fills.` })];
  const schema = schemaDiagnostics(fill, FILL_SCHEMA, FILL_SCHEMA, path, '(fill)');
  if (schema.length) return schema;
  const contract = own(catalog, fill.component) ? catalog[fill.component] : undefined;
  if (contract === undefined) return [diagnostic(prefix + 'component', 'unknown-component', `no contract has the name ${fill.component}`)];
  const version = versionProblem(fill.version, contract.version);
  if (version) return [diagnostic(prefix + 'version', 'unknown-version', version, { hint: `The version ${version}.` })];
  const data = fill.data;
  const errors = dataErrors(data, contract.data, prefix + 'data.', catalog, depth, placed);
  if (!errors.length) append(errors, exactlyOneErrors(contract, data, prefix));
  if (!errors.length) append(errors, columnsOfErrors(contract, data, prefix));
  if (!errors.length && fill.component === 'range-field' && contract.data.value?.type === 'number-or-pair'
    && [data.minimum, data.maximum, data.step].every(Number.isFinite) && own(data, 'value')) {
    append(errors, rangeDiagnostics(data, prefix + 'data.'));
  }
  if (!errors.length && fill.component === 'select-field' && contract.data.choices?.items?.type === 'text' && Array.isArray(data.choices)) {
    if (data.choices.length === 0) errors.push(diagnostic(prefix + 'data.choices', 'too-few', 'give at least one choice',
      { hint: 'Give at least one choice.' }));
    else if (new Set(data.choices).size !== data.choices.length) {
      errors.push(diagnostic(prefix + 'data.choices', 'duplicate-value', 'the choices must be unique'));
    } else if (own(data, 'value') && !data.choices.includes(data.value)) {
      errors.push(diagnostic(prefix + 'data.value', 'not-allowed-value', 'the value is not one of the choices',
        { hint: 'Use a value from choices.' }));
    }
  }
  if (!errors.length && fill.component === 'multi-choice-field' && contract.data.value?.type === 'list'
    && Array.isArray(data.choices)) {
    append(errors, multiChoiceErrors(data, prefix + 'data.'));
  }
  if (!errors.length && ['date-range-field', 'time-field', 'date-time-field'].includes(fill.component)) {
    append(errors, dateAndTimeErrors(fill.component, data, prefix + 'data.'));
  }
  if (!errors.length && fill.component === 'breadcrumbs') {
    for (const [index, { href }] of data.items.entries()) {
      if ((index < data.items.length - 1 || href !== undefined) && navigationHref(href) === null) {
        errors.push(diagnostic(prefix + `data.items[${index}].href`, 'invalid-format', 'give a relative path or an https address',
          { hint: 'Give a relative path or an HTTPS address.' }));
      }
    }
  }
  if (!errors.length && fill.component === 'pagination' && data.page > data.page_count) {
    errors.push(diagnostic(prefix + 'data.page', 'out-of-range', 'must be at most page_count', { hint: 'Give a page at or below page_count.' }));
  }
  if (!errors.length && (fill.component === 'steps' || fill.component === 'progress')) {
    if (!data.label.trim()) errors.push(blankText(prefix + 'data.label', contract.data.label));
    if (fill.component === 'steps') {
      for (const [index, label] of data.labels.entries()) {
        if (!label.trim()) errors.push(blankText(prefix + `data.labels[${index}]`, contract.data.labels.items));
      }
      if (data.current >= data.labels.length) {
        errors.push(diagnostic(prefix + 'data.current', 'out-of-range', 'must be within labels', { hint: 'Give an index within labels.' }));
      }
    } else if (own(data, 'value') && data.value > data.maximum) {
      errors.push(diagnostic(prefix + 'data.value', 'out-of-range', 'must be at most maximum', { hint: 'Give a value at or below maximum.' }));
    }
  }
  const workItems = WORK_ITEMS.get(fill.component);
  if (!errors.length && workItems) {
    const [key, ...fields] = workItems;
    if (!data.label.trim()) errors.push(blankText(prefix + 'data.label', contract.data.label));
    const ids = new Set();
    for (const [index, item] of data[key].entries()) {
      const at = prefix + `data.${key}[${index}].`;
      const itemFields = contract.data[key].items.fields;
      if (!item.id.trim()) errors.push(blankText(at + 'id', itemFields.id));
      else if (ids.has(item.id)) errors.push(diagnostic(at + 'id', 'duplicate-value', 'must be unique'));
      ids.add(item.id);
      for (const field of fields) {
        if (!item[field].trim()) errors.push(blankText(at + field, itemFields[field]));
      }
      if (key === 'steps' && ['tool_name', 'tool_arguments', 'tool_result'].some((field) => own(item, field))
        && !(own(item, 'tool_name') && item.tool_name.trim())) {
        errors.push(diagnostic(at + 'tool_name', 'missing-required', 'give a name for the tool call', { hint: fieldHint(itemFields.tool_name) }));
      }
    }
  }
  if (!errors.length) {
    for (const key of PAGE_TEXT_FIELDS.get(fill.component) ?? []) {
      if (!data[key].trim()) errors.push(blankText(prefix + `data.${key}`, contract.data[key]));
    }
  }
  return append(errors, slotErrors(fill, contract, prefix, depth));
}

function blankText(path, field) {
  const hint = field ? textHint(Math.max(field.min_length ?? 0, 1), field.max_length) + ' Include a non-space character.' : undefined;
  return diagnostic(path, 'too-short', 'give text', { hint });
}

// Only the outer fill has slots. A nested fill takes the slots of its outer fill.
// The author in a fill is a claim of the model. Only the actor that the application or the thread gives is
// trusted (CONSTITUTION.md, principle 3). Call this only for a fill that fillErrors accepts.
const ACTOR_TYPES = new Set(['human', 'agent', 'system']);

export function actorErrors(actor) {
  if (actor === null) return [];
  if (actor === undefined || typeof actor !== 'object' || Array.isArray(actor)) return ['must be an object or null'];
  if (!ACTOR_TYPES.has(actor.type)) return ['type: must be human, agent or system'];
  if (typeof actor.id !== 'string' || actor.id === '' || length(actor.id, 128) > 128) return ['id: must be a string of 1 to 128 characters'];
  if (own(actor, 'name') && (typeof actor.name !== 'string' || actor.name === '' || length(actor.name, 80) > 80)) {
    return ['name: must be a string of 1 to 80 characters'];
  }
  return [];
}

export function authorErrors(fill, actor) {
  const author = fill.slots?.authorship;
  if (!author) return [];
  if (!actor) return ['slots.authorship: no actor is bound, so the author cannot be checked'];
  // A fill with no name shows only the type and the id. A fill with a name must give the name of the bound actor.
  const name = own(author, 'name') && author.name !== actor.name;
  if (author.type !== actor.type || author.id !== actor.id || name) return ['slots.authorship: the author is not the bound actor'];
  return [];
}

function slotErrors(fill, contract, prefix, depth) {
  const declared = contract.slots ?? {};
  const path = prefix + 'slots';
  if (depth > 0) return own(fill, 'slots') ? [diagnostic(path, 'not-allowed-value', 'a nested fill takes the slots of its outer fill',
    { hint: 'Give slots on the outer fill.' })] : [];
  const filled = fill.slots ?? {};
  return [
    ...Object.keys(filled).filter((key) => !own(declared, key)).map((key) =>
      diagnostic(`${path}.${key}`, 'slot-not-declared', 'the contract does not declare this slot', { correctionPath: path })),
    ...Object.entries(declared).filter(([key, slot]) => slot.required && !own(filled, key)).map(([key]) =>
      diagnostic(`${path}.${key}`, 'missing-required', 'a required slot is missing', { hint: `Give the required ${key} slot.` })),
  ];
}
