// The typed values of a request (catalog/README.md, "Typed values" and "Repeated groups"). The action path and the offline queue use this
// one reader. The reader is closed: a kind, a state or a key that it does not know makes the value not valid, so a
// later version can add a kind and an earlier kit refuses it. No step uses a binary floating-point number.

// An optional minus sign, an integer part with no leading zero, and an optional point with 1 to 6 decimals.
const AMOUNT = /^-?(0|[1-9][0-9]*)(\.[0-9]{1,6})?$/;
const MAX_DIGITS = 30;
const CURRENCY = /^[A-Z]{3}$/;
const MAX_UNIT = 16;
const STATES = Object.freeze(['unanswered', 'unknown']);
const KINDS = Object.freeze({
  money: Object.freeze(['kind', 'currency', 'amount']),
  percent: Object.freeze(['kind', 'amount']),
  unit: Object.freeze(['kind', 'unit', 'amount']),
});

const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

// True for an amount in its one form. A negative zero is not valid.
export function isAmount(text) {
  if (typeof text !== 'string' || !AMOUNT.test(text)) return false;
  const digits = text.replace(/[-.]/g, '');
  return digits.length <= MAX_DIGITS && !(text.startsWith('-') && /^0+$/.test(digits));
}

const hasKeys = (value, keys) => {
  const own = Reflect.ownKeys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key)
    && Object.prototype.propertyIsEnumerable.call(value, key));
};

// A repeated group (catalog/README.md, "Repeated groups"): 20 items maximum, each with an ID and 1 to 8 fields.
export const ITEM_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,39}$/;
// The ID that the kit gives an added item (catalog/README.md, "Repeated groups", rule 3).
export const KIT_ITEM_ID = /^item-[0-9a-f]{32}$/;
const MEMBER = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
export const MAX_GROUP_ITEMS = 20;
export const MAX_GROUP_FIELDS = 8;

// The value of one field of an item: a text, a finite number, a boolean, a quantity or a state. Never a group.
export function isMemberValue(value) {
  return typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))
    || isAnswer(value);
}

// True for the fields of one item: 1 to 8 names, each with the value of its field.
export function isMemberMap(fields) {
  if (!isPlain(fields)) return false;
  const keys = Reflect.ownKeys(fields);
  return keys.length >= 1 && keys.length <= MAX_GROUP_FIELDS && keys.every((key) => typeof key === 'string' && MEMBER.test(key)
    && Object.prototype.propertyIsEnumerable.call(fields, key) && isMemberValue(fields[key]));
}

const isList = (value, max) => Array.isArray(value) && value.length <= max && Reflect.ownKeys(value).length === value.length + 1
  && Array.from({ length: value.length }, (_, index) => Object.hasOwn(value, index)).every(Boolean);

function isGroup(value) {
  if (!hasKeys(value, ['kind', 'items']) || !isList(value.items, MAX_GROUP_ITEMS)) return false;
  const ids = new Set();
  for (const item of value.items) {
    if (!isPlain(item) || !hasKeys(item, ['id', 'fields']) || typeof item.id !== 'string' || !ITEM_ID.test(item.id)) return false;
    if (ids.has(item.id) || !isMemberMap(item.fields)) return false;
    ids.add(item.id);
  }
  return true;
}

// True for a quantity, a state or a group that this version knows. Each other object is not a typed value.
export function isTypedValue(value) {
  if (isPlain(value) && value.kind === 'group') return isGroup(value);
  return isAnswer(value);
}

// True for a quantity or a state.
function isAnswer(value) {
  if (!isPlain(value)) return false;
  if (Object.hasOwn(value, 'state')) return hasKeys(value, ['state']) && STATES.includes(value.state);
  const keys = Object.hasOwn(KINDS, value.kind) ? KINDS[value.kind] : null;
  if (!keys || !hasKeys(value, keys) || !isAmount(value.amount)) return false;
  if (value.kind === 'money') return typeof value.currency === 'string' && CURRENCY.test(value.currency);
  if (value.kind === 'unit') {
    const unit = value.unit;
    return typeof unit === 'string' && unit.length > 0 && unit.length <= MAX_UNIT * 2 && [...unit].length <= MAX_UNIT;
  }
  return true;
}

// True if the two values hold the same data. A typed value has only text keys, so the order of the keys does not count.
// The order of the items of a group counts.
export function sameTypedData(first, second) {
  if (first === second) return true;
  if (!isPlain(first) || !isPlain(second)) return false;
  if (first.kind === 'group' || second.kind === 'group') {
    return isGroup(first) && isGroup(second) && first.items.length === second.items.length
      && first.items.every((item, index) => item.id === second.items[index].id && sameMembers(item.fields, second.items[index].fields));
  }
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key) && first[key] === second[key]);
}

// True if the fields of two items hold the same values.
export function sameMembers(first, second) {
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key)
    && sameTypedData(first[key], second[key]));
}

export function copyMembers(fields) {
  return Object.freeze(Object.fromEntries(Object.keys(fields).map((key) => [key, isPlain(fields[key]) ? Object.freeze({ ...fields[key] }) : fields[key]])));
}

// A frozen copy. A group copy has new item objects, so a later change of the source does not change it.
export function copyTypedValue(value) {
  if (value.kind === 'group') {
    return Object.freeze({ kind: 'group', items: Object.freeze(value.items.map((item) => Object.freeze({ id: item.id, fields: copyMembers(item.fields) }))) });
  }
  return Object.freeze({ ...value });
}

// Compares two valid amounts exactly: -1, 0 or 1. The decimals of the two amounts can differ.
export function compareAmounts(first, second) {
  const scale = (text) => {
    const [whole, part = ''] = text.replace('-', '').split('.');
    return { negative: text.startsWith('-'), whole, part };
  };
  const one = scale(first);
  const two = scale(second);
  const width = Math.max(one.part.length, two.part.length);
  const big = ({ negative, whole, part }) => BigInt((negative ? '-' : '') + whole + part.padEnd(width, '0'));
  const a = big(one);
  const b = big(two);
  return a === b ? 0 : a < b ? -1 : 1;
}
