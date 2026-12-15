// The input of a quantity field (catalog/README.md, "Typed values", rules 1, 3 and 4). A person types an amount with
// the point or with the decimal mark of the locale. The result is the one form of the amount with the declared
// decimals. The kit never rounds: an input with more decimals is refused.
import { isAmount } from '../offline/typed-value.js';

const POINT = { decimal: '.', group: ',' };

// The decimal mark and the group mark of a locale. With no locale, the kit reads the point only, as in en-US.
export function amountMarks(tag) {
  if (typeof tag !== 'string' || !Intl.NumberFormat.supportedLocalesOf(tag).length) return { ...POINT };
  const parts = new Intl.NumberFormat(tag, { useGrouping: true }).formatToParts(1234567.5);
  return {
    decimal: parts.find((part) => part.type === 'decimal')?.value ?? '.',
    group: parts.find((part) => part.type === 'group')?.value ?? ',',
  };
}

// Reads the text that a person typed. Gives { amount } with the one form or null for an empty input, or { problem }
// with the key of the reason: number, group, decimals or digits.
export function readAmount(input, decimals, marks = POINT) {
  const text = String(input).trim();
  if (text === '') return { amount: null };
  // A group mark is never a part of an amount. In a locale whose group mark is the point, the point is refused,
  // because 1.000 can mean one or one thousand there.
  const decimalMarks = marks.decimal === '.' ? ['.'] : [marks.decimal, ...(marks.group === '.' ? [] : ['.'])];
  const groups = [marks.group, ',', '.', ' ', ' ', ' ', "'", '’'].filter((mark) => !decimalMarks.includes(mark));
  if (groups.some((mark) => text.includes(mark))) return { problem: 'group' };
  let found = null;
  for (const mark of decimalMarks) {
    const count = text.split(mark).length - 1;
    if (count > 1 || (count === 1 && found !== null)) return { problem: 'number' };
    if (count === 1) found = mark;
  }
  const plain = found ? text.replace(found, '.') : text;
  const match = /^(-?)([0-9]+)(?:\.([0-9]+))?$/.exec(plain);
  if (!match) return { problem: 'number' };
  const [, sign, whole, part = ''] = match;
  if (part.length > decimals) return { problem: 'decimals' };
  const integer = whole.replace(/^0+(?=[0-9])/, '');
  const amount = sign + integer + (decimals ? '.' + part.padEnd(decimals, '0') : '');
  if (!isAmount(amount)) return { problem: (integer + part.padEnd(decimals, '0')).length > 30 ? 'digits' : 'number' };
  return { amount };
}
