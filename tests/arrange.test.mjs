import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fill, surface, validateArrange } from '../src/kit.js';
import { arrangeErrors } from '../src/render/arrange.js';
import { schemaErrors } from '../src/render/validate.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const SCHEMA = read('../docs/contracts/arrange-v1.schema.json');
const CASES = read('../conformance/v1/arrange/arranges.json');
const DESK = {
  regions: [{ name: 'answer', allow: ['card', 'table', 'steps', 'action-button'], max: 2 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans' } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
};
const card = (title) => fill('card', { title, facts: [fill('fact', { label: 'Due', value: '3' })] });
const steps = fill('steps', { label: 'Renew a loan', labels: ['Find the loan', 'Select Renew'], current: 0 });

test('a valid arrange fill gives no error, and the page actor fills each authorship slot', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card('Loans due'), steps] }, DESK), []);
  assert.deepEqual(validateArrange({ arrange: 'answer',
    items: [{ ...fill('action-button', { label: 'Renew the due loans' }), action: 'renew-due' }] }, DESK), []);
});

test('the check refuses a component that the region does not permit, too many items and an unknown region', () => {
  const badge = fill('badge', { text: 'Open', tone: 'success' });
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [badge] }, DESK),
    ['items[0].component: the region answer does not permit badge']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [steps, steps, steps] }, DESK),
    ['items: must be a list of 1 to 2 fills']);
  assert.deepEqual(validateArrange({ arrange: 'sidebar', items: [steps] }, DESK),
    ['arrange: no region has the name sidebar']);
});

test('one item that is not valid refuses the full fill', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [steps, fill('card', {})] }, DESK),
    ['items[1].data.title: a required field is missing']);
});

test('a fill gives no script, no actor and no tool', () => {
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [steps], script: 'run()' }, DESK), ['script: unknown key']);
  assert.deepEqual(validateArrange({ arrange: 'answer',
    items: [{ ...card('Loans'), slots: { authorship: { type: 'human', id: 'member-1' } } }] }, DESK),
  ['items[0].slots.authorship: the page gives the actor, so a fill cannot set it']);
  assert.deepEqual(validateArrange({ arrange: 'answer',
    items: [{ ...fill('action-button', { label: 'Renew the due loans' }), action: 'loans.renew' }] }, DESK),
  ['items[0].action: the page bound no action with the id loans.renew']);
});

test('an invalid declaration causes a TypeError', () => {
  assert.throws(() => validateArrange({ arrange: 'answer', items: [steps] }, { regions: [] }),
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
