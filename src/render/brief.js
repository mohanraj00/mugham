// The text that tells a model how to fill the selected components (src/kit.md, "The model brief"). It comes from the
// contracts, so it agrees with the fill check and with toolSchema. It never has a tool name, a row or a bound value.
import FILL_SCHEMA from '../../catalog/schema/fill.schema.json' with { type: 'json' };
import CONTRACT_SCHEMA from '../../catalog/schema/contract.schema.json' with { type: 'json' };
import { formatWords } from '../format.js';
import { LABEL_FIELDS } from './arrange.js';
import { contextOf, fieldBinding } from './bind.js';
import { CONTRACTS } from './registry.js';
import { targets } from './validate.js';

const RULES = `Give a fill as JSON: { "component", "version", "data", "slots" }. Use only the components, the versions and the fields below.
A part is a fill with no slots. Use it only in a field that names it. Give plain text, with no markup.`;
const OPTIONS = new Set(['labels', 'values', 'bound']);

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const either = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list[list.length - 1]}` : list[0]);
// A text of the page as a JSON string on one line. JSON keeps the other line separators of Unicode, so they get an escape.
const quote = (text) => JSON.stringify(text).replace(/[\u0085\u2028\u2029]/g, (mark) => `\\u${mark.charCodeAt(0).toString(16).padStart(4, '0')}`);
// A text of a contract on one line. The page can register a contract, and its text must not add a line.
const oneLine = (text) => text.replace(/[\s\p{Cc}]+/gu, ' ').trim();
const necessity = (required) => (required ? 'required' : 'optional');
const plain = (text) => text.replaceAll('_', ' ').toLowerCase();

function range(low, high, unit = '') {
  if (low === undefined && high === undefined) return [];
  if (high === undefined) return [`at least ${low}${unit}`];
  if (low === undefined || (unit && low === 0)) return [`at most ${high}${unit}`];
  return [low === high ? `exactly ${low}${unit}` : `${low} to ${high}${unit}`];
}

// The limits of a number. A limit at the end of the JavaScript numbers is no limit for a model.
function numberRange({ minimum, maximum }) {
  const high = maximum >= Number.MAX_SAFE_INTEGER ? undefined : maximum;
  if (minimum === Number.MIN_VALUE) return ['more than 0', ...range(undefined, high)];
  return range(minimum, high);
}

// The values that a view schema permits.
const valueWords = ({ oneOf }) => `(value: ${oneOf.map((schema) => (schema.const === null ? 'null'
  : { string: `text of at most ${schema.maxLength} characters`, number: 'number', boolean: 'true or false' }[schema.type])).join(', ')})`;

// The text form of each operation of a source view, with the limits of the view schemas of src/kit.js.
function viewWords({ sort, filter, group, expand, page }) {
  const [single, several] = filter.oneOf;
  const { 'one-of': list, ...others } = Object.assign({}, ...single.oneOf.map(({ properties: { column, ...operator } }) => operator));
  const { collapsed } = group.properties;
  const { size, index } = page.properties;
  return {
    sort: `{ column; order: ${either(sort.properties.order.enum)} }`,
    filter: `{ column; exactly one of ${Object.keys(others).join(', ')} with a value, or one-of with a list of ${range(list.minItems, list.maxItems, ' values')} } or a list of ${
      range(several.minItems, several.maxItems)} of them ${valueWords(list.items)}`,
    group: `{ column; collapsed: optional, list of group values, ${range(undefined, collapsed.maxItems, ' items')}, all different ${valueWords(collapsed.items)} }`,
    expand: `{ key: the key of a row ${valueWords(expand.properties.key)} }`,
    page: `{ size: ${range(size.minimum, size.maximum)}; index: ${range(index.minimum, index.maximum)} }`,
  };
}

// The components that a field accepts. If the page selected one or more of them, the field gives only those.
function accepted(field, selected) {
  const all = field.field ? Object.keys(CONTRACTS).filter((name) => CONTRACTS[name].field === true) : targets(field);
  const chosen = all.filter((name) => selected.has(name));
  return chosen.length ? chosen : all;
}

// The type and the limits of a field, as a list of short texts. scope has the selected names, the view words and use,
// which gets the name of each component that the field takes.
function typeWords(field, scope, many = false) {
  const formatted = [formatWords(field)].filter(Boolean);
  switch (field.type) {
    case 'text': {
      if (field.format !== 'name') return ['text', ...range(field.min_length, field.max_length, ' characters'), ...formatted];
      return ['text', ...range(field.min_length, Math.min(field.max_length, CONTRACT_SCHEMA.$defs.field_name.maxLength), ' characters'),
        'lowercase words with _ between them'];
    }
    case 'date': return ['date as YYYY-MM-DD'];
    case 'enum': return [`one of ${field.values.join(', ')}`];
    case 'number':
    case 'integer': return [field.type, ...numberRange(field), ...formatted];
    case 'boolean': return ['true or false'];
    case 'number-or-pair': return ['number or list of 2 numbers'];
    case 'list': {
      const [first, ...rest] = typeWords(field.items, scope, true);
      return [`list of ${first}${rest.length ? ` (${rest.join(', ')})` : ''}`, ...range(field.min_items, field.max_items, ' items'),
        ...(field.unique_items ? ['all different'] : [])];
    }
    case 'record': return [`object { ${Object.entries(field.fields).map(([key, each]) => fieldWords(key, each, scope)).join('; ')} }`];
    case 'component': {
      const names = accepted(field, scope.selected);
      names.forEach(scope.use);
      return [`${many ? 'fills' : 'a fill'} of ${either(names)}`];
    }
    case 'source': return [`bound source { source: required, a name that the page gives; columns: required, list of column names, 1 to 64 items, all different; view: optional, object { ${
      field.operations.map((operation) => `${operation}: optional, ${scope.view[operation]}`).join('; ')} } }`];
    case 'follow_up': return ['object { followUp: required, an id that the page gives; label: required, text, 1 to 80 characters }'];
    default: throw new TypeError(`Unknown field type ${String(field.type)}`);
  }
}

function nameWords(key, field) {
  return `${key}${field.label && plain(oneLine(field.label)) !== plain(key) ? ` (${oneLine(field.label)})` : ''}: ${necessity(field.required)}`;
}

function fieldWords(key, field, scope) {
  return [nameWords(key, field), ...typeWords(field, scope)].join(', ');
}

// The text of a slot, from the schema of a fill.
function slotWords(key) {
  const { properties, required } = FILL_SCHEMA.properties.slots.properties[key];
  return `object { ${Object.entries(properties).map(([name, rule]) => {
    const type = rule.enum ? [`one of ${rule.enum.join(', ')}`] : [rule.pattern ? 'https address' : 'text', ...range(rule.minLength, rule.maxLength, ' characters')];
    return [`${name}: ${necessity(required.includes(name))}`, ...type].join(', ');
  }).join('; ')} }`;
}

function section(contract, part, scope) {
  const { labels, context, take } = scope;
  const { name, version, description, data } = contract;
  const lines = new Map();
  const notes = [];
  const hidden = new Set();
  for (const [key, field] of Object.entries(data)) {
    const binding = fieldBinding(context, name, key, field);
    if (!binding || !(binding.only || binding.names.length)) {
      lines.set(key, `- ${fieldWords(key, field, scope)}`);
      continue;
    }
    const { only, names } = binding;
    names.forEach(take);
    const value = names.map((each) => `{ "bind": ${JSON.stringify(each)} }${field.bind.label_of ? ` in a column with the label ${quote(context.values[each].label)}` : ''}`).join(' or ');
    if (!names.length) {
      lines.set(key, `- ${nameWords(key, field)}, only a bound value, and the page gives none, so do not use ${field.required ? name : 'this field'}`);
    } else {
      lines.set(key, only ? `- ${nameWords(key, field)}, only a bound value, no text: ${value}`
        : `- ${fieldWords(key, field, scope)}, or a bound value: ${value}`);
      if (!field.bind.label) continue;
      if (only && field.required) hidden.add(field.bind.label);
      else notes.push(`With a bound value in ${key}, do not give ${field.bind.label}.`);
    }
  }
  for (const key of hidden) lines.delete(key);
  const slots = part ? [] : Object.entries(contract.slots ?? {}).map(([key, rule]) => `- slot ${key}: ${necessity(rule.required)}, ${slotWords(key)}`);
  for (const group of contract.exactly_one ?? []) notes.push(`Give exactly one of ${either(group)}.`);
  for (const [key, { columns_of }] of Object.entries(data)) {
    if (!columns_of) continue;
    const { field, skip } = columns_of;
    notes.push(`With ${field}, ${key} is required: one item for each of its columns${skip ? ` after the first, and at least ${skip + 1} columns` : ''}. Without ${field}, do not give ${key}.`);
  }
  const label = own(LABEL_FIELDS, name) ? LABEL_FIELDS[name] : null;
  if (label && !labels.has(name)) notes.push(`The ${label} must be equal to the label that the page gives for the action.`);
  else if (label) notes.push(`The ${label} must be exactly ${labels.get(name).length > 1 ? 'one of ' : ''}${labels.get(name).map(quote).join(', ')}.`);
  return [`${name} ${version}${part ? ' (part)' : ''}`, oneLine(description), ...lines.values(), ...slots, ...notes].join('\n');
}

// The action labels of the page { <component>: label or [label, ...] }, as a map of lists, or a TypeError.
function labelsOf(labels, selected, contractOf) {
  if (labels === null || typeof labels !== 'object' || Array.isArray(labels)) throw new TypeError('brief: labels must be an object');
  return new Map(Object.entries(labels).map(([name, given]) => {
    const path = `brief: labels.${name}`;
    if (!selected.has(name)) throw new TypeError(`${path}: the component is not in names`);
    if (!own(LABEL_FIELDS, name)) throw new TypeError(`${path}: the component has no action label`);
    const list = Array.isArray(given) ? [...given] : [given];
    const { min_length: low = 1, max_length: high } = contractOf(name).data[LABEL_FIELDS[name]];
    const valid = (text) => typeof text === 'string' && text.trim() !== '' && [...text].length >= low && [...text].length <= high;
    if (!list.length || !list.every(valid)) throw new TypeError(`${path}: must be text of ${low} to ${high} characters, or a list of such texts`);
    return [name, list];
  }));
}

// contractOf gives the contract of a name, or the TypeError of describe. viewSchemas has the schema of each view operation.
export function briefText(names, options = {}, contractOf, viewSchemas) {
  if (!Array.isArray(names) || !names.length) throw new TypeError('brief: names must be a list of one or more component names');
  if (options === null || typeof options !== 'object') throw new TypeError('brief: the options must be an object');
  for (const key of Object.keys(options)) if (!OPTIONS.has(key)) throw new TypeError(`brief: unknown option ${key}`);
  const selected = new Set(names);
  for (const name of selected) contractOf(name);
  const labels = labelsOf(options.labels ?? {}, selected, contractOf);
  const context = contextOf(options.values, options.bound, CONTRACTS, 'brief') ?? { values: {}, bound: {} };
  // A set keeps the order of the first use, and the loop also reads the names that a section adds.
  const all = new Set(selected);
  const taken = new Set();
  const texts = [RULES];
  const scope = { selected, labels, context, view: viewWords(viewSchemas), use: (each) => all.add(each), take: (each) => taken.add(each) };
  for (const name of all) {
    texts.push(section(contractOf(name), !selected.has(name), scope));
  }
  if (taken.size) {
    texts.push(['Bound values', ...[...taken].map((name) => `- ${name}: ${quote(context.values[name].label)}, meaning ${context.values[name].meaning}`)].join('\n'));
  }
  return `${texts.join('\n\n')}\n`;
}
