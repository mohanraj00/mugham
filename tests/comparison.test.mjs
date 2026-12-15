import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fill } from '../src/kit.js';
import { CONTRACTS } from '../src/render/registry.js';
import { fillErrors } from '../src/render/validate.js';
import { boundOf, resolveBindings, valuesOf } from '../src/render/bind.js';
import { errorTexts } from '../src/render/diagnostics.js';

globalThis.HTMLElement = class {};
globalThis.CSSStyleSheet = class { replaceSync() {} };
const { comparisonErrors } = await import('../src/components/comparison.js');

// The synthetic library plans of the issue (mohanraj00/mugham#349).
const AUTHOR = { authorship: { type: 'agent', id: 'plan-helper' } };
const cell = (data) => fill('comparison-cell', data);
const row = (label, cells) => fill('comparison-row', { label, cells });
const PLANS = ['Plan A', 'Plan B', 'Plan C'];
const ROWS = [
  row('Yearly fee', [cell({ value: 'EUR 30.00' }), cell({ value: 'EUR 18.00', difference: 'EUR 12.00 less' }),
    cell({ value: 'EUR 45.00', difference: 'EUR 15.00 more' })]),
  row('Loans', [cell({ value: '40' }), cell({ value: '30', difference: '10 fewer' }), cell({ missing: 'Not published' })]),
];
// A key with the value undefined removes the field.
const comparison = (more = {}) => {
  const data = { title: 'Membership plans', choices: PLANS, base: 'Plan A', pick: 'Plan B', pick_reason: 'Lowest cost for 30 loans', rows: ROWS, ...more };
  return { ...fill('comparison', Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined))), slots: AUTHOR };
};
const errors = (item) => [...fillErrors(item, CONTRACTS), ...(fillErrors(item, CONTRACTS).length ? [] : comparisonErrors(item.data))];

test('a comparison of 2 and of 4 choices passes', () => {
  assert.deepEqual(errors(comparison()), []);
  const two = [row('Yearly fee', [cell({ value: 'EUR 30.00' }), cell({ value: 'EUR 18.00' })])];
  assert.deepEqual(errors(comparison({ choices: ['Plan A', 'Plan B'], rows: two })), []);
  const four = [row('Yearly fee', ['30', '18', '45', '50'].map((value) => cell({ value })))];
  assert.deepEqual(errors(comparison({ choices: [...PLANS, 'Plan D'], rows: four, pick: undefined, pick_reason: undefined })), []);
});

test('a comparison with no mark passes, and a reason with no mark is refused', () => {
  assert.deepEqual(errors(comparison({ pick: undefined, pick_reason: undefined })), []);
  assert.deepEqual(errors(comparison({ pick: undefined })), ['data.pick_reason: needs a choice in pick']);
  assert.deepEqual(errors(comparison({ pick: undefined, pick_reason: undefined, pick_label: 'Best' })), ['data.pick_label: needs a choice in pick']);
  assert.deepEqual(errors(comparison({ pick_reason: undefined, pick_reason_label: 'Why' })), ['data.pick_reason_label: needs a reason in pick_reason']);
});

test('a comparison with 1 or 5 choices, or the same choice two times, is refused', () => {
  assert.deepEqual(errors(comparison({ choices: ['Plan A'] })), ['data.choices: fewer than 2 items']);
  assert.deepEqual(errors(comparison({ choices: [...PLANS, 'Plan D', 'Plan E'] })), ['data.choices: more than 4 items']);
  assert.deepEqual(errors(comparison({ choices: ['Plan A', 'Plan A', 'Plan C'] })), ['data.choices: the items are not unique']);
});

test('an unknown base or mark is refused', () => {
  assert.deepEqual(errors(comparison({ base: 'Plan Z' })), ['data.base: must name a choice']);
  assert.deepEqual(errors(comparison({ pick: 'Plan Z' })), ['data.pick: must name a choice']);
});

test('each row has one cell for each choice, with the label of the row or no label', () => {
  const short = row('Loans', [cell({ value: '40' }), cell({ value: '30' })]);
  assert.deepEqual(errors(comparison({ rows: [short] })), ['data.rows[0].data.cells: must have one cell for each choice, 3 in all']);
  const labeled = row('Loans', [cell({ label: 'Loans', value: '40' }), cell({ label: 'Yearly fee', value: '30' }), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [labeled] })), ['data.rows[0].data.cells[1].data.label: must be the label of the row, or absent']);
});

test('a value that is not known is a typed state, and it has no difference', () => {
  assert.deepEqual(errors(comparison()), []);
  const both = row('Loans', [cell({ value: '40' }), cell({ value: '30', missing: 'Not published' }), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [both] })), ['data.rows[0].data.cells[1].data: give exactly one of the fields value and missing']);
  const none = row('Loans', [cell({ value: '40' }), cell({}), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [none] })), ['data.rows[0].data.cells[1].data: give exactly one of the fields value and missing']);
  const empty = row('Loans', [cell({ value: '40' }), cell({ missing: '' }), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [empty] })), ['data.rows[0].data.cells[1].data.missing: fewer than 1 characters']);
  const changed = row('Loans', [cell({ value: '40' }), cell({ missing: 'Not published', difference: '10 fewer' }), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [changed] })), ['data.rows[0].data.cells[1].data.difference: a value that is not known has no difference']);
});

test('the base choice has no difference, and a difference label needs a difference', () => {
  const base = row('Loans', [cell({ value: '40', difference: 'None' }), cell({ value: '30' }), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [base] })), ['data.rows[0].data.cells[0].data.difference: the base choice has no difference']);
  const label = row('Loans', [cell({ value: '40' }), cell({ value: '30', difference_label: 'Change' }), cell({ value: '20' })]);
  assert.deepEqual(errors(comparison({ rows: [label] })), ['data.rows[0].data.cells[1].data.difference_label: needs a difference']);
});

// The page binds the checked values of plan B. Its regions accept only these bindings in the value, the difference
// and the mark.
const values = valuesOf({
  b_cost: { value: '18.00', label: 'Cost for 30 loans', meaning: 'plan-cost', unit: 'EUR', subject: 'Plan B',
    citation: { source: 'Synthetic plan sheet', locator: 'https://example.org/plans#b' } },
  b_saving: { value: '12.00 less', label: 'Compared with Plan A', meaning: 'plan-saving', unit: 'EUR', subject: 'Plan B' },
  b_pick: { value: 'Plan B', label: 'Recommended', meaning: 'plan-pick' },
  b_reason: { value: 'Lowest cost for 30 loans', label: 'Reason', meaning: 'plan-reason' },
}, 'surface: values');
const region = boundOf({ 'comparison-cell.value': ['plan-cost'], 'comparison-cell.difference': ['plan-saving'],
  'comparison.pick': ['plan-pick'], 'comparison.pick_reason': ['plan-reason'] }, CONTRACTS, 'regions[0].bound');
const check = (item) => {
  const result = resolveBindings(item, CONTRACTS, { values, bound: region });
  return { ...result, errors: errorTexts(result.errors) };
};
const boundRow = (b) => row('Cost for 30 loans', [cell({ missing: 'Not checked' }), b, cell({ missing: 'Not checked' })]);
const BOUND = comparison({ pick: { bind: 'b_pick' }, pick_reason: { bind: 'b_reason' },
  rows: [boundRow(cell({ value: { bind: 'b_cost' }, difference: { bind: 'b_saving' } }))] });

test('a bound value, difference and mark pass, and the kit shows each binding', () => {
  const { errors: found, fill: shown, bound } = check(BOUND);
  assert.deepEqual(found, []);
  assert.deepEqual(shown.data.rows[0].data.cells[1].data, { value: '18.00', label: 'Cost for 30 loans',
    difference: '12.00 less', difference_label: 'Compared with Plan A' });
  assert.equal(shown.data.pick, 'Plan B');
  assert.deepEqual([...bound.keys()], ['data.rows[0].data.cells[1].data.value', 'data.rows[0].data.cells[1].data.difference',
    'data.pick', 'data.pick_reason']);
  assert.deepEqual(errors(shown), []);
});

test('a literal from a model in a field that takes only a binding is refused', () => {
  const literal = comparison({ pick: 'Plan B', pick_reason: 'Cheapest',
    rows: [boundRow(cell({ value: '18.00', difference: '12.00 less' }))] });
  const only = 'this field takes only a value that the page bound, as { "bind": "<name>" }';
  assert.deepEqual(check(literal).errors, [
    `data.rows[0].data.cells[1].data.value: ${only}`,
    `data.rows[0].data.cells[1].data.difference: ${only}`,
    `data.pick: ${only}`,
    `data.pick_reason: ${only}`,
  ]);
});

test('a binding under the label of a different row is refused', () => {
  const moved = comparison({ pick: { bind: 'b_pick' }, pick_reason: { bind: 'b_reason' },
    rows: [row('Yearly fee', [cell({ missing: 'Not checked' }), cell({ value: { bind: 'b_cost' } }), cell({ missing: 'Not checked' })])] });
  const { errors: found, fill: shown } = check(moved);
  assert.deepEqual(found, []);
  assert.deepEqual(errors(shown), ['data.rows[0].data.cells[1].data.label: must be the label of the row, or absent']);
});
