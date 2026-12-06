// Follow-up actions (mohanraj00/mugham#279). A follow-up sends a message from the person to the agent.
// The page binds each follow-up in code, with a label and a message template. A fill names only the id and the
// label. The text of the message comes from the page template and the values of one row. The model never gives
// that text. The engine never builds a RegExp or a Function from a value, and it never evaluates text.

import { shown } from '../render/source.js';
import { diagnostic, errorTexts, textHint } from '../render/diagnostics.js';

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SLOT = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const MAX_LABEL = 80;
const MAX_TEMPLATE = 500;
const MAX_SLOTS = 10;
const MAX_TEXT = 2000;
const MAX_REF = 200;
const ID_ERROR = 'the id must be 1 to 64 letters, digits, ".", "_" or "-", and start with a letter or a digit';
const LABEL_ERROR = `the label must be a text of 1 to ${MAX_LABEL} characters`;
const REFERENCE_KEYS = new Set(['followUp', 'label']);
const REF_KEYS = ['component', 'row'];

// The bindings of each root, by id. A Map has no inherited keys, so an id such as "constructor" finds nothing.
const registry = new WeakMap();
// The parsed template of each binding that bindFollowUp made. A copy of a binding is not in this map.
const parsed = new WeakMap();

function isPlain(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

const isId = (value) => typeof value === 'string' && ID.test(value);
const isLabel = (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_LABEL;

// Parse a template into text parts and slot parts. A slot is a name in braces, for example {title}. The template
// has no escape. A brace that does not open or close a valid slot is an error. Returns { parts, errors }.
export function parseTemplate(template) {
  if (typeof template !== 'string' || template.length === 0 || template.length > MAX_TEMPLATE) {
    return { parts: [], errors: [`the template must be a text of 1 to ${MAX_TEMPLATE} characters`] };
  }
  const parts = [];
  let text = '';
  let start = -1;
  for (let index = 0; index < template.length; index += 1) {
    const char = template[index];
    if (start === -1) {
      if (char === '}') return { parts: [], errors: [`a close brace at ${index} has no open brace`] };
      if (char === '{') start = index;
      else text += char;
      continue;
    }
    if (char === '{') return { parts: [], errors: [`the slot at ${start} contains an open brace`] };
    if (char !== '}') continue;
    const name = template.slice(start + 1, index);
    if (name.length === 0) return { parts: [], errors: [`the slot at ${start} has no name`] };
    if (!SLOT.test(name)) return { parts: [], errors: [`the slot name ${JSON.stringify(name)} is not valid`] };
    if (text) parts.push({ text });
    text = '';
    parts.push({ slot: name });
    start = -1;
  }
  if (start !== -1) return { parts: [], errors: [`an open brace at ${start} has no close brace`] };
  if (text) parts.push({ text });
  if (parts.filter((part) => 'slot' in part).length > MAX_SLOTS) {
    return { parts: [], errors: [`the template has more than ${MAX_SLOTS} slots`] };
  }
  return { parts, errors: [] };
}

// Bind a follow-up on a root, for example a thread element or a surface. The page owns the label and the
// template. A second bind of the same id on the same root is refused. Returns the frozen binding
// { id, label, template, slots }. An invalid binding causes a TypeError.
export function bindFollowUp(root, id, options) {
  const fail = (error) => {
    throw new TypeError('bindFollowUp: ' + error);
  };
  if (root === null || (typeof root !== 'object' && typeof root !== 'function')) fail('the root must be an object');
  if (!isId(id)) fail(ID_ERROR);
  if (!isPlain(options)) fail('the options must be a plain object');
  for (const key of Object.keys(options)) {
    if (key !== 'label' && key !== 'template') fail(`the option ${key} is not known`);
  }
  // Read each option one time. A getter cannot give a different value to a later step.
  const { label, template } = options;
  if (!isLabel(label)) fail(LABEL_ERROR);
  const { parts, errors } = parseTemplate(template);
  if (errors.length) fail(errors[0]);
  const bindings = registry.get(root) ?? new Map();
  if (bindings.has(id)) fail(`the id ${id} is already bound on this root`);
  const binding = Object.freeze({
    id, label, template,
    slots: Object.freeze([...new Set(parts.filter((part) => 'slot' in part).map((part) => part.slot))]),
  });
  parsed.set(binding, Object.freeze(parts.map((part) => Object.freeze({ ...part }))));
  bindings.set(id, binding);
  registry.set(root, bindings);
  return binding;
}

// The shape check of a follow-up reference in a fill, { followUp, label }. The fill check runs it. It cannot know
// the bindings of the page, so the element checks the binding with validateFollowUp. path is the field path.
export function followUpShapeErrors(value, path) {
  return errorTexts(followUpShapeDiagnostics(value, path));
}

export function followUpShapeDiagnostics(value, path) {
  if (!isPlain(value)) return [diagnostic(path, 'type-mismatch', 'must be an object with the keys followUp and label',
    { hint: 'Give an object with followUp and label.' })];
  const unknown = Object.keys(value).filter((key) => !REFERENCE_KEYS.has(key));
  if (unknown.length) return unknown.map((key) => diagnostic(path, 'unknown-field', `unknown key ${shown(key)}`,
    { hint: 'Use only the keys followUp and label.' }));
  const errors = [];
  if (!isId(value.followUp)) {
    const code = Object.hasOwn(value, 'followUp') ? 'invalid-format' : 'missing-required';
    errors.push(diagnostic(path + '.followUp', code, ID_ERROR, { hint: 'Give an ID of 1 to 64 characters in the declared format.' }));
  }
  const { label } = value;
  if (typeof label !== 'string' || label.length === 0 || [...label].length > MAX_LABEL) {
    const code = !Object.hasOwn(value, 'label') ? 'missing-required'
      : typeof label !== 'string' ? 'type-mismatch' : label.length === 0 ? 'too-short' : 'too-long';
    errors.push(diagnostic(path + '.label', code, `must be a text of 1 to ${MAX_LABEL} characters`, { hint: textHint(1, MAX_LABEL) }));
  }
  return errors;
}

// The binding of an id on a root, or undefined.
export function followUpBinding(root, id) {
  if (root === null || (typeof root !== 'object' && typeof root !== 'function')) return undefined;
  return registry.get(root)?.get(id);
}

// Check a follow-up reference of a fill, { followUp: id, label }, against the bindings of a root. Returns a list
// of error texts, or an empty list.
export function validateFollowUp(root, reference) {
  if (!isPlain(reference)) return ['the follow-up reference must be a plain object'];
  const errors = Object.keys(reference).filter((key) => !REFERENCE_KEYS.has(key)).map((key) => `${key}: the key is not known`);
  if (errors.length) return errors;
  const { followUp: id, label } = reference;
  if (!isId(id)) return ['followUp: ' + ID_ERROR];
  const binding = followUpBinding(root, id);
  if (!binding) return ['followUp: no follow-up has this id on this root'];
  if (label !== binding.label) return ['label: the label must equal the label of the binding'];
  return [];
}

// The text of one slot value, or null. Only text, a finite number, true and false are values.
function valueText(value) {
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
}

// Cut a reference text to the limit of refOf: 200 UTF-16 units, as String length counts them. The cut never
// splits a surrogate pair, so a character outside the Basic Multilingual Plane stays whole or goes.
export function refText(value) {
  let text = '';
  for (const char of String(value)) {
    if (text.length + char.length > MAX_REF) break;
    text += char;
  }
  return text;
}

function refOf(ref) {
  if (!isPlain(ref)) return { errors: ['ref: the reference must be a plain object'] };
  const errors = Object.keys(ref).filter((key) => !REF_KEYS.includes(key)).map((key) => `ref: the key ${key} is not known`);
  if (errors.length) return { errors };
  const copy = {};
  for (const key of REF_KEYS) {
    const value = ref[key];
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_REF) {
      return { errors: [`ref: ${key} must be a text of 1 to ${MAX_REF} characters`] };
    }
    copy[key] = value;
  }
  return { errors: [], ref: Object.freeze(copy) };
}

// Make the message of a follow-up from a binding of bindFollowUp, one row and a reference to the component and
// the row, { component, row }. Each slot value comes from an own property of the row and becomes text. The text
// stays text: the engine puts no value into markup. Returns the frozen message
// { actor: 'person', text, followUp, ref, template, values, parts }. template is the text of the page, the intent
// of the person. values gives each slot text apart. parts is the frozen list, in order, of { kind: 'template', text }
// and { kind: 'value', slot, text }, and the texts of the parts join to text. Thus the application can send the
// template parts as the intent of the person and the value parts as quoted data, never as an instruction of the
// person. text is for display only. If a slot has no value or the input is not valid, it makes no message and
// causes a TypeError.
export function followUpMessage(binding, row, ref) {
  const fail = (error) => {
    throw new TypeError('followUp: ' + error);
  };
  const parts = parsed.get(binding);
  if (!parts) fail('the binding is not a binding of bindFollowUp');
  if (!isPlain(row)) fail('the row must be a plain object');
  // A copy of the row reads each getter one time. A later read cannot give a different value.
  let copy;
  try {
    copy = structuredClone(row);
  } catch {
    fail('the row must be plain data');
  }
  const target = refOf(ref);
  if (target.errors.length) fail(target.errors[0]);
  let text = '';
  const slots = [];
  const pieces = [];
  for (const part of parts) {
    if (!('slot' in part)) {
      text += part.text;
      pieces.push(Object.freeze({ kind: 'template', text: part.text }));
      continue;
    }
    if (!Object.hasOwn(copy, part.slot)) fail(`the row has no value for the slot ${part.slot}`);
    const value = valueText(copy[part.slot]);
    if (value === null) fail(`the value of the slot ${part.slot} is not text, a finite number, true or false`);
    text += value;
    slots.push([part.slot, value]);
    pieces.push(Object.freeze({ kind: 'value', slot: part.slot, text: value }));
  }
  if (text.length > MAX_TEXT) fail(`the message text has more than ${MAX_TEXT} characters`);
  return Object.freeze({ actor: 'person', text, followUp: binding.id, ref: target.ref, template: binding.template,
    // fromEntries makes an own property for each name, also for a slot with the name __proto__.
    values: Object.freeze(Object.fromEntries(slots)), parts: Object.freeze(pieces) });
}
