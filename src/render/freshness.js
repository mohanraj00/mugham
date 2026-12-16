// The freshness state of a saved result (docs/contracts/freshness.md). Only page code sets it. A fill, a model and a
// stream cannot set it or remove it. A record that is not valid gives the state unknown, so the kit never shows a
// result as current when it cannot read the state of the page.
import { isDate } from './validate.js';
import { safeLocator } from './locator.js';
import { t } from '../locale.js';

export const STATES = Object.freeze(['current', 'needs_check', 'replaced']);
const KEYS = ['state', 'stated', 'reason', 'replacement', 'blocked'];
const TOOL = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const MAX_REASON = 200;
const MAX_LABEL = 80;
const MAX_BLOCKED = 40;
export const LABELS = { current: 'freshness.current', needs_check: 'freshness.needs_check', replaced: 'freshness.replaced', unknown: 'freshness.unknown' };

// The state of a holder element: { state, record }. record is null for the state unknown.
export const FRESHNESS = Symbol('freshness');
// An action element updates its control when a holder above it changes its state.
export const FRESHNESS_CHANGED = Symbol('freshness changed');

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isText = (value, max) => typeof value === 'string' && value.length > 0 && [...value].length <= max;

// The errors of a record. path starts each error. null is no statement and has no error.
export function freshnessErrors(value, path = 'freshness') {
  if (value === null) return [];
  if (!isObject(value)) return [`${path}: must be an object or null`];
  const unknown = Object.keys(value).find((key) => !KEYS.includes(key));
  if (unknown !== undefined) return [`${path}: unknown key ${unknown.slice(0, 40)}`];
  const { state } = value;
  if (!STATES.includes(state)) return [`${path}.state: must be current, needs_check or replaced`];
  const errors = [];
  if (typeof value.stated !== 'string' || !isDate(value.stated)) errors.push(`${path}.stated: must be a date as YYYY-MM-DD`);
  if (own(value, 'reason') ? !isText(value.reason, MAX_REASON) : state !== 'current') {
    errors.push(`${path}.reason: must be a text of 1 to ${MAX_REASON} characters`);
  }
  if (own(value, 'replacement')) {
    const replacement = value.replacement;
    if (state !== 'replaced') errors.push(`${path}.replacement: is permitted only with the state replaced`);
    else if (!isObject(replacement) || !Object.keys(replacement).length
      || Object.keys(replacement).some((key) => key !== 'label' && key !== 'locator')) {
      errors.push(`${path}.replacement: must be an object with label, locator or the two`);
    } else {
      if (own(replacement, 'label') && !isText(replacement.label, MAX_LABEL)) {
        errors.push(`${path}.replacement.label: must be a text of 1 to ${MAX_LABEL} characters`);
      }
      if (own(replacement, 'locator') && (typeof replacement.locator !== 'string' || replacement.locator.length > 2000
        || !safeLocator(replacement.locator))) {
        errors.push(`${path}.replacement.locator: must be an https: address with no user name`);
      }
    }
  }
  if (own(value, 'blocked')) {
    const blocked = value.blocked;
    if (state === 'current') errors.push(`${path}.blocked: is not permitted with the state current`);
    else if (!Array.isArray(blocked) || !blocked.length || blocked.length > MAX_BLOCKED) {
      errors.push(`${path}.blocked: must be a list of 1 to ${MAX_BLOCKED} tool names`);
    } else {
      blocked.forEach((tool, index) => {
        if (typeof tool !== 'string' || tool.length > 80 || !TOOL.test(tool)) errors.push(`${path}.blocked[${index}]: must be a tool name`);
      });
    }
  }
  return errors;
}

// A frozen copy of a valid record.
function copy(value) {
  const { state, stated, reason, replacement, blocked } = value;
  return Object.freeze({ state, stated, ...(reason === undefined ? {} : { reason }),
    ...(replacement === undefined ? {} : { replacement: Object.freeze({ ...replacement }) }),
    ...(blocked === undefined ? {} : { blocked: Object.freeze([...blocked]) }) });
}

// Read a record of the page. Gives { state, record } for the holder: null for no statement. For a record that is not
// valid, it gives the state unknown and the errors.
export function readFreshness(value, path = 'freshness') {
  if (value === undefined) value = null;
  const errors = freshnessErrors(value, path);
  if (errors.length) return { held: Object.freeze({ state: 'unknown', record: null }), errors };
  return { held: value === null ? null : Object.freeze({ state: value.state, record: copy(value) }), errors };
}

// The record of a holder as the page gave it, or null. The state unknown has no record.
export const recordOf = (held) => (held?.record ?? null);

// The state text of a holder, for an accessible name.
export const stateText = (held) => (held ? t(LABELS[held.state]) : '');

// The reason why the kit does not send an action with this tool from a holder, or null.
function holdReason(held, tool) {
  if (!held || held.state === 'current') return null;
  if (held.state === 'unknown') return t('freshness.unknown_reason');
  return held.record.blocked?.includes(tool) ? held.record.reason : null;
}

// The next element above node, also across a shadow root and a slot. A node at the top of a shadow root has no parent
// element, and its parent node is the root with its host.
function above(node) {
  if (node.assignedSlot) return node.assignedSlot;
  return node.parentElement ?? (node.parentNode?.host ?? null);
}

// Each holder state above element, nearest first.
export function heldAbove(element) {
  const found = [];
  for (let node = above(element); node; node = above(node)) if (node[FRESHNESS]) found.push(node[FRESHNESS]);
  return found;
}

// The reason that holds an action with this tool in element, or null. A tool that one holder blocks is blocked.
export function heldReason(element, tool) {
  for (const held of heldAbove(element)) {
    const reason = holdReason(held, tool);
    if (reason !== null) return reason;
  }
  return null;
}

// Tell each action element below root that a holder changed, also in the shadow root of each kit element.
export function freshnessChanged(root) {
  const visit = (node) => {
    for (const child of node.querySelectorAll('*')) {
      child[FRESHNESS_CHANGED]?.();
      if (child.shadowRoot) visit(child.shadowRoot);
    }
  };
  if (root.shadowRoot) visit(root.shadowRoot);
  visit(root);
}

// The edge of a view that is not current. The text keeps its full contrast.
export const NOT_CURRENT_EDGE = '2px dashed var(--mu-color-border)';

// Set the state of a holder element, show it with show(held), and tell the actions below. Throws a TypeError for a record
// that is not valid, after the holder shows the state unknown.
export function setFreshness(holder, value, show, path = 'freshness') {
  const { held, errors } = readFreshness(value, path);
  holder[FRESHNESS] = held;
  if (held && held.state !== 'current') holder.dataset.freshness = held.state;
  else delete holder.dataset.freshness;
  show(held);
  freshnessChanged(holder);
  if (errors.length) throw new TypeError(errors[0]);
}

// The view of an area or a region of a surface. src/render/freshness-view.js gives it when it loads, so this file and
// src/kit.js load with no DOM. The components load that file, so a page that calls define() has it.
let placeView = null;
export const setPlaceView = (view) => { placeView = view; };
export function placeFreshness(place, value, onSession) {
  if (!placeView) throw new TypeError('freshness: call define() of the components before the first state of a region or an area');
  placeView(place, value, onSession);
}

// A thread gives the state of a message with this function, for a replay.
export const FRESHNESS_FOR = Symbol('freshness for');

// The entry of a replay record for a holder state, with no blocked tools. A replay sends no action.
export function freshnessEntry(at, held) {
  if (!held) return null;
  if (!held.record) return { at, state: 'unknown' };
  const { state, stated, reason, replacement } = held.record;
  return { at, state, stated, ...(reason === undefined ? {} : { reason }), ...(replacement === undefined ? {} : { replacement: { ...replacement } }) };
}

// The errors of an entry of a replay record. path starts each error.
export function freshnessEntryErrors({ at, ...entry }, path) {
  if (entry.state === 'unknown') return Object.keys(entry).length === 1 ? [] : [`${path}: the state unknown has no other key`];
  return freshnessErrors(entry, path);
}

// The holder state of an entry of a replay record.
export const heldOfEntry = ({ at, ...entry }) => (entry.state === 'unknown' ? Object.freeze({ state: 'unknown', record: null })
  : readFreshness(entry).held);
