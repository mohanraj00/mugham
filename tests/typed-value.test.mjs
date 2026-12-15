// The typed values of a quantity field and a yes or no field (catalog/README.md, "Typed values").
// Each expected result comes from the rules of the contract, not from a run of the code.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareAmounts, copyTypedValue, isAmount, isTypedValue, sameTypedData } from '../src/offline/typed-value.js';
import { amountMarks, readAmount } from '../src/primitives/amount.js';

const EN = { decimal: '.', group: ',' };
const DE = { decimal: ',', group: '.' };
const FR = { decimal: ',', group: ' ' };

test('an amount is an exact decimal text in one form', () => {
  for (const text of ['0', '120.50', '-12.5', '9007199254740993', '1234567890123456789012345678.90', '0.000001', '1.250']) {
    assert.equal(isAmount(text), true, text);
  }
  for (const text of ['', '-0', '-0.00', '0120.50', '00', '+5', '1e3', '1,200.50', '1 200', '.5', '5.', '12.5000001',
    '1234567890123456789012345678901', ' 5', '5 ', '١', 5, null, undefined]) {
    assert.equal(isAmount(text), false, String(text));
  }
});

test('the reader accepts each kind and each state, and nothing else', () => {
  const valid = [
    { kind: 'money', currency: 'EUR', amount: '120.50' },
    { kind: 'money', currency: 'JPY', amount: '0' },
    { kind: 'percent', amount: '12.5' },
    { kind: 'unit', unit: 'kg', amount: '1.25' },
    { kind: 'unit', unit: 'Seats in row A', amount: '3' },
    { state: 'unanswered' },
    { state: 'unknown' },
  ];
  for (const value of valid) assert.equal(isTypedValue(value), true, JSON.stringify(value));
  const invalid = [
    { kind: 'length', unit: 'm', amount: '2' },
    { kind: 'money', amount: '1.00' },
    { kind: 'money', currency: 'eur', amount: '1.00' },
    { kind: 'money', currency: 'EURO', amount: '1.00' },
    { kind: 'money', currency: 'EUR', amount: 1 },
    { kind: 'money', currency: 'EUR', amount: '1.00', rate: '1' },
    { kind: 'percent', amount: '12.5', currency: 'EUR' },
    { kind: 'unit', unit: '', amount: '1' },
    { kind: 'unit', unit: 'x'.repeat(17), amount: '1' },
    { kind: 'unit', amount: '1' },
    { state: 'not_applicable' },
    { state: 'unknown', note: 'later' },
    { state: 'unknown', kind: 'percent', amount: '1' },
    {},
    [],
    'unknown',
    false,
    0,
    null,
    Object.assign(Object.create({ inherited: 1 }), { state: 'unknown' }),
  ];
  for (const value of invalid) assert.equal(isTypedValue(value), false, JSON.stringify(value));
});

test('unanswered, unknown, false and zero are four different values', () => {
  const values = [{ state: 'unanswered' }, { state: 'unknown' }, false, { kind: 'money', currency: 'EUR', amount: '0.00' }];
  for (const [index, first] of values.entries()) {
    for (const [other, second] of values.entries()) assert.equal(sameTypedData(first, second), index === other);
  }
  assert.equal(sameTypedData({ amount: '1.00', kind: 'percent' }, { kind: 'percent', amount: '1.00' }), true);
  assert.equal(sameTypedData({ kind: 'percent', amount: '1.0' }, { kind: 'percent', amount: '1.00' }), false);
});

test('amounts compare exactly, also above the exact range of a JavaScript number', () => {
  assert.equal(compareAmounts('9007199254740993', '9007199254740992'), 1);
  assert.equal(compareAmounts('-1.5', '1.25'), -1);
  assert.equal(compareAmounts('-1.5', '-1.25'), -1);
  assert.equal(compareAmounts('2', '2.000'), 0);
  assert.equal(compareAmounts('0.10', '0.09'), 1);
  assert.equal(compareAmounts('0', '-0.01'), 1);
});

test('the input gives the one form with the declared decimals and never rounds', () => {
  assert.deepEqual(readAmount('120.5', 2, EN), { amount: '120.50' });
  assert.deepEqual(readAmount('120.50', 2, EN), { amount: '120.50' });
  assert.deepEqual(readAmount(' 120.50 ', 2, EN), { amount: '120.50' });
  assert.deepEqual(readAmount('0120.5', 2, EN), { amount: '120.50' });
  assert.deepEqual(readAmount('-12.5', 2, EN), { amount: '-12.50' });
  assert.deepEqual(readAmount('7', 0, EN), { amount: '7' });
  assert.deepEqual(readAmount('1.250', 3, EN), { amount: '1.250' });
  assert.deepEqual(readAmount('9007199254740993', 0, EN), { amount: '9007199254740993' });
  assert.deepEqual(readAmount('0', 2, EN), { amount: '0.00' });
  assert.deepEqual(readAmount('120.505', 2, EN), { problem: 'decimals' });
  assert.deepEqual(readAmount('12.0', 0, EN), { problem: 'decimals' });
  assert.deepEqual(readAmount('-0', 2, EN), { problem: 'number' });
  assert.deepEqual(readAmount('-0.00', 2, EN), { problem: 'number' });
  assert.deepEqual(readAmount('1e3', 0, EN), { problem: 'number' });
  assert.deepEqual(readAmount('+5', 0, EN), { problem: 'number' });
  assert.deepEqual(readAmount('.5', 2, EN), { problem: 'number' });
  assert.deepEqual(readAmount('5.', 2, EN), { problem: 'number' });
  assert.deepEqual(readAmount('abc', 2, EN), { problem: 'number' });
  assert.deepEqual(readAmount('1234567890123456789012345678901', 0, EN), { problem: 'digits' });
  assert.deepEqual(readAmount('', 2, EN), { amount: null });
  assert.deepEqual(readAmount('   ', 2, EN), { amount: null });
});

test('the input reads the decimal mark of the locale and refuses each group mark', () => {
  // en-US: the comma is a group mark, so 1,000 is refused and is never one thousand or one.
  assert.deepEqual(readAmount('1,000', 3, EN), { problem: 'group' });
  assert.deepEqual(readAmount('1,000.50', 2, EN), { problem: 'group' });
  // de-DE: the comma is the decimal mark, so 1,000 is one. The point is the group mark there, so it is refused.
  assert.deepEqual(readAmount('1,000', 3, DE), { amount: '1.000' });
  assert.deepEqual(readAmount('120,5', 2, DE), { amount: '120.50' });
  assert.deepEqual(readAmount('120.50', 2, DE), { problem: 'group' });
  assert.deepEqual(readAmount('1.000', 3, DE), { problem: 'group' });
  assert.deepEqual(readAmount('1,2,3', 2, DE), { problem: 'number' });
  // fr-FR: the comma is the decimal mark and the group mark is a space, so the point is also a decimal mark.
  assert.deepEqual(readAmount('120,5', 2, FR), { amount: '120.50' });
  assert.deepEqual(readAmount('120.5', 2, FR), { amount: '120.50' });
  assert.deepEqual(readAmount('1 000', 0, FR), { problem: 'group' });
  assert.deepEqual(readAmount('1,5.5', 2, FR), { problem: 'number' });
});

test('the marks of a locale come from Intl', () => {
  assert.deepEqual(amountMarks('en-US'), EN);
  assert.deepEqual(amountMarks('de-DE'), DE);
  assert.equal(amountMarks('fr-FR').decimal, ',');
  // With no locale, the kit reads the point only, as in en-US.
  assert.deepEqual(amountMarks(null), EN);
});

// A repeated group (catalog/README.md, "Repeated groups").
const ITEM = (id, fields) => ({ id, fields });
const GROUP = (...items) => ({ kind: 'group', items });

test('a group value has unique item IDs and a flat map of field values', () => {
  const fee = { kind: 'money', currency: 'EUR', amount: '40.00' };
  assert.equal(isTypedValue(GROUP()), true);
  assert.equal(isTypedValue(GROUP(ITEM('m-ana', { name: 'Ana', fee, active: { state: 'unknown' } }))), true);
  assert.equal(isTypedValue(GROUP(ITEM('item-0123456789abcdef0123456789abcdef', { name: '' }))), true);
  // A repeated ID, an ID with a space, an ID of 41 characters and an ID that starts with a mark.
  assert.equal(isTypedValue(GROUP(ITEM('m-1', { name: 'A' }), ITEM('m-1', { name: 'B' }))), false);
  assert.equal(isTypedValue(GROUP(ITEM('m 1', { name: 'A' }))), false);
  assert.equal(isTypedValue(GROUP(ITEM('a'.repeat(41), { name: 'A' }))), false);
  assert.equal(isTypedValue(GROUP(ITEM('-m', { name: 'A' }))), false);
  // No fields, 9 fields, 21 items, a group in an item and an extra key.
  assert.equal(isTypedValue(GROUP(ITEM('m-1', {}))), false);
  assert.equal(isTypedValue(GROUP(ITEM('m-1', Object.fromEntries([...'abcdefghi'].map((name) => [name, 'x']))))), false);
  assert.equal(isTypedValue(GROUP(...Array.from({ length: 21 }, (_, index) => ITEM(`m-${index}`, { name: 'A' })))), false);
  assert.equal(isTypedValue(GROUP(ITEM('m-1', { inner: GROUP() }))), false);
  assert.equal(isTypedValue({ ...GROUP(), extra: 1 }), false);
  assert.equal(isTypedValue(GROUP({ id: 'm-1', fields: { name: 'A' }, label: 'x' })), false);
});

test('two groups are the same only with the same items in the same order', () => {
  const one = GROUP(ITEM('m-1', { name: 'Ana' }), ITEM('m-2', { name: 'Bo' }));
  assert.equal(sameTypedData(one, GROUP(ITEM('m-1', { name: 'Ana' }), ITEM('m-2', { name: 'Bo' }))), true);
  assert.equal(sameTypedData(one, GROUP(ITEM('m-2', { name: 'Bo' }), ITEM('m-1', { name: 'Ana' }))), false);
  assert.equal(sameTypedData(one, GROUP(ITEM('m-1', { name: 'Ana' }), ITEM('m-3', { name: 'Bo' }))), false);
  assert.equal(sameTypedData(GROUP(ITEM('m-1', { active: false })), GROUP(ITEM('m-1', { active: { state: 'unanswered' } }))), false);
  const copy = copyTypedValue(one);
  assert.equal(sameTypedData(copy, one), true);
  assert.equal(Object.isFrozen(copy.items[0].fields), true);
});
