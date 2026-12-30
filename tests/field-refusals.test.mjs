import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkedSentFieldAddresses, receiptFieldRefusals } from '../src/field-refusals.js';
import { ActionState } from '../src/actions/action.js';
import { receiptOf } from '../src/offline/queue.js';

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


test('persisted field addresses have the exact shape of one form or one grid cell', () => {
  assert.deepEqual(checkedSentFieldAddresses(FORM, { due_date: '2026-12-31', shelf: 'C-2' }), FORM);
  assert.equal(checkedSentFieldAddresses(['shelf', 'missing'], { shelf: 'C-2' }), null);
  assert.equal(checkedSentFieldAddresses(['shelf', 'shelf'], { shelf: 'C-2' }), null);
  const names = Array.from({ length: 401 }, (_, index) => 'field_' + index);
  const args = Object.fromEntries(names.map((name) => [name, 1]));
  assert.deepEqual(checkedSentFieldAddresses(names.slice(0, 400), args), names.slice(0, 400));
  assert.equal(checkedSentFieldAddresses(names, args), null);
  const gridArgs = { row: 'shelf-1', column: 'count', value: 12 };
  assert.deepEqual(checkedSentFieldAddresses(GRID, gridArgs), GRID);
  assert.equal(checkedSentFieldAddresses([{ row: 'shelf-2', column: 'count' }], gridArgs), null);
  assert.equal(checkedSentFieldAddresses(GRID, { row: 'shelf-1', column: 'count' }), null);
  assert.equal(checkedSentFieldAddresses([...GRID, 'row'], gridArgs), null);
  let reads = 0;
  const accessor = Object.defineProperty([], 0, { get() { reads += 1; return 'shelf'; } });
  assert.equal(checkedSentFieldAddresses(accessor, { shelf: 'C-2' }), null);
  assert.equal(reads, 0);
});

test('the direct receipt path checks the addresses of the sent form, not its fixed arguments', () => {
  const action = new ActionState();
  assert.deepEqual(action.bind({ tool: 'library.update_loan', arguments: { loan_id: 'L-1' }, editable: { shelf: 'Shelf', due_date: 'Due date' } }), []);
  const request = action.start({ shelf: 'C-2' }, false, undefined, 'form');
  const invalid = (field) => ({ id: request.id, ok: false, fields: [reason(field)] });
  assert.equal(receiptOf(invalid('loan_id'), request), null);
  assert.equal(action.receipt(invalid('due_date')), false);
  assert.equal(action.state, 'pending');
  assert.equal(action.receipt({ id: request.id, ok: true, fields: [reason('shelf')] }), false);
  assert.equal(action.state, 'pending');
  const valid = invalid('shelf');
  assert.deepEqual(receiptOf(valid, request).fields, valid.fields);
  assert.equal(action.receipt(valid), true);
  assert.equal(action.state, 'error');
  assert.deepEqual(action.fieldRefusals, valid.fields);
  action.reopen();
  assert.equal(action.fieldRefusals, undefined);
});

test('a retried grid request keeps its exact submitted cell and its receipt needs a match', () => {
  const action = new ActionState();
  action.bind({ tool: 'shelf.set', editable: { row: 'Row', column: 'Column', value: 'Value' } });
  const request = action.start({ row: 'shelf-1', column: 'count', value: 12 }, false, undefined, 'grid');
  assert.equal(action.noReceipt(request.id), true);
  const retry = action.retry();
  assert.equal(retry.key, request.key);
  const fields = [reason({ row: 'shelf-1', column: 'count' })];
  assert.equal(action.receipt({ id: 'wrong', key: retry.key, ok: false, fields }), false);
  assert.equal(action.receipt({ id: retry.id, ok: false, fields: [reason({ row: 'shelf-2', column: 'count' })] }), false);
  assert.equal(action.state, 'pending');
  assert.equal(action.receipt({ id: request.id, key: retry.key, ok: false, fields }), true);
  assert.deepEqual(action.fieldRefusals, fields);
});

test('a receipt list without an authoritative submitted field snapshot stays unaccepted', () => {
  const action = new ActionState();
  action.bind({ tool: 'library.save' });
  const request = action.start();
  assert.equal(action.receipt({ id: request.id, ok: false, fields: [reason('shelf')] }), false);
  assert.equal(action.state, 'pending');
  assert.equal(action.receipt({ id: request.id, ok: true }), true);
  assert.equal(action.state, 'done');
});


test('the field snapshot uses the catalog limit without blocking a lower-level action', () => {
  const short = 'a'.repeat(40);
  const long = 'a'.repeat(41);
  const cases = [
    { scope: 'form', editable: { [short]: 'Short', [long]: 'Long' }, shortValues: { [short]: 1 },
      longValues: { [short]: 1, [long]: 2 }, field: short },
    { scope: 'grid', editable: { row: 'Row', column: 'Column', value: 'Value' },
      shortValues: { row: 'row-1', column: short, value: 1 }, longValues: { row: 'row-1', column: long, value: 1 },
      field: { row: 'row-1', column: short } },
    { scope: 'grid', editable: { row: 'Row', column: 'Column', value: 'Value' },
      shortValues: { row: short, column: 'count', value: 1 }, longValues: { row: long, column: 'count', value: 1 },
      field: { row: short, column: 'count' } },
  ];
  for (const { scope, editable, shortValues, longValues, field } of cases) {
    const action = new ActionState();
    assert.deepEqual(action.bind({ tool: 'library.save', editable }), []);
    const addressed = action.start(shortValues, false, undefined, scope);
    assert.ok(addressed);
    assert.equal(action.receipt({ id: addressed.id, ok: false, fields: [reason(field)] }), true);
    const ordinary = action.start(longValues, false, undefined, scope);
    assert.ok(ordinary);
    assert.deepEqual(ordinary.arguments, longValues);
    const fieldReceipt = { id: ordinary.id, ok: false, fields: [reason(field)] };
    assert.equal(receiptOf(fieldReceipt, ordinary), null);
    assert.equal(action.receipt(fieldReceipt), false);
    assert.equal(action.state, 'pending');
    assert.equal(action.receipt({ id: ordinary.id, ok: true }), true);
    assert.equal(action.state, 'done');
  }
});
