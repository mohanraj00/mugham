// The typed values of a request (catalog/README.md, "Typed values"). The action path and the offline queue use this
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

// True for a quantity or a state that this version knows. Each other object is not a typed value.
export function isTypedValue(value) {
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
export function sameTypedData(first, second) {
  if (first === second) return true;
  if (!isPlain(first) || !isPlain(second)) return false;
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every((key) => Object.hasOwn(second, key) && first[key] === second[key]);
}

export function copyTypedValue(value) {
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
