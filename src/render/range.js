import { t } from '../locale.js';
import { diagnostic, errorTexts } from './diagnostics.js';

// A pair is valid only when both of its entries are finite numbers.
export function isNumberPair(value) {
  return Array.isArray(value) && value.length === 2 && Object.hasOwn(value, 0) && Object.hasOwn(value, 1)
    && Number.isFinite(value[0]) && Number.isFinite(value[1]);
}

export function isOrderedPair(value) {
  return isNumberPair(value) && value[0] <= value[1];
}

export function copyPair(value) {
  return Object.freeze([value[0], value[1]]);
}

export function sameValue(first, second) {
  return first === second || (isNumberPair(first) && isNumberPair(second)
    && first[0] === second[0] && first[1] === second[1]);
}

function decimal(value) {
  const [digits, power = '0'] = String(value).split('e');
  const point = digits.indexOf('.');
  const exponent = Number(power) - (point < 0 ? 0 : digits.length - point - 1);
  return { units: BigInt(digits.replace('.', '')), exponent };
}

// Use integers at the same decimal place. Binary remainders can reject a valid step such as 0.3 with step 0.1.
function align(values) {
  const exponent = Math.min(...values.map((value) => value.exponent));
  const units = values.map((value) => value.units * 10n ** BigInt(value.exponent - exponent));
  return { units, exponent };
}

export function stepGrid({ minimum, maximum, step }) {
  const start = decimal(minimum);
  const stride = decimal(step);
  const { units: [first, last, size], exponent } = align([start, decimal(maximum), stride]);
  const count = (last - first) / size;
  const at = (index) => Number(`${first + index * size}e${exponent}`);
  function distance(value) {
    const { units: [point, origin, stepSize] } = align([decimal(value), start, stride]);
    return [point - origin, stepSize];
  }
  return {
    last: at(count),
    onStep(value) {
      const [offset, stepSize] = distance(value);
      return offset % stepSize === 0n;
    },
    move(value, steps) {
      const [offset, stepSize] = distance(value);
      // Round a position between two steps up if it is halfway or more.
      const nearest = (2n * offset + stepSize) / (2n * stepSize);
      const index = nearest + steps;
      return at(index < 0n ? 0n : index > count ? count : index);
    },
  };
}

export function rangeEditProblem(value, { minimum, maximum, step }, grid, [min, max]) {
  if (!Number.isFinite(value)) return t('field.range_number');
  // A limit is a text here, because the input accepts only the raw form of a number and not the form of a locale.
  if (value < minimum || value > maximum) return t('field.range_outside', { minimum: String(minimum), maximum: String(maximum) });
  if (!grid.onStep(value)) return t('field.range_step', { step: String(step), minimum: String(minimum) });
  if (value < min || value > max) return t('field.range_order');
  return null;
}

// Call this after the fill has passed the checks for required fields and their types.
export function rangeErrors(data, prefix) {
  return errorTexts(rangeDiagnostics(data, prefix));
}

export function rangeDiagnostics(data, prefix) {
  const { minimum, maximum, step, value } = data;
  if (maximum < minimum) return [diagnostic(prefix + 'maximum', 'invalid-limits', 'must be at least the minimum',
    { hint: 'Give a maximum at or above minimum.' })];
  if (step <= 0) return [diagnostic(prefix + 'step', 'invalid-limits', 'must be more than zero',
    { hint: 'Give a step greater than zero.' })];
  const grid = stepGrid(data);
  const pair = Array.isArray(value);
  const values = pair ? value : [value];
  for (const [index, number] of values.entries()) {
    const path = prefix + (pair ? `value[${index}]` : 'value');
    if (number < minimum || number > maximum) return [diagnostic(path, 'out-of-range', 'the number is outside the range',
      { hint: 'Give a number within minimum and maximum.' })];
    if (!grid.onStep(number)) return [diagnostic(path, 'out-of-range', 'the number is off a step',
      { hint: 'Use a value at a multiple of step from minimum.' })];
  }
  return pair && value[0] > value[1] ? [diagnostic(prefix + 'value', 'invalid-limits', 'the low value is more than the high value',
    { hint: 'Give the lower value first.' })] : [];
}
