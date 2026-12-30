import assert from 'node:assert/strict';
import { test } from 'node:test';
import { receiptFieldRefusals } from './fixtures/field-refusals.mjs';

const FORM = ['due_date', 'shelf'];
const GRID = [{ row: 'shelf-1', column: 'count' }];
const reason = (field, code = 'range', message = 'Give a value from 1 to 20.') => ({ field, code, message });
const refused = (fields) => ({ ok: false, fields });

test('an omitted list keeps the old receipt rule and a valid list is copied', () => {
  assert.equal(receiptFieldRefusals({ ok: true }, FORM), undefined);
  assert.equal(receiptFieldRefusals({ ok: false }, FORM), undefined);
  const supplied = [reason('shelf'), reason('due_date', 'date-range', 'Give a date in May.')];
  const fields = receiptFieldRefusals(refused(supplied), FORM);
  assert.deepEqual(fields, supplied);
  assert.notEqual(fields, supplied);
  assert.ok(Object.isFrozen(fields) && fields.every(Object.isFrozen));
  supplied[0].message = 'Changed later.';
  assert.equal(fields[0].message, 'Give a value from 1 to 20.');
  assert.deepEqual(receiptFieldRefusals(refused([reason('shelf')]), FORM), [reason('shelf')]);
});

test('a positive, unknown, repeated or malformed field list is refused in full', () => {
  const valid = [reason('shelf')];
  assert.equal(receiptFieldRefusals({ ok: true, fields: valid }, FORM), null);
  const cases = [
    [], null, {}, undefined, new Array(1), Array(21).fill(reason('shelf')),
    [reason('missing-field')], [reason('fixed_argument')], [reason('shelf'), reason('shelf')],
    [reason('shelf', 'Bad-Code')], [reason('shelf', 'bad_code')], [reason('shelf', 'a'.repeat(41))],
    [reason('shelf', 'range', '')], [reason('shelf', 'range', 'x'.repeat(201))],
    [{ ...reason('shelf'), value: 4 }], [{ field: 'shelf', code: 'range' }],
    [reason('shelf'), reason('fixed_argument')],
  ];
  for (const fields of cases) assert.equal(receiptFieldRefusals(refused(fields), FORM), null);
  assert.deepEqual(receiptFieldRefusals(refused(valid), FORM), valid);
  assert.deepEqual(receiptFieldRefusals(refused([reason('shelf', 'a'.repeat(40), '😀'.repeat(200))]), FORM),
    [reason('shelf', 'a'.repeat(40), '😀'.repeat(200))]);
  const names = Array.from({ length: 21 }, (_, index) => `shelf_${index}`);
  const twenty = names.slice(0, 20).map((name) => reason(name));
  assert.deepEqual(receiptFieldRefusals(refused(twenty), names), twenty);
  assert.equal(receiptFieldRefusals(refused(names.map((name) => reason(name))), names), null);
});

test('a grid address must match both keys and must not occur two times', () => {
  const address = { row: 'shelf-1', column: 'count' };
  const value = receiptFieldRefusals(refused([reason(address)]), GRID);
  assert.deepEqual(value, [reason(address)]);
  assert.notEqual(value[0].field, address);
  assert.ok(Object.isFrozen(value[0].field));
  assert.equal(receiptFieldRefusals(refused([reason({ row: 'shelf-2', column: 'count' })]), GRID), null);
  assert.equal(receiptFieldRefusals(refused([reason({ row: 'shelf-1', column: 'other' })]), GRID), null);
  assert.equal(receiptFieldRefusals(refused([reason('count')]), GRID), null);
  assert.equal(receiptFieldRefusals(refused([reason(address), reason({ column: 'count', row: 'shelf-1' })]), GRID), null);
  assert.equal(receiptFieldRefusals(refused([reason({ ...address, value: 2 })]), GRID), null);
  const collision = [{ row: 'a:b', column: 'c' }, { row: 'a', column: 'b:c' }];
  assert.deepEqual(receiptFieldRefusals(refused(collision.map((field) => reason(field))), collision),
    collision.map((field) => reason(field)));
});

test('code and message are copied as data, and accessor members are refused', () => {
  const marker = '<img src=x onerror=marker-817>';
  assert.deepEqual(receiptFieldRefusals(refused([reason('shelf', 'range', marker)]), FORM), [reason('shelf', 'range', marker)]);
  let reads = 0;
  const value = { field: 'shelf', code: 'range', get message() { reads += 1; return marker; } };
  assert.equal(receiptFieldRefusals(refused([value]), FORM), null);
  assert.equal(receiptFieldRefusals({ ok: false, get fields() { reads += 1; return [reason('shelf')]; } }, FORM), null);
  assert.equal(reads, 0);
});
