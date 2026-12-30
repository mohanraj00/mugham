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

// Store only addresses derived from the field values of a request. This is local kit metadata, not wire data.
export function bindReceiptFields(request, addresses) {
  if (!Array.isArray(addresses) || addresses.length > MAX_SENT) return false;
  const copy = addresses.map(addressOf);
  if (copy.includes(null) || new Set(copy.map(addressKey)).size !== copy.length) return false;
  sentByRequest.set(request, Object.freeze(copy));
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
  if (!Array.isArray(list) || list.length < 1 || list.length > MAX_FIELDS) return null;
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
