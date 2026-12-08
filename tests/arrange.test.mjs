import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fill, surface, validateArrange, validateComposition } from '../src/kit.js';
import { arrangeErrors } from '../src/render/arrange.js';
import { schemaErrors } from '../src/render/validate.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const SCHEMA = read('../docs/contracts/arrange-v1.schema.json');
const CASES = read('../conformance/v1/arrange/arranges.json');
const DESK = {
  regions: [{ name: 'answer', allow: ['card', 'table', 'editable-form'], max: 2 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', title: 'Renew the due loans',
    editable: { note: 'Note' } } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
};
const card = (title) => fill('card', { title, facts: [fill('fact', { label: 'Due', value: '3' })] });
const form = (label = 'Renew the due loans') => ({ ...fill('editable-form', { title: 'Renew the due loans',
  submit_label: label, fields: [fill('field', { name: 'note', label: 'Note', value: '' })] }), action: 'renew-due' });

test('a valid arrange fill gives no error, and the page actor fills each authorship slot', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card('Loans due'), card('Late loans')] }, DESK), []);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card('Loans due'), form()] }, DESK), []);
});

test('the check refuses a component that the region does not permit, too many items and an unknown region', () => {
  const badge = fill('badge', { text: 'Open', tone: 'success' });
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [badge] }, DESK),
    ['items[0].component: the region answer does not permit badge']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card('a'), card('b'), card('c')] }, DESK),
    ['items: must be a list of 1 to 2 fills']);
  assert.deepEqual(validateArrange({ arrange: 'sidebar', items: [card('a')] }, DESK),
    ['arrange: no region has the name sidebar']);
});

test('an error text does not show the items of a list that is in the place of a name', () => {
  assert.deepEqual(validateArrange({ arrange: ['answer', 'sidebar'], items: [card('a')] }, DESK),
    ['arrange: no region has the name [object Array]']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [{ ...form(), action: ['renew-due'] }] }, DESK),
    ['items[0].action: the page bound no action with the id [object Array]']);
});

test('one item that is not valid refuses the full fill', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card('a'), fill('card', {})] }, DESK),
    ['items[1].data.title: a required field is missing']);
});

test('a fill gives no script, no actor and no tool', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card('a')], script: 'run()' }, DESK), ['script: unknown key']);
  assert.deepEqual(validateArrange({ arrange: 'answer',
    items: [{ ...card('Loans'), slots: { authorship: { type: 'human', id: 'member-1' } } }] }, DESK),
  ['items[0].slots.authorship: the page gives the actor, so a fill cannot set it']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [{ ...form(), action: 'loans.renew' }] }, DESK),
    ['items[0].action: the page bound no action with the id loans.renew']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [form('Renew all loans')] }, DESK),
    ['items[0].data.submit_label: must be equal to the label of the bound action renew-due']);
});

test('a region cannot permit a component with no model content', () => {
  for (const name of ['steps', 'badge', 'empty-state']) {
    assert.throws(() => validateArrange({}, { regions: [{ name: 'answer', allow: ['card', name], max: 2 }] }),
      new RegExp(`regions\\[0\\]\\.allow\\[1\\]: ${name} has no model content, so a model cannot arrange it`));
  }
});

test('a region can permit an action button only when its binding fixes each visible text', () => {
  const desk = { regions: [{ name: 'answer', allow: ['card', 'action-button'], max: 2 }],
    actions: { call: { tool: 'desk.call', label: 'Call the desk' },
      renew: { tool: 'loans.renew', label: 'Renew', description: 'Renew each loan that is due this week.' } } };
  const button = (data, action) => ({ ...fill('action-button', data), action });
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [button({ label: 'Call the desk' }, 'call')] }, desk), []);
  assert.deepEqual(validateArrange({ arrange: 'answer',
    items: [button({ label: 'Renew', description: 'Renew each loan that is due this week.' }, 'renew')] }, desk), []);
  assert.deepEqual(validateArrange({ arrange: 'answer',
    items: [button({ label: 'Call the desk', description: 'Your loans are paid.' }, 'call')] }, desk),
  ['items[0].data.description: must be equal to the description of the bound action call']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [button({ label: 'Renew' }, 'renew')] }, desk),
    ['items[0].data.description: must be equal to the description of the bound action renew']);
});

test('a fill cannot name one bound action on two items', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [form(), form()] }, DESK),
    ['items[1].action: the fill names the action renew-due two times']);
  const other = { ...form(), ...fill('editable-form', { title: 'Renew the due loans', submit_label: 'Renew the due loans',
    fields: [fill('field', { name: 'note', label: 'Note', value: 'Due this week' })] }), action: 'renew-due' };
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [form(), other] }, DESK),
    ['items[1].action: the fill names the action renew-due two times']);
});

test('a fill cannot name one operation on two items with two action ids', () => {
  const desk = { ...DESK, actions: { ...DESK.actions, 'renew-all': { ...DESK.actions['renew-due'] } } };
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [form(), { ...form(), action: 'renew-all' }] }, desk),
    ['items[1].action: the action renew-all has the tool and the arguments of the action renew-due']);
  const other = { ...desk, actions: { ...desk.actions, 'renew-all': { ...DESK.actions['renew-due'], arguments: { due: 'all' } } } };
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [form(), { ...form(), action: 'renew-all' }] }, other), []);
});

test('an item uses only a binding whose keys its component uses', () => {
  const grid = { tool: 'budget.set_cell', title: 'Synthetic budget', rows: { rent: 'Rent' },
    columns: { jan: { label: 'January', type: 'number' } } };
  const upload = { tool: 'loans.attach_note', label: 'Attach a note', accept: ['.txt'], max_size: 10000, max_files: 1 };
  const desk = { regions: [{ name: 'answer', allow: ['action-button', 'editable-form', 'upload', 'data-grid'], max: 2 }],
    actions: { ...DESK.actions, upload, grid }, actor: DESK.actor };
  const button = (label, action) => ({ ...fill('action-button', { label }), action });
  const check = (...items) => validateArrange({ arrange: 'answer', items }, desk);
  assert.deepEqual(check(button('Renew the due loans', 'renew-due')),
    ['items[0].action: action-button does not use the key title of the binding of the action renew-due']);
  assert.deepEqual(check(button('Attach a note', 'upload')),
    ['items[0].action: action-button does not use the key accept of the binding of the action upload']);
  assert.deepEqual(check(button('Renew the due loans', 'grid')),
    ['items[0].action: action-button does not use the key title of the binding of the action grid']);
  assert.deepEqual(check(form(), { ...fill('upload', { label: 'Attach a note' }), action: 'upload' }), []);
  const table = { ...fill('data-grid', { label: 'Synthetic budget',
    columns: [fill('data-grid-column', { key: 'jan', label: 'January', type: 'number' })],
    rows: [fill('data-grid-row', { key: 'rent', label: 'Rent', cells: [fill('number-cell', { value: 900 })] })] }), action: 'grid' };
  assert.deepEqual(check(table), []);
  assert.deepEqual(check({ ...table, action: 'upload' }),
    ['items[0].action: data-grid does not use the key label of the binding of the action upload']);
});

test('a data grid with a bound source is read-only, so it needs no action and takes none', () => {
  const desk = { regions: [{ name: 'answer', allow: ['data-grid'], max: 1 }], actions: { ...DESK.actions }, actor: DESK.actor };
  const grid = fill('data-grid', { label: 'Overdue loans',
    columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })],
    source: { source: 'loans', columns: ['title'] } });
  const check = (item) => validateArrange({ arrange: 'answer', items: [item] }, desk);
  assert.deepEqual(check(grid), []);
  assert.deepEqual(check({ ...grid, action: 'renew-due' }),
    ['items[0].action: a data-grid with a source does not take an action']);
});

test('an invalid declaration causes a TypeError', () => {
  assert.throws(() => validateArrange({ arrange: 'answer', items: [card('a')] }, { regions: [] }),
    /surface: regions: must be a list of 1 to 20 regions/);
  assert.throws(() => validateArrange({}, { regions: [{ name: 'answer', allow: ['no-such-part'], max: 1 }] }),
    /regions\[0\]\.allow\[0\]: no contract has the name no-such-part/);
  assert.throws(() => validateArrange({}, { ...DESK, actions: { renew: { tool: 'loans.renew', label: '' } } }),
    /actions\.renew: the label must be a text of 1 to 80 characters/);
  assert.throws(() => validateArrange({}, { ...DESK, actor: { type: 'robot', id: 'x' } }), /surface: actor: /);
  assert.throws(() => surface(null, DESK), /surface: root must be an element/);
});

test('the check does not change its arguments', () => {
  const value = { arrange: 'answer', items: [card('Loans due')] };
  const before = JSON.stringify(value);
  validateArrange(value, DESK);
  assert.equal(JSON.stringify(value), before);
});

test('each conformance case agrees with the kit, and the schema accepts each valid case', () => {
  for (const item of CASES.cases) {
    assert.deepEqual(arrangeErrors(item.arrange, CASES.surface, CASES.catalog), item.errors, item.name);
    if (!item.errors.length) assert.deepEqual(schemaErrors(item.arrange, SCHEMA, SCHEMA, '', '(arrange)'), [], item.name);
  }
  assert.notDeepEqual(schemaErrors({ arrange: 'answer', items: [] }, SCHEMA, SCHEMA, '', '(arrange)'), []);
});

test('the composition rules apply to an arrange fill', () => {
  const desk = { regions: [{ name: 'answer', allow: ['card', 'action-button'], max: 2 },
    { name: 'list', allow: ['table'], max: 1, width: 'narrow' }],
    actions: { call: { tool: 'desk.call', label: 'Call the desk' }, renew: { tool: 'loans.renew', label: 'Renew' },
    },
    actor: { type: 'agent', id: 'desk-helper' } };
  const button = (label, action, more = {}) => ({ ...fill('action-button', { label, ...more }), action });
  // An action button declares no emphasis, so the rule one-primary does not count it.
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [button('Renew', 'renew'), button('Call the desk', 'call')] }, desk), []);
  // A narrow region shows three columns at most. A region with no width has no limit.
  const table = (columns) => fill('table', { label: 'Loans', columns, rows: [] });
  assert.deepEqual(validateArrange({ arrange: 'list', items: [table(['Title', 'Due', 'Fee'])] }, desk), []);
  assert.deepEqual(validateArrange({ arrange: 'list', items: [table(['Title', 'Due', 'Fee', 'Shelf'])] }, desk),
    ['items[0].data.columns: a narrow region shows 3 columns at most (rule grid-columns)']);
  assert.throws(() => validateArrange({ arrange: 'list', items: [] },
    { regions: [{ name: 'list', allow: ['table'], max: 1, width: '40rem' }] }),
  /regions\[0\]\.width: must be narrow, medium or wide/);
});

test('validateComposition gives the fill errors first and then the rule errors', () => {
  const section = (lines) => ({ ...fill('form-section', { title: 'Fees', lines }),
    slots: { authorship: { type: 'agent', id: 'desk-helper' } } });
  assert.deepEqual(validateComposition(section([])), ['data.lines: a section has one line or more (rule empty-section)']);
  assert.deepEqual(validateComposition({ component: 'form-section', version: '1.0.0', data: {} }).length > 0, true);
  const table = { ...fill('table', { label: 'Loans', columns: ['Title', 'Due', 'Fee', 'Shelf'], rows: [] }),
    slots: { authorship: { type: 'agent', id: 'desk-helper' } } };
  assert.deepEqual(validateComposition(table), []);
  assert.deepEqual(validateComposition(table, { width: 'narrow' }),
    ['data.columns: a narrow region shows 3 columns at most (rule grid-columns)']);
  assert.throws(() => validateComposition(table, { width: 'small' }), TypeError);
});
