// The bound values of the form fields and the grid cells (catalog/schema/README.md, "Typed bound values", and
// docs/contracts/tree.md, "The meaning of a bound value"). Each expected result comes from the rules there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brief, fill, toolSchema, validateFill } from '../src/kit.js';
import { ActionState } from '../src/actions/action.js';
import { typedEditsError } from '../src/offline/queue.js';
import { boundOf, contextOf, resolveBindings, valuesOf } from '../src/render/bind.js';
import { errorTexts } from '../src/render/diagnostics.js';
import { CONTRACTS } from '../src/render/registry.js';
import { contractErrors, fillErrors } from '../src/render/validate.js';

const binding = (value, data, more = {}) => ({ value, label: 'Shown label', meaning: 'checked-value', ...(data === undefined ? {} : { data }), ...more });
// component: [the text that a person reads, the typed value, the other necessary data of the field, a literal of the same type]
const FIELDS = {
  field: ['Ana Ruiz', undefined, {}, 'Ben Ode'],
  'long-text-field': ['One line\nand a second line', undefined, {}, 'Other text'],
  'number-field': ['80.00', 80, {}, 81],
  'date-field': ['2027-03-01', '2027-03-01', {}, '2027-04-01'],
  'date-range-field': ['2027-03-01, 2027-03-15', ['2027-03-01', '2027-03-15'], {}, ['2027-03-02', '2027-03-15']],
  'time-field': ['09:30', undefined, {}, '10:30'],
  'date-time-field': ['2027-03-01T09:30', undefined, { time_zone: 'Europe/Madrid' }, '2027-03-01T10:30'],
  'choice-field': ['Long', undefined, { choices: ['Short', 'Long'] }, 'Short'],
  'toggle-field': ['true', true, {}, false],
  'range-field': ['10, 20', [10, 20], { minimum: 0, maximum: 100, step: 5 }, [15, 20]],
  'select-field': ['Long', 'Long', { choices: ['Short', 'Long'] }, 'Short'],
  'multi-choice-field': ['Short, Long', ['Short', 'Long'], { choices: ['Short', 'Long', 'Other'] }, ['Short']],
};
const context = (component, value, meanings = ['checked-value']) => contextOf({ checked: value }, { [`${component}.value`]: meanings }, CONTRACTS, 'mount');
const errorsOf = (component, data, ctx) => errorTexts(resolveBindings(fill(component, data), CONTRACTS, ctx).errors);

test('each form field of the list takes a bound value and shows its typed value and its label', () => {
  for (const [component, [text, data, more]] of Object.entries(FIELDS)) {
    const ctx = context(component, binding(text, data));
    const result = resolveBindings(fill(component, { name: 'checked', value: { bind: 'checked' }, ...more }), CONTRACTS, ctx);
    assert.deepEqual(result.errors, [], component);
    assert.deepEqual(result.fill.data.value, data ?? text, component);
    assert.equal(result.fill.data.label, 'Shown label', component);
    assert.deepEqual(fillErrors(result.fill, CONTRACTS), [], component);
    assert.equal(result.bound.get('data.value'), ctx.values.checked, component);
  }
});

test('a field that the page bounds refuses a literal of each type, and a page with no binding accepts it', () => {
  for (const [component, [text, data, more, literal]] of Object.entries(FIELDS)) {
    const given = { name: 'checked', label: 'Shown label', value: literal, ...more };
    assert.deepEqual(errorsOf(component, given, context(component, binding(text, data))),
      ['data.value: this field takes only a value that the page bound, as { "bind": "<name>" }'], component);
    assert.deepEqual(fillErrors(fill(component, given), CONTRACTS), [], component);
  }
});

test('a wrong meaning, an unknown name and a different label are refused for each type', () => {
  for (const [component, [text, data, more]] of Object.entries(FIELDS)) {
    const other = contextOf({ checked: binding(text, data), draft: binding('x', undefined, { meaning: 'draft-value' }) },
      { [`${component}.value`]: ['checked-value'] }, CONTRACTS, 'mount');
    const given = (name, label) => ({ name: 'checked', ...(label ? { label } : {}), value: { bind: name }, ...more });
    assert.deepEqual(errorsOf(component, given('draft'), other), ['data.value: the field accepts checked-value here, not draft-value'], component);
    assert.deepEqual(errorsOf(component, given('nothing'), other), ['data.value: no value has the binding name nothing'], component);
    assert.deepEqual(errorsOf(component, given('checked', 'Fee'), other), ['data.label: must be the label of the binding checked, or absent'], component);
  }
});

test('the text of a binding must give its typed value again', () => {
  const valid = [['80.00', 80], ['-2.5', -2.5], ['1e3', 1000], ['false', false], ['2027-03-01', '2027-03-01'], ['10, 20', [10, 20]], ['Short', ['Short']]];
  for (const [text, data] of valid) assert.deepEqual(valuesOf({ checked: binding(text, data) }, 'values').checked.data, data, text);
  const wrong = [['80.00', 81], ['1,200', 1200], ['80 EUR', 80], [' 80', 80], ['Yes', true], ['1', true], ['2027-03-01', '2027-03-02'],
    ['10, 20', [20, 10]], ['10,20', [10, 20]], ['10, 20, 30', [10, 20, 30]], ['A, B', ['A, B']], ['None', []], ['80', null], ['80', { amount: 80 }],
    ['10, A', [10, 'A']], ['NaN', NaN]];
  for (const [text, data] of wrong) {
    assert.throws(() => valuesOf({ checked: binding(text, data) }, 'values'),
      { name: 'TypeError', message: 'values: values.checked.data: must be the typed value that the text in value gives' }, `${text} ${JSON.stringify(data)}`);
  }
});

test('a binding that does not fit a field of its meaning causes a TypeError', () => {
  const wrong = { 'number-field': [['80.00'], ['true', true]], 'toggle-field': [['true'], ['1', 1]], 'date-field': [['soon'], ['80', 80]],
    'date-range-field': [['2027-03-15, 2027-03-01', ['2027-03-15', '2027-03-01']], ['2027-03-01', ['2027-03-01']], ['10, 20', [10, 20]]],
    'range-field': [['10'], ['A, B', ['A', 'B']]], 'multi-choice-field': [['Short'], ['Short, Short', ['Short', 'Short']]], 'time-field': [['9:30'], ['25:00']],
    'date-time-field': [['2027-02-30T09:30']], field: [['two\nlines']], 'long-text-field': [['two\r\nlines']], 'choice-field': [['x'.repeat(161)]],
    'text-cell': [['two\nlines']], 'number-cell': [['80']], 'date-cell': [['soon']], 'choice-cell': [['x'.repeat(81)]] };
  for (const [component, list] of Object.entries(wrong)) {
    for (const [text, data] of list) {
      assert.throws(() => context(component, binding(text, data)), { name: 'TypeError', message: new RegExp(`must fit ${component}\\.value`) }, `${component} ${text}`);
    }
  }
});

test('the copy of a typed list is frozen', () => {
  const data = ['Short', 'Long'];
  const values = valuesOf({ checked: binding('Short, Long', data) }, 'values');
  data.push('Other');
  assert.deepEqual(values.checked.data, ['Short', 'Long']);
  assert.ok(Object.isFrozen(values.checked.data));
});

const gridData = (label, cell) => ({ label: 'Loans', columns: [fill('data-grid-column', { key: 'item', label: 'Item', type: 'text' }),
  fill('data-grid-column', { key: 'due', label, type: 'date' })],
rows: [fill('data-grid-row', { key: 'L-1', label: 'Loan L-1', cells: [fill('text-cell', { value: 'Atlas' }), fill('date-cell', cell)] })] });
const grid = (label, cell) => ({ ...fill('data-grid', gridData(label, cell)) });
const DUE = contextOf({ due: binding('2027-03-01', '2027-03-01', { label: 'Due date', meaning: 'loan-due-date' }) },
  { 'date-cell.value': ['loan-due-date'] }, CONTRACTS, 'mount');

test('a cell takes a bound value only in the column with its label', () => {
  const accepted = resolveBindings(grid('Due date', { value: { bind: 'due' } }), CONTRACTS, DUE);
  assert.deepEqual(accepted.errors, []);
  assert.equal(accepted.fill.data.rows[0].data.cells[1].data.value, '2027-03-01');
  assert.deepEqual([...accepted.bound.keys()], ['data.rows[0].data.cells[1].data.value']);
  const refused = resolveBindings(grid('Loan date', { value: { bind: 'due' } }), CONTRACTS, DUE).errors;
  assert.deepEqual(errorTexts(refused), ['data.rows[0].data.cells[1].data.value: the label of the column must be the label of the binding due']);
  assert.equal(refused[0].code, 'label-mismatch');
  assert.deepEqual(errorTexts(resolveBindings(grid('Due date', { value: '2027-03-01' }), CONTRACTS, DUE).errors),
    ['data.rows[0].data.cells[1].data.value: this field takes only a value that the page bound, as { "bind": "<name>" }']);
  assert.equal(errorsOf('date-cell', { value: { bind: 'due' } }, DUE).length, 1);
});

test('a field of a repeated group takes no bound value', () => {
  const member = (value) => fill('date-field', { name: 'due', label: 'Due date', ...(value === undefined ? {} : { value }) });
  const group = fill('field-group', { name: 'loans', label: 'Loans', item_label: 'Loan', minimum: 0, maximum: 3, fields: [member()],
    items: [fill('group-item', { id: 'l1', fields: [member({ bind: 'due' })] })] });
  const ctx = contextOf({ due: binding('2027-03-01', '2027-03-01', { label: 'Due date' }) }, { 'date-field.value': ['checked-value'] }, CONTRACTS, 'mount');
  assert.deepEqual(errorTexts(resolveBindings(group, CONTRACTS, ctx).errors),
    ['data.items[0].data.fields[0].data.value: a field of a repeated group does not take a bound value']);
});

test('model_text false refuses a literal of each type with no page binding', () => {
  const field = CONTRACTS['number-field'];
  const contract = { ...field, data: { ...field.data, value: { ...field.data.value, model_text: false } } };
  const catalog = { 'number-field': contract };
  assert.deepEqual(contractErrors(contract, 'number-field.json', catalog), []);
  const given = (value) => ({ component: 'number-field', version: contract.version, data: { name: 'fee', label: 'Fee', value } });
  assert.deepEqual(fillErrors(given(80), catalog), ['data.value: this field takes only a value that the page bound, as { "bind": "<name>" }']);
  const ctx = contextOf({ fee: binding('80.00', 80, { label: 'Fee' }) }, undefined, catalog, 'mount');
  assert.deepEqual(errorTexts(resolveBindings(given(80), catalog, ctx).errors), ['data.value: this field takes only a value that the page bound, as { "bind": "<name>" }']);
});

test('a bind object needs the values of the page, and a field with no bind refuses it', () => {
  assert.deepEqual(validateFill(fill('number-field', { name: 'fee', label: 'Fee', value: { bind: 'fee' } })), ['data.value: must be a number']);
  assert.throws(() => boundOf({ 'quantity-field.value': ['fee'] }, CONTRACTS, 'bound'), /does not take a bound value/);
});

test('the schema and the brief of a form name the bindings and not their values', () => {
  const options = { values: { due: binding('2027-03-01', '2027-03-01', { label: 'Due date' }) }, bound: { 'date-field.value': ['checked-value'], 'date-cell.value': ['checked-value'] } };
  const schema = JSON.stringify(toolSchema('editable-form', options).$defs['date-field']);
  assert.ok(schema.includes('"due"') && !schema.includes('2027-03-01'), schema);
  const text = brief(['data-grid'], options);
  assert.ok(text.includes('{ "bind": "due" } in a column with the label "Due date"') && !text.includes('2027-03-01') && !text.includes('undefined'), text);
});

const EDITOR = { type: 'human', id: 'person-ana' };
const TIME = '2027-01-01T10:00:00.000Z';
test('an edit of a bound value names the binding, and the queue checks the name', () => {
  const action = new ActionState();
  assert.deepEqual(action.bind({ tool: 'library.update', editable: { due: 'Due date' }, typed: ['due'], editor: EDITOR }), []);
  const edit = { field: 'due', type: 'correction', old_value: '2027-03-01', time: TIME };
  const request = action.start({ due: '2027-03-08' }, false, [{ ...edit, binding: 'due_date' }]);
  assert.deepEqual(request.edits, [{ field: 'due', type: 'correction', old_value: '2027-03-01', new_value: '2027-03-08', actor: EDITOR, time: TIME, binding: 'due_date' }]);
  const full = { ...edit, new_value: '2027-03-08', actor: EDITOR };
  const args = { due: '2027-03-08' };
  assert.equal(typedEditsError([{ ...full, binding: 'due_date', base_revision: 'r1' }], args), '');
  for (const name of ['', 'Due', 'due date', 'a'.repeat(41), 4, null]) {
    assert.equal(typedEditsError([{ ...full, binding: name }], args), 'edits[0].binding: must be the name of a bound value of a field or a cell', String(name));
  }
  // A record of version 1 or 2 has no such key.
  assert.notEqual(typedEditsError([{ ...full, binding: 'due_date' }], args, { revisions: false, cells: false }), '');
});
