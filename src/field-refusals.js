// Draft validator for #357. The pending request path supplies the exact addresses it sent.
const NAME = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const FIELD_NAME = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const MAX_FIELDS = 20;
const MAX_SENT = 400;
const EMPTY = Object.freeze([]);
const sentByRequest = new WeakMap();

const isPlain = (value) => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

function shortText(value, max) {
  return typeof value === 'string' && value.length > 0 && value.length <= max * 2 && [...value].length <= max;
}

// Read only own data members of the exact record shape. Do not read accessors.
function members(value, keys) {
  if (!isPlain(value) || Reflect.ownKeys(value).length !== keys.length) return null;
  const entries = keys.map((key) => Object.getOwnPropertyDescriptor(value, key));
  if (entries.some((entry) => !entry || !Object.hasOwn(entry, 'value'))) return null;
  return entries.map((entry) => entry.value);
}

function addressOf(value) {
  if (typeof value === 'string' && value.length <= 40 && FIELD_NAME.test(value)) return value;
  const pair = members(value, ['row', 'column']);
  if (!pair || !pair.every((key) => shortText(key, 40))) return null;
  return Object.freeze({ row: pair[0], column: pair[1] });
}

function addressKey(address) {
  return typeof address === 'string' ? JSON.stringify(address) : JSON.stringify([address.row, address.column]);
}

function copyAddresses(addresses, max) {
  if (!Array.isArray(addresses) || addresses.length > max || Reflect.ownKeys(addresses).length !== addresses.length + 1) return null;
  const copy = [];
  const seen = new Set();
  for (let index = 0; index < addresses.length; index += 1) {
    const entry = Object.getOwnPropertyDescriptor(addresses, index);
    const address = entry && Object.hasOwn(entry, 'value') ? addressOf(entry.value) : null;
    if (address === null || seen.has(addressKey(address))) return null;
    seen.add(addressKey(address));
    copy.push(address);
  }
  return Object.freeze(copy);
}

// A durable snapshot has the addresses of one form or one cell and must agree with the saved arguments.
export function checkedSentFieldAddresses(addresses, args) {
  const copy = copyAddresses(addresses, MAX_SENT);
  if (!copy?.length || !isPlain(args)) return null;
  if (typeof copy[0] === 'string') {
    return copy.every((field) => typeof field === 'string' && Object.hasOwn(args, field)) ? copy : null;
  }
  const [cell] = copy;
  return copy.length === 1 && Object.hasOwn(args, 'row') && Object.hasOwn(args, 'column') && Object.hasOwn(args, 'value')
    && cell.row === args.row && cell.column === args.column ? copy : null;
}

// Store only addresses derived from the field values of a request. This is local kit metadata, not wire data.
export function bindReceiptFields(request, addresses) {
  const copy = copyAddresses(addresses, MAX_SENT);
  if (!copy || !isPlain(request)) return false;
  sentByRequest.set(request, copy);
  return true;
}

export function sentFieldAddresses(request) {
  return sentByRequest.get(request) ?? EMPTY;
}

// Undefined means no list. Null means the receipt must stay pending. The addresses come from the sent
// editable fields, not from the received receipt or the current fill.
export function receiptFieldRefusals(receipt, sentAddresses) {
  if (!isPlain(receipt)) return null;
  const property = Object.getOwnPropertyDescriptor(receipt, 'fields');
  if (!property) return undefined;
  const ok = Object.getOwnPropertyDescriptor(receipt, 'ok');
  if (!Object.hasOwn(property, 'value') || ok?.value !== false) return null;
  const list = property.value;
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_FIELDS || Reflect.ownKeys(list).length !== list.length + 1) return null;
  const sent = new Set();
  for (const value of sentAddresses) {
    const address = addressOf(value);
    if (address === null) return null;
    sent.add(addressKey(address));
  }
  const result = [];
  for (let index = 0; index < list.length; index += 1) {
    const item = Object.getOwnPropertyDescriptor(list, index);
    const entry = item && Object.hasOwn(item, 'value') ? members(item.value, ['field', 'code', 'message']) : null;
    if (!entry) return null;
    const [value, code, message] = entry;
    const field = addressOf(value);
    if (field === null || !shortText(code, 40) || !NAME.test(code) || !shortText(message, 200)) return null;
    if (!sent.delete(addressKey(field))) return null;
    result.push(Object.freeze({ field, code, message }));
  }
  return Object.freeze(result);
}

// A receipt that the kit made because the try did not leave the device. It is not an answer of the service.
const localRefusals = new WeakSet();
export function markLocalRefusal(receipt) {
  localRefusals.add(receipt);
  return receipt;
}
export const isLocalRefusal = (receipt) => localRefusals.has(receipt);
// A local refusal of an action that the send function stopped (docs/contracts/offline-queue.md, "A result that changed").
const stops = new WeakSet();
export function markStopped(receipt) {
  stops.add(receipt);
  return markLocalRefusal(receipt);
}
export const isStopped = (receipt) => stops.has(receipt);
