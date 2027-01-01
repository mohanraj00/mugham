// The action path of the kit. An action is a tool name and its arguments. The application binds them in code.
// A fill never selects the tool. If the binding has a confirm step, the action starts only after a person confirms.
// The state is pending until a receipt of the action comes back. An action has one key for all its tries, and each
// try has a new request id. A pending action with no receipt has an exit: a retry or a cancel. It never shows done.
// docs/contracts/offline-queue.md gives the rules.
import actionButton from '../../catalog/action-button.json' with { type: 'json' };
import TEXTS from '../locale/texts.json' with { type: 'json' };
import { KitText, kitMessage, t } from '../locale.js';
import { baseRevisionsError, copyArgs, copyEdit, copyValue, isEditType, isRevision, isTextList, MAX_EDITS, receiptOf, typedEditsError } from '../offline/queue.js';
import { isOrderedPair, sameValue } from '../render/range.js';
import { RICH_TEXT_SCHEMES, richTextValueErrors, sameRichTextValue } from '../render/rich-text.js';
import { hasTimeZoneForm } from '../render/validate.js';
import { compareAmounts, isAmount, isTypedValue, ITEM_ID, KIT_ITEM_ID, MAX_GROUP_FIELDS, MAX_GROUP_ITEMS, sameTypedData } from '../offline/typed-value.js';
import { actionStays, discardResult, sessionCurrent, sessionToken } from '../session.js';
import { beginUIObservation } from '../observation.js';
import { isSourceKind } from '../source-kinds.js';
import { bindReceiptFields, isLocalRefusal, isStopped, markLocalRefusal, markStopped, sentFieldAddresses } from '../field-refusals.js';

const TOOL = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const MAX_MESSAGE = 200;
const FIELD_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
// A form card has up to 10 sections of 40 fields. The binding accepts an editable name for each of them.
const MAX_EDITABLE = 400;
const MAX_LABEL = 80;
// The question of a form field, the same limit as the label in its contract.
const MAX_FIELD_LABEL = 200;
// The editable-form contract gives a title of 120 characters at most.
const MAX_TITLE = 120;
// The action-button contract gives a description of 200 characters at most.
const MAX_DESCRIPTION = 200;
const ACTION_ICONS = [...actionButton.data.icon.values];
const ACTION_DISPLAYS = [...actionButton.data.display.values];
// A confirm step has a message of 200 characters at most and a button label of 40 characters at most.
const MAX_CONFIRM_MESSAGE = 200;
const MAX_CONFIRM_LABEL = 40;
// An actor id has 128 characters at most.
const MAX_ACTOR_ID = 128;
// The detail of a pending action: a try is in flight, the action waits for a connection, a try got no receipt,
// or the send function does not know the outcome of an earlier try.
// The state keeps the English sentences of the kit, and outcome shows them in the locale.
const WAITS = Object.freeze({ sent: '', queued: TEXTS['action.waiting'], stalled: TEXTS['action.no_receipt'],
  unresolved: TEXTS['action.no_receipt'] });
// The waits in which a person can try the action again.
export const canRetry = (wait) => wait === 'stalled' || wait === 'unresolved';

// Returns true if the text has more than max characters. The loop stops at max + 1, so a very long text
// does not make a copy of all its characters.
function longer(text, max) {
  let count = 0;
  for (const character of text) {
    count += 1;
    if (count > max) return true;
  }
  return false;
}

// The words of a receipt: the message, then the service name and the reason code. A receipt with no service and
// no code shows only its message. Each value stays text.
export function outcomeText(message, service = '', code = '') {
  return outcomeParts(message, service, code).join('');
}

// The same words as a list of texts, so that the element can show each kit text with its language.
export function outcomeParts(message, service = '', code = '') {
  const details = [service && t('action.service', { service }), code && t('action.code', { code })].filter(Boolean);
  const shown = message ? kitMessage(message) : '';
  if (!details.length) return shown ? [shown] : [];
  // The message ends with a mark before the details. A translation keeps its language, so its period is a separate text.
  const translated = shown instanceof KitText;
  const stop = shown && !(translated ? /\p{P}$/u : /[.!?]$/u).test(shown) ? '.' : '';
  const lead = translated ? [shown, stop] : [shown + stop];
  return [...lead, ...details.flatMap((detail, index) => (shown || index ? [' ', detail] : [detail]))].filter(Boolean);
}

// The arguments of each action that a person tried again. All tries of an action have the same arguments object.
const repeats = new WeakSet();
// The request did not go out. After an earlier try, the outcome is unknown, so the action keeps its key and stays pending.
export function refuseAction(element, { id, arguments: args }) {
  if (repeats.has(args)) return element.noReceipt?.(id);
  return element.receipt?.(markLocalRefusal({ id, ok: false, message: TEXTS['action.not_sent'] }));
}

// A failed call or an invalid or refused result leaves the outcome unknown.
export async function deliverReceipt(element, request, send) {
  // A receipt of an old session never shows, and the element gets no state from it (src/session.js).
  const session = sessionToken(element);
  if (!actionStays(request)) return refuseAction(element, request);
  const call = beginUIObservation(element, 'action');
  let completed = false;
  try {
    const result = await send();
    completed = true;
    if (!sessionCurrent(element, session)) {
      discardResult(element, session, 'receipt');
      return;
    }
    const receipt = receiptOf(result, request);
    const state = element.action?.state;
    const waiting = typeof state !== 'string' || state === 'pending';
    // The transport can discard a returned result before the element can observe its receipt.
    const local = isLocalRefusal(result);
    if (result !== null && result !== undefined && !local && (!receipt || !waiting)) {
      beginUIObservation(element, 'receipt')?.('ignored');
    }
    if (!waiting) return;
    if (receipt) {
      if (receipt.id === undefined) receipt.id = request.id;
      if (isStopped(result)) markStopped(receipt);
      else if (local) markLocalRefusal(receipt);
      if (element.receipt(receipt) !== false) return;
    }
  } catch {
    // No receipt came back that the element could accept.
  }
  if (!sessionCurrent(element, session)) return;
  // A late failure of an earlier try says nothing about the current try.
  if (!completed && element.action?.isCurrent?.(request) !== false) call?.('failed');
  element.noReceipt?.(request.id);
}

// Returns the first max characters of the text, with no copy of the remaining characters.
function first(text, max) {
  let start = '';
  let count = 0;
  for (const character of text) {
    count += 1;
    if (count > max) break;
    start += character;
  }
  return start;
}

function text(value, max) {
  return typeof value === 'string' && value.length > 0 && !longer(value, max);
}

function scalar(value) {
  return typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));
}

export function isActionValue(value) {
  return scalar(value) || isOrderedPair(value) || isTextList(value) || isTypedValue(value)
    || (value?.component === 'rich-text' && richTextValueErrors(value).length === 0);
}

// The keys of the kind of a quantity field in the binding (catalog/README.md, "Typed values", rule 2).
const QUANTITY_KEYS = Object.freeze(['kind', 'currency', 'unit', 'decimals', 'minimum', 'maximum']);
const CURRENCY = /^[A-Z]{3}$/;
const MAX_UNIT = 16;
const MAX_DECIMALS = 6;
const MAX_UNKNOWN = 80;
const decimalsOf = (amount) => amount.split('.')[1]?.length ?? 0;

// The first error of the kind of one quantity field, or ''.
function quantityError(kind) {
  if (kind === null || typeof kind !== 'object' || Array.isArray(kind) || !Object.keys(kind).every((key) => QUANTITY_KEYS.includes(key))) {
    return `must have only the keys ${QUANTITY_KEYS.join(', ')}`;
  }
  if (!['money', 'percent', 'unit'].includes(kind.kind)) return 'kind must be money, percent or unit';
  if ((kind.kind === 'money') !== (kind.currency !== undefined)) return 'only money has a currency, and money needs one';
  if (kind.currency !== undefined && (typeof kind.currency !== 'string' || !CURRENCY.test(kind.currency))) {
    return 'currency must be a code of 3 capital letters';
  }
  if ((kind.kind === 'unit') !== (kind.unit !== undefined)) return 'only unit has a unit, and unit needs one';
  if (kind.unit !== undefined && !text(kind.unit, MAX_UNIT)) return `unit must be a text of 1 to ${MAX_UNIT} characters`;
  if (!Number.isInteger(kind.decimals) || kind.decimals < 0 || kind.decimals > MAX_DECIMALS) return `decimals must be an integer from 0 to ${MAX_DECIMALS}`;
  for (const limit of ['minimum', 'maximum']) {
    if (kind[limit] !== undefined && (!isAmount(kind[limit]) || decimalsOf(kind[limit]) !== kind.decimals)) {
      return `${limit} must be an amount with ${kind.decimals} decimals`;
    }
  }
  if (kind.minimum !== undefined && kind.maximum !== undefined && compareAmounts(kind.minimum, kind.maximum) > 0) {
    return 'the minimum is more than the maximum';
  }
  return '';
}

const GROUP_KEYS = Object.freeze(['item_label', 'minimum', 'maximum', 'fields', 'quantities', 'unknown', 'items']);
const MAX_ITEM_LABEL = 40;

// The first error of the declaration of one repeated group, or ''.
function groupError(group) {
  if (!isPlainMap(group) || !Object.keys(group).every((key) => GROUP_KEYS.includes(key))) return `must have only the keys ${GROUP_KEYS.join(', ')}`;
  if (!text(group.item_label, MAX_ITEM_LABEL)) return `item_label must be a text of 1 to ${MAX_ITEM_LABEL} characters`;
  if (!Number.isInteger(group.minimum) || group.minimum < 0 || group.minimum > MAX_GROUP_ITEMS) return `minimum must be an integer from 0 to ${MAX_GROUP_ITEMS}`;
  if (!Number.isInteger(group.maximum) || group.maximum < Math.max(1, group.minimum) || group.maximum > MAX_GROUP_ITEMS) {
    return `maximum must be an integer from the minimum and 1 to ${MAX_GROUP_ITEMS}`;
  }
  const fields = isPlainMap(group.fields) ? Object.entries(group.fields) : [];
  if (fields.length < 1 || fields.length > MAX_GROUP_FIELDS || !fields.every(([name, label]) => FIELD_NAME.test(name) && text(label, MAX_FIELD_LABEL))) {
    return `fields must map 1 to ${MAX_GROUP_FIELDS} field names to their labels`;
  }
  const quantities = group.quantities ?? {};
  if (!isPlainMap(quantities)) return 'quantities must map field names of the group to their kinds';
  for (const [name, kind] of Object.entries(quantities)) {
    const error = Object.hasOwn(group.fields, name) ? quantityError(kind) : 'the name is not a field of the group';
    if (error) return `quantities.${name}: ${error}`;
  }
  const unknown = group.unknown ?? {};
  if (!isPlainMap(unknown) || !Object.entries(unknown).every(([name, label]) => Object.hasOwn(group.fields, name) && text(label, MAX_UNKNOWN))) {
    return `unknown must map field names of the group to a text of 1 to ${MAX_UNKNOWN} characters`;
  }
  // The IDs of the saved items (rule 9): 0 to the maximum, each with the form of an item ID and each one time.
  const { items } = group;
  if (items !== undefined && !(Array.isArray(items) && items.length <= group.maximum
    && items.every((id) => typeof id === 'string' && ITEM_ID.test(id)) && new Set(items).size === items.length)) {
    return `items must list 0 to ${group.maximum} item IDs, each one time`;
  }
  return '';
}

// True if a member value agrees with the binding of its field: the kind of a quantity, and "I do not know" only where
// the page permits it.
function memberValue(value, name, quantities, unknown) {
  if (Object.hasOwn(quantities, name)) return quantityValue(value, quantities[name], Object.hasOwn(unknown, name));
  return !isTypedValue(value) || (Object.hasOwn(value, 'state') && (value.state === 'unanswered' || Object.hasOwn(unknown, name)));
}

// True if a group value agrees with its declaration: the limits, the fields of each item and their kinds. With
// bound items, an item ID that the page does not bind is an ID that the kit gave an added item (rule 9).
function groupValue(value, group) {
  if (!isTypedValue(value) || value.kind !== 'group' || value.items.length < group.minimum || value.items.length > group.maximum) return false;
  const names = Object.keys(group.fields);
  return value.items.every(({ id, fields }) => (!group.items || group.items.includes(id) || KIT_ITEM_ID.test(id))
    && Object.keys(fields).length === names.length
    && names.every((name) => Object.hasOwn(fields, name) && memberValue(fields[name], name, group.quantities, group.unknown)));
}

// True if a value of a request agrees with the kind of its quantity field: the same kind, currency or unit, the
// declared decimals and the limits. A state is valid too. "I do not know" needs the permission of the page.
function quantityValue(value, kind, unknown) {
  if (!isTypedValue(value)) return false;
  if (Object.hasOwn(value, 'state')) return value.state === 'unanswered' || unknown;
  if (value.kind !== kind.kind || value.currency !== kind.currency || value.unit !== kind.unit) return false;
  if (decimalsOf(value.amount) !== kind.decimals) return false;
  return (kind.minimum === undefined || compareAmounts(value.amount, kind.minimum) >= 0)
    && (kind.maximum === undefined || compareAmounts(value.amount, kind.maximum) <= 0);
}

export { copyValue as copyActionValue };

// The edit types of a typed field come from the shared check of typed edits (src/offline/queue.js).
export { isEditType };

function isKnownTimeZone(name) {
  if (!hasTimeZoneForm(name)) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

// The keys of an action binding that each action component uses. This is the one list: the binding check of
// each component and the check of an arrange fill read it. A binding with a key that a component does not use
// is not a binding of that component, for example a form binding with editable fields on an action button.
const ACTION_KEYS = ['tool', 'arguments', 'label', 'confirm'];
export const BINDING_KEYS = Object.freeze({
  'action-button': Object.freeze([...ACTION_KEYS, 'description', 'icon', 'display']),
  'editable-form': Object.freeze([...ACTION_KEYS, 'title', 'icon', 'display', 'editable', 'time_zones', 'typed', 'editor', 'quantities', 'unknown', 'groups', 'saved', 'revisions', 'sources']),
  'form-card': Object.freeze([...ACTION_KEYS, 'title', 'editable', 'typed', 'editor', 'quantities', 'unknown', 'revisions', 'sources']),
  upload: Object.freeze(['tool', 'arguments', 'label', 'accept', 'max_size', 'max_files']),
  'data-grid': Object.freeze(['tool', 'arguments', 'title', 'rows', 'columns', 'revisions', 'sources', 'typed', 'editor']),
});

export function bindingErrors(binding) {
  if (binding === null || typeof binding !== 'object' || Array.isArray(binding)) return ['the action must be an object'];
  const errors = [];
  if (binding.saved !== undefined && typeof binding.saved !== 'boolean') errors.push('saved must be true or false');
  if (typeof binding.tool !== 'string' || binding.tool.length > 80 || !TOOL.test(binding.tool)) errors.push('the tool name is not valid');
  const args = binding.arguments ?? {};
  if (args === null || typeof args !== 'object' || Array.isArray(args)) errors.push('the arguments must be an object');
  else if (!Object.values(args).every((value) => scalar(value) || isTextList(value))) {
    errors.push('each bound argument must be text, a finite number, true or false, or a list of texts');
  }
  // The application gives the label of the action, so a fill cannot show a different meaning for the tool.
  if (binding.label !== undefined && (typeof binding.label !== 'string' || binding.label.length === 0
    || longer(binding.label, MAX_LABEL))) errors.push('the label must be a text of 1 to 80 characters');
  // The application gives the title of a form, so a fill cannot show a different target for the bound arguments.
  if (binding.title !== undefined && (typeof binding.title !== 'string' || binding.title.length === 0
    || longer(binding.title, MAX_TITLE))) errors.push('the title must be a text of 1 to 120 characters');
  // The application gives the description of an action, so a fill cannot describe a different target.
  if (binding.description !== undefined && (typeof binding.description !== 'string' || binding.description.length === 0
    || longer(binding.description, MAX_DESCRIPTION))) errors.push('the description must be a text of 1 to 200 characters');
  if (binding.icon !== undefined && !ACTION_ICONS.includes(binding.icon)) {
    errors.push(`the icon must be one of ${ACTION_ICONS.join(', ')}`);
  }
  if (binding.display !== undefined && !ACTION_DISPLAYS.includes(binding.display)) {
    errors.push(`the display must be one of ${ACTION_DISPLAYS.join(', ')}`);
  }
  // The application gives the confirm step, so a fill cannot remove it or change its words.
  if (binding.confirm !== undefined) {
    const confirm = binding.confirm;
    const shaped = confirm !== null && typeof confirm === 'object' && !Array.isArray(confirm)
      && Object.keys(confirm).every((key) => key === 'message' || key === 'label');
    if (!shaped || !text(confirm.message, MAX_CONFIRM_MESSAGE) || !text(confirm.label, MAX_CONFIRM_LABEL)) {
      errors.push('confirm must have only a message of 1 to 200 characters and a label of 1 to 40 characters');
    }
  }
  // The application gives the label of each editable field, so a fill cannot change what a field means.
  const editable = binding.editable ?? {};
  const entries = editable !== null && typeof editable === 'object' && !Array.isArray(editable) ? Object.entries(editable) : null;
  if (!entries || entries.length > MAX_EDITABLE || !entries.every(([name, label]) => FIELD_NAME.test(name)
    && typeof label === 'string' && label.length > 0 && !longer(label, MAX_FIELD_LABEL))) errors.push('editable must map each field name to its label');
  // A form shows the editable value, so a bound value for the same name would go in the request unseen.
  const overlap = entries && args !== null && typeof args === 'object' ? entries.find(([name]) => Object.hasOwn(args, name)) : null;
  if (overlap) errors.push(`a bound argument cannot be editable: ${overlap[0]}`);
  const names = entries ? new Set(entries.map(([name]) => name)) : new Set();
  const zones = binding.time_zones;
  if (zones !== undefined && (zones === null || typeof zones !== 'object' || Array.isArray(zones)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(zones))
    || !Object.entries(zones).every(([name, zone]) => names.has(name) && isKnownTimeZone(zone)))) {
    errors.push('time_zones must map editable field names to IANA time zone names');
  }
  // The application gives the typed names and the person who edits, so a fill cannot remove the type of an edit.
  const typed = binding.typed ?? [];
  if (!Array.isArray(typed) || new Set(typed).size !== typed.length || !typed.every((name) => names.has(name))) {
    errors.push('typed must list names that editable gives, each one time');
  }
  // The application gives the kind of each quantity field and the text of "I do not know", so a fill cannot change
  // the currency of an amount or select the answer of a person.
  const quantities = binding.quantities ?? {};
  if (!isPlainMap(quantities)) errors.push('quantities must map editable field names to their kinds');
  else {
    for (const [name, kind] of Object.entries(quantities)) {
      const error = names.has(name) ? quantityError(kind) : 'the name is not in editable';
      if (error) {
        errors.push(`quantities.${name}: ${error}`);
        break;
      }
    }
  }
  const unknown = binding.unknown ?? {};
  if (!isPlainMap(unknown) || !Object.entries(unknown).every(([name, label]) => names.has(name) && text(label, MAX_UNKNOWN))) {
    errors.push(`unknown must map editable field names to a text of 1 to ${MAX_UNKNOWN} characters`);
  }
  // The application gives the item label, the limits and the fields of each repeated group (catalog/README.md,
  // "Repeated groups"), so a fill cannot change them.
  const groups = binding.groups ?? {};
  if (!isPlainMap(groups)) errors.push('groups must map editable field names to their groups');
  else {
    for (const [name, group] of Object.entries(groups)) {
      const error = !names.has(name) ? 'the name is not in editable'
        : Object.hasOwn(quantities, name) || Object.hasOwn(unknown, name) || Object.hasOwn(zones ?? {}, name)
          ? 'a group has no quantity, no "I do not know" and no time zone' : groupError(group);
      if (error) {
        errors.push(`groups.${name}: ${error}`);
        break;
      }
    }
  }
  // A typed group gives at most one edit for each field of each item in the list, and one removal for each item of
  // the fill. The edits of one request have a limit, so a page cannot declare groups that a person can fill past it.
  if (!errors.length && Array.isArray(typed)) {
    const most = typed.reduce((sum, name) => sum + (Object.hasOwn(groups, name)
      ? groups[name].maximum * (Object.keys(groups[name].fields).length + 1) : 1), 0);
    if (most > MAX_EDITS) errors.push(`groups: the typed fields and groups can give ${most} edits, and a request has at most ${MAX_EDITS}`);
  }
  // The application gives the revision tokens, because a model can make the fill (catalog/README.md, "Revision tokens").
  const revisions = binding.revisions ?? {};
  if (!isPlainMap(revisions) || !Object.entries(revisions).every(([name, token]) => names.has(name) && isRevision(token))) {
    errors.push('revisions must map editable field names to a text of 1 to 128 characters');
  }
  // The application gives the source kinds for the same reason (catalog/README.md, "Source kinds").
  const sources = binding.sources === undefined ? {} : binding.sources;
  if (!isPlainMap(sources) || !Object.entries(sources).every(([name, kind]) => (names.has(name)
    || (isPlainMap(binding.arguments) && Object.hasOwn(binding.arguments, name))) && isSourceKind(kind))) {
    errors.push('sources must map field names to source kinds that the page declared');
  }
  const editor = binding.editor;
  const person = editor !== null && typeof editor === 'object' && !Array.isArray(editor)
    && Object.keys(editor).every((key) => key === 'type' || key === 'id') && editor.type === 'human' && text(editor.id, MAX_ACTOR_ID);
  if ((editor !== undefined || (Array.isArray(typed) && typed.length > 0)) && !person) {
    errors.push('editor must be a person: { type: human, id } with an id of 1 to 128 characters');
  }
  return errors;
}

const isPlainMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

// The keys that the form gives for each operation on a repeated group. The new value comes from the request and the
// actor from the binding, as for each other edit.
const GROUP_EDIT_INPUT = Object.freeze({
  add: Object.freeze(['field', 'item', 'op', 'type', 'time']),
  set: Object.freeze(['field', 'item', 'member', 'op', 'type', 'old_value', 'time']),
  remove: Object.freeze(['field', 'item', 'op', 'type', 'old_value', 'time']),
});

function groupEditOf(edit, binding, values) {
  const keys = Object.hasOwn(GROUP_EDIT_INPUT, edit.op) ? GROUP_EDIT_INPUT[edit.op] : null;
  if (!keys || !Object.keys(edit).every((key) => keys.includes(key) || key === 'base_revision') || !keys.every((key) => Object.hasOwn(edit, key))) return null;
  const { field } = edit;
  if (!binding.typed.includes(field) || !Object.hasOwn(binding.groups, field) || !Object.hasOwn(values, field)) return null;
  // With bound items, a set and a remove name a bound ID, and an add names a new ID (rule 9).
  const bound = binding.groups[field].items;
  if (bound && bound.includes(edit.item) !== (edit.op !== 'add')) return null;
  const listed = values[field].items.find((item) => item.id === edit.item);
  const full = { ...edit, actor: binding.editor };
  if (edit.op === 'add') full.new_value = listed?.fields;
  if (edit.op === 'set') full.new_value = listed?.fields[edit.member];
  if (full.new_value === undefined && edit.op !== 'remove') return null;
  // The queue check gives the full rules. editsOf copies the edit only after that check.
  return full;
}

// Returns the frozen edits of a request, or null if an edit is not valid. Each edit names a typed field
// that the request sends, one time, with a type, the old value and the time. The new value comes from the
// request and the actor from the binding, so an edit cannot name a different value or a different person.
function editsOf(edits, binding, values) {
  if (!Array.isArray(edits)) return null;
  const result = [];
  for (const edit of edits) {
    if (edit === null || typeof edit !== 'object' || Array.isArray(edit)) return null;
    if (Object.hasOwn(edit, 'op')) {
      const group = groupEditOf(edit, binding, values);
      if (!group) return null;
      result.push(group);
      continue;
    }
    if (Object.hasOwn(edit, 'row')) {
      // The edit of a grid cell. The grid binds its one value as typed, and the shared check compares the cell with the request.
      if (!binding.typed.includes('value') || Object.hasOwn(edit, 'new_value') || Object.hasOwn(edit, 'actor')) return null;
      const { base_revision: token, binding: name, field, row, type, old_value: old, time, ...rest } = edit;
      if (Object.keys(rest).length) return null;
      result.push(Object.freeze({ field, row, type, old_value: old, new_value: values.value, actor: binding.editor, time,
        ...(Object.hasOwn(edit, 'base_revision') ? { base_revision: token } : {}), ...(Object.hasOwn(edit, 'binding') ? { binding: name } : {}) }));
      continue;
    }
    if (!Object.keys(edit).every((key) => ['field', 'type', 'old_value', 'time', 'base_revision', 'binding'].includes(key))) return null;
    const { field, type, old_value: old, time } = edit;
    if (!binding.typed.includes(field) || !Object.hasOwn(values, field)) return null;
    const next = values[field];
    if (sameValue(old, next) || sameTypedData(old, next)) return null;
    if (Array.isArray(old) || Array.isArray(next)) {
      const pair = isOrderedPair(old) && isOrderedPair(next);
      const texts = isTextList(old) && isTextList(next);
      if (!pair && !texts) return null;
      if (texts && old.length === next.length && next.every((value, index) => value === old[index])) return null;
    } else if (old?.component === 'rich-text' || next?.component === 'rich-text') {
      if (richTextValueErrors(old, RICH_TEXT_SCHEMES).length || next?.component !== 'rich-text' || sameRichTextValue(old, next)) return null;
    } else if (!scalar(old) && !isTypedValue(old)) return null;
    result.push(Object.freeze({ field, type, old_value: copyValue(old), new_value: next, actor: binding.editor, time,
      ...(Object.hasOwn(edit, 'base_revision') ? { base_revision: edit.base_revision } : {}), ...(Object.hasOwn(edit, 'binding') ? { binding: edit.binding } : {}) }));
  }
  // The queue and the action path use one check of the full edits: the keys, the edit type, the editor, the
  // time, one edit for each field, and a new value that is the value of the request.
  // A group edit is copied after the check, so a value that the check refuses is never read as a map of fields.
  // The copy keeps the keys in the order of the catalog rules.
  if (typedEditsError(result, values)) return null;
  return Object.freeze(result.map((edit) => (Object.hasOwn(edit, 'op') ? Object.freeze(copyEdit(edit)) : edit)));
}

export class ActionState {
  #binding = null;
  #request = null;
  #state = 'disabled';
  #message = '';
  #reference = '';
  #service = '';
  #code = '';
  #fieldRefusals = undefined;
  // True after the send function stopped the action. The next start then needs a confirm step, which shows the
  // reason. An edit keeps the two values, because the person did not confirm the new request.
  #stopped = false;
  #stopReason = '';
  // The detail of the pending state, the ids of the tries of the pending action and the number of tries that
  // left the device.
  #wait = '';
  #ids = new Set();
  #tries = 0;

  get state() {
    return this.#state;
  }

  get message() {
    return this.#message;
  }

  // True if the last action stopped because its result changed (docs/contracts/offline-queue.md).
  get stopped() {
    return this.#stopped;
  }

  // The detail of a pending action: sent, queued, stalled or unresolved. If the action is not pending, the value is an empty text.
  get wait() {
    return this.#state === 'pending' ? this.#wait : '';
  }

  // The key of the pending action. It stays the same for each try. If the action is not pending, the value is an empty text.
  get key() {
    return this.#state === 'pending' && this.#request ? this.#request.key : '';
  }

  // True for the last try of the pending action, also after its wait ended.
  isCurrent(request) {
    return this.#state === 'pending' && this.#request === request;
  }

  // A dispatch observation names the current try only while the action still waits for its receipt.
  isWaitingFor(request) {
    return this.isCurrent(request) && !canRetry(this.#wait);
  }

  // The reference of the last receipt, for example a record id. The element shows it only as text.
  get reference() {
    return this.#reference;
  }

  // The service name and the reason code of the last receipt. The element shows them only as text.
  get service() {
    return this.#service;
  }

  get code() {
    return this.#code;
  }

  // The checked field list of the last receipt, or undefined.
  get fieldRefusals() {
    return this.#fieldRefusals;
  }

  // The reason that the last refused receipt gives for one sent value, as text. A receipt with a field list gives
  // null for a value that the list does not name. Without a list, the reason is the one of the full request.
  refusalOf(row, column) {
    if (!this.#fieldRefusals) return this.outcome;
    const found = this.#fieldRefusals.find(({ field }) => (column === undefined ? field === row
      : field.row === row && field.column === column));
    return found ? outcomeText(found.message, '', found.code) : null;
  }

  // The message with the service name and the reason code of the receipt, as the element shows it.
  get outcome() {
    return this.outcomeParts.join('');
  }

  get outcomeParts() {
    return outcomeParts(this.#message, this.#service, this.#code);
  }

  // The confirm step of the binding, as { message, label }. Without a binding or a confirm step, the value is null.
  // After a stop, an action with no confirm step in its binding gets one from the kit.
  get confirm() {
    if (!this.#binding) return null;
    if (this.#binding.confirm || !this.#stopped) return this.#binding.confirm;
    return Object.freeze({ message: t('action.confirm_stopped', { reason: this.#stopReason }), label: this.#binding.label || t('action.send_again') });
  }

  // The label of the action. The application gives it in the binding. A binding with no label gives an empty
  // text. Without a binding, the value is null.
  get label() {
    return this.#binding ? this.#binding.label : null;
  }

  // The title of a form. The application gives it in the binding. A binding with no title gives an empty
  // text. Without a binding, the value is null.
  get title() {
    return this.#binding ? this.#binding.title : null;
  }

  // The description of an action button. The application gives it in the binding. A binding with no
  // description gives an empty text. Without a binding, the value is null.
  get description() {
    return this.#binding ? this.#binding.description : null;
  }

  // The application gives the icon and display. If the binding does not give a value, it is undefined.
  get icon() {
    return this.#binding?.icon;
  }

  get display() {
    return this.#binding?.display;
  }

  // The bound arguments that each request sends. The application gives them in the binding. Without a binding,
  // the value is null.
  get arguments() {
    return this.#binding ? this.#binding.arguments : null;
  }

  // The tool of the binding. Without a binding, the value is null.
  get tool() {
    return this.#binding ? this.#binding.tool : null;
  }

  // The names of the extra values that a request can carry, each with its label. The application gives
  // them in the binding. Without a binding, the value is null.
  get editable() {
    return this.#binding ? this.#binding.editable : null;
  }

  // The time zones of editable fields. Without a binding, the value is null.
  get timeZones() {
    return this.#binding ? this.#binding.time_zones : null;
  }

  // The kind of each quantity field, by name. Without a binding, the value is null.
  get quantities() {
    return this.#binding ? this.#binding.quantities : null;
  }

  // The text of the answer "I do not know" for each field that permits it. Without a binding, the value is null.
  get unknown() {
    return this.#binding ? this.#binding.unknown : null;
  }

  // The declaration of each repeated group, by name. Without a binding, the value is null.
  get groups() {
    return this.#binding ? this.#binding.groups : null;
  }

  // The revision token of each editable name that has one. Without a binding, the value is null.
  get revisions() {
    return this.#binding ? this.#binding.revisions : null;
  }

  // The source kind of each field value that has one. Without a binding, the value is null.
  get sources() {
    return this.#binding ? this.#binding.sources : null;
  }

  // True if the application says that the value of the fill is an answer that its API saved.
  get saved() {
    return this.#binding ? this.#binding.saved : false;
  }

  // The editable names that need an edit type. Without a binding, the value is null.
  get typed() {
    return this.#binding ? this.#binding.typed : null;
  }

  // The person who edits a typed form, as { type, id }. Without a binding or an editor, the value is null.
  get editor() {
    return this.#binding ? this.#binding.editor : null;
  }

  bind(binding) {
    if (binding === null) {
      this.#binding = null;
      this.renew();
      return [];
    }
    const errors = bindingErrors(binding);
    if (errors.length) return errors;
    const stop = this.#stopped && this.#binding?.tool === binding.tool ? this.#stopReason : null;
    this.#binding = Object.freeze({ tool: binding.tool, label: binding.label ?? '', title: binding.title ?? '',
      description: binding.description ?? '', icon: binding.icon, display: binding.display,
      arguments: copyArgs(binding.arguments ?? {}),
      editable: Object.freeze(Object.assign(Object.create(null), binding.editable ?? {})),
      time_zones: Object.freeze(Object.assign(Object.create(null), binding.time_zones ?? {})),
      typed: Object.freeze([...(binding.typed ?? [])]),
      quantities: Object.freeze(Object.assign(Object.create(null), Object.fromEntries(Object.entries(binding.quantities ?? {})
        .map(([name, kind]) => [name, Object.freeze({ ...kind })])))),
      unknown: Object.freeze(Object.assign(Object.create(null), binding.unknown ?? {})),
      groups: Object.freeze(Object.assign(Object.create(null), Object.fromEntries(Object.entries(binding.groups ?? {}).map(([name, group]) => [name,
        Object.freeze({ item_label: group.item_label, minimum: group.minimum, maximum: group.maximum,
          fields: Object.freeze(Object.assign(Object.create(null), group.fields)),
          quantities: Object.freeze(Object.assign(Object.create(null), Object.fromEntries(Object.entries(group.quantities ?? {})
            .map(([field, kind]) => [field, Object.freeze({ ...kind })])))),
          unknown: Object.freeze(Object.assign(Object.create(null), group.unknown ?? {})),
          ...(group.items ? { items: Object.freeze([...group.items]) } : {}) })])))),
      saved: binding.saved === true,
      revisions: Object.freeze(Object.assign(Object.create(null), binding.revisions ?? {})),
      sources: Object.freeze(Object.assign(Object.create(null), binding.sources ?? {})),
      editor: binding.editor ? Object.freeze({ type: binding.editor.type, id: binding.editor.id }) : null,
      confirm: binding.confirm ? Object.freeze({ message: binding.confirm.message, label: binding.confirm.label }) : null });
    this.renew();
    // A new binding of the same tool is not a confirmation, for example with the next revision of the result.
    if (stop !== null) this.#stop(stop);
    return [];
  }

  #stop(reason) {
    this.#stopped = true;
    this.#stopReason = reason;
  }

  // A new element at the place of an old one takes the stop of the old action, if the tool is the same.
  keepStop(from) {
    if (from?.stopped && this.#binding && this.#binding.tool === from.#binding?.tool) this.#stop(from.#stopReason);
  }

  // Forget the request and the receipt, and keep the binding.
  renew() {
    this.#clear();
    this.#stopped = false;
    this.#state = this.#binding ? 'default' : 'disabled';
    this.#message = '';
    this.#reference = '';
    this.#service = '';
    this.#code = '';
    this.#fieldRefusals = undefined;
  }

  #clear() {
    this.#request = null;
    this.#wait = '';
    this.#ids.clear();
    this.#tries = 0;
  }

  // Returns a request, or null if the action cannot start now. The request has a new key and a new id. The extra values come from a fill,
  // so they cannot change an argument that the application binds: the bound arguments come last.
  // Each extra value needs a name that the binding gives as editable. If the binding has a confirm step,
  // the action starts only when confirmed is true, after a person confirms. If the binding has typed names,
  // the request needs a list of edits, and the request carries them with the new values and the editor. revisions maps
  // each changed name with no typed edit to the token that its value had at the start of the edit.
  start(extra = {}, confirmed = false, edits = undefined, fieldScope = undefined, revisions = {}) {
    if (!this.#binding || this.#state === 'pending' || this.#state === 'done') return null;
    if ((this.#binding.confirm || this.#stopped) && confirmed !== true) {
      // The reason of a stop stays for the confirm step.
      if (this.#stopped) return null;
      this.#state = 'error';
      this.#message = TEXTS['action.unconfirmed'];
      this.#reference = '';
      this.#service = '';
      this.#code = '';
      this.#fieldRefusals = undefined;
      return null;
    }
    if (Object.keys(extra).some((name) => !Object.hasOwn(this.#binding.editable, name))) return null;
    if (!Object.values(extra).every(isActionValue)) return null;
    // A typed value agrees with the binding: the kind of a quantity field, and "I do not know" only where the page permits it.
    const { quantities, unknown, groups } = this.#binding;
    if (Object.entries(extra).some(([name, value]) => (Object.hasOwn(groups, name) ? !groupValue(value, groups[name]) : Object.hasOwn(quantities, name)
      ? !quantityValue(value, quantities[name], Object.hasOwn(unknown, name))
      : isTypedValue(value) && (Object.hasOwn(value, 'kind') || (value.state === 'unknown' && !Object.hasOwn(unknown, name)))))) return null;
    const values = Object.fromEntries(Object.entries(extra).map(([name, value]) => [name, copyValue(value)]));
    const typed = this.#binding.typed.length > 0;
    if (!typed && edits !== undefined && !(Array.isArray(edits) && edits.length === 0)) return null;
    const checked = typed ? editsOf(edits, this.#binding, values) : null;
    if (typed && !checked) return null;
    const tokens = Object.keys(revisions).length > 0;
    if (tokens && baseRevisionsError(revisions, values, checked ?? [])) return null;
    const request = Object.freeze({ id: crypto.randomUUID(), key: crypto.randomUUID(), tool: this.#binding.tool,
      arguments: Object.freeze({ ...values, ...this.#binding.arguments }), ...(typed ? { edits: checked } : {}),
      ...(tokens ? { base_revisions: Object.freeze({ ...revisions }) } : {}) });
    const addresses = fieldScope === 'form' ? Object.keys(values)
      : fieldScope === 'grid' ? [{ row: values.row, column: values.column }] : [];
    // A lower-level binding can have values outside the mounted field address contract.
    // Such a request can still use the ordinary receipt rules, with no trusted field snapshot.
    bindReceiptFields(request, addresses);
    this.#clear();
    this.#stopped = false;
    this.#request = request;
    this.#ids.add(this.#request.id);
    this.#state = 'pending';
    this.#wait = 'sent';
    this.#tries = 1;
    this.#message = '';
    this.#reference = '';
    this.#service = '';
    this.#code = '';
    this.#fieldRefusals = undefined;
    return this.#request;
  }

  // Sets the detail of the pending action: { key, wait, tries, message }. The key must be the key of the pending
  // action, and wait is sent, queued, stalled or unresolved. tries is the number of tries that left the device. Returns true
  // if the detail changed the state. The state stays pending.
  hold(update) {
    if (this.#state !== 'pending' || update === null || typeof update !== 'object') return false;
    const { key, wait, tries, message } = update;
    if (key !== this.#request.key || !Object.hasOwn(WAITS, wait)) return false;
    if (tries !== undefined && !(Number.isInteger(tries) && tries >= 0)) return false;
    if (message !== undefined && typeof message !== 'string') return false;
    this.#wait = wait;
    if (tries !== undefined) this.#tries = tries;
    this.#message = message ? first(message, MAX_MESSAGE) : WAITS[wait];
    return true;
  }

  // Only the current try can stall the action. A late failure of an earlier try changes nothing.
  noReceipt(id) {
    if (this.#state !== 'pending' || this.#wait !== 'sent' || id !== this.#request.id) return false;
    return this.hold({ key: this.#request.key, wait: 'stalled' });
  }

  // Returns the request of a new try of a stalled or unresolved action, or null. The key stays the same, and the id is new.
  retry() {
    if (this.#state !== 'pending' || !canRetry(this.#wait)) return null;
    const previous = this.#request;
    this.#request = Object.freeze({ ...previous, id: crypto.randomUUID() });
    bindReceiptFields(this.#request, sentFieldAddresses(previous));
    repeats.add(this.#request.arguments);
    this.#ids.add(this.#request.id);
    this.#wait = 'sent';
    this.#tries += 1;
    this.#message = '';
    return this.#request;
  }

  // Cancels a pending action that waits for a connection or that got no receipt. An element offers no cancel of an
  // unresolved action, but the queue cancels it after a clear. An action with a try in flight
  // cannot cancel. The action can start again. After a try, the kit does not know if the service did the action,
  // and the message says so.
  cancel() {
    if (this.#state !== 'pending' || (this.#wait !== 'queued' && !canRetry(this.#wait))) return false;
    const sent = this.#tries > 0;
    this.#clear();
    this.#state = 'default';
    this.#message = sent ? TEXTS['action.canceled_unknown'] : TEXTS['action.canceled'];
    this.#reference = '';
    this.#service = '';
    this.#code = '';
    this.#fieldRefusals = undefined;
    return true;
  }

  // After done or error, the action can start again. The message says why. A pending action cannot reopen,
  // because its receipt has not come back. A stop still needs its confirm step, unless forget is true.
  reopen(message = '', forget = false) {
    if (this.#state !== 'done' && this.#state !== 'error') return false;
    if (forget) this.#stopped = false;
    this.#state = 'default';
    this.#message = first(String(message), MAX_MESSAGE);
    this.#reference = '';
    this.#service = '';
    this.#code = '';
    this.#fieldRefusals = undefined;
    return true;
  }

  // A receipt must match the key of the action, the id of one of its tries, or both when both are present.
  #matched(value) {
    if (this.#state !== 'pending') return null;
    const receipt = receiptOf(value, this.#request, this.#ids);
    return !receipt || (receipt.key === undefined && receipt.id === undefined) ? null : receipt;
  }

  // True if the receipt is for this action. The state does not change.
  matches(value) {
    return this.#matched(value) !== null;
  }

  receipt(value) {
    const receipt = this.#matched(value);
    if (!receipt) return false;
    this.#state = receipt.ok ? 'done' : 'error';
    this.#stopped = isStopped(value);
    this.#message = receipt.message ?? '';
    this.#stopReason = this.#stopped ? this.#message : '';
    this.#reference = receipt.reference ?? '';
    this.#service = receipt.service ?? '';
    this.#code = receipt.code ?? '';
    this.#fieldRefusals = receipt.fields;
    this.#clear();
    return true;
  }
}
