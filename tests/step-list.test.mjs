// The checks of the declaration of a step list (mohanraj00/mugham#350). The expected errors come from catalog/README.md,
// "Step list". The browser checks in tests/browser/step-list.js cover the element.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fill } from '../src/kit.js';
import { CONTRACTS } from '../src/render/registry.js';
import { fillErrors } from '../src/render/validate.js';

globalThis.HTMLElement = class {};
globalThis.CSSStyleSheet = class { replaceSync() {} };
const { declarationErrors, isDue, stepListErrors, STEP_STATES } = await import('../src/components/step-list.js');

const STEPS = JSON.parse(readFileSync(new URL('../examples/tables/next-steps.json', import.meta.url), 'utf8'));
const declaration = (steps = STEPS.steps, more = {}) => ({ empty: STEPS.empty, steps, ...more });
const step = (more = {}) => ({ id: 'members', title: 'Give the number of members', state: 'to_do', ...more });
const AUTHOR = { authorship: { type: 'system', id: 'library-desk' } };
const list = (steps) => ({ ...fill('step-list', { label: 'Next steps', steps }), slots: AUTHOR });

test('the declaration of the example and an empty declaration pass', () => {
  assert.deepEqual(declarationErrors(declaration()), []);
  assert.deepEqual(declarationErrors(declaration([])), []);
  assert.deepEqual(STEP_STATES, ['to_do', 'in_progress', 'late', 'done', 'skipped']);
});

test('a declaration needs the empty text and a list of steps, and has no other key', () => {
  assert.deepEqual(declarationErrors(null), ['the declaration must be an object']);
  assert.deepEqual(declarationErrors({ steps: [] }), ['empty: must be a text of 1 to 200 characters']);
  assert.deepEqual(declarationErrors({ empty: 'None.' }), ['steps: must be a list']);
  assert.deepEqual(declarationErrors(declaration([], { order: 'score' })), ['order: is not a key of a declaration']);
  assert.deepEqual(declarationErrors(declaration(Array.from({ length: 51 }, (_, index) => step({ id: `s${index}` })))), ['steps: more than 50 items']);
});

test('each step needs an ID, a title and a known state, and an ID is unique', () => {
  assert.deepEqual(declarationErrors(declaration([step({ id: '' })])),
    ['steps[0].id: must be 1 to 64 letters, digits, ".", "_" or "-" that start with a letter or a digit']);
  assert.deepEqual(declarationErrors(declaration([step({ id: '-members' })])),
    ['steps[0].id: must be 1 to 64 letters, digits, ".", "_" or "-" that start with a letter or a digit']);
  assert.deepEqual(declarationErrors(declaration([step(), step()])), ['steps[1].id: is not unique']);
  assert.deepEqual(declarationErrors(declaration([step({ title: undefined })])), ['steps[0].title: must be a text of 1 to 120 characters']);
  assert.deepEqual(declarationErrors(declaration([step({ state: 'open' })])),
    ['steps[0].state: must be one of to_do, in_progress, late, done, skipped']);
  assert.deepEqual(declarationErrors(declaration([step({ score: 3 })])), ['steps[0].score: is not a key of a step']);
});

test('a reason, an actor and a due date have limits, and a late step needs a due date', () => {
  assert.deepEqual(declarationErrors(declaration([step({ reason: 'x'.repeat(201) })])), ['steps[0].reason: must be a text of 1 to 200 characters']);
  assert.deepEqual(declarationErrors(declaration([step({ actor: '' })])), ['steps[0].actor: must be a text of 1 to 80 characters']);
  assert.deepEqual(declarationErrors(declaration([step({ state: 'late' })])), ['steps[0].state: a late step needs a due date']);
  assert.deepEqual(declarationErrors(declaration([step({ state: 'late', due: '2028-05-12' })])), []);
});

test('a due date is a date, or a date and a time with a time zone', () => {
  for (const due of ['2028-05-12', '2028-02-29', '2028-05-12T17:00+02:00', '2028-05-12T17:00:00Z', '2028-05-12T17:00:00.500-05:30']) {
    assert.equal(isDue(due), true, due);
  }
  // A time with no zone depends on the device, so it is refused. A day that does not exist is refused.
  for (const due of ['2028-05-12T17:00', '2027-02-29', '2028-13-01', '12 May 2028', '2028-05-12T24:00Z', 20280512]) {
    assert.equal(isDue(due), false, String(due));
  }
  assert.deepEqual(declarationErrors(declaration([step({ due: '2028-05-12T17:00' })])),
    ['steps[0].due: must be a date, or a date and a time with a time zone']);
});

test('an action is an action button binding with a label', () => {
  assert.deepEqual(declarationErrors(declaration([step({ action: { tool: 'club.give_members', label: 'Open the form' } })])), []);
  assert.deepEqual(declarationErrors(declaration([step({ action: { tool: 'club.give_members' } })])), ['steps[0].action: the label is necessary']);
  assert.deepEqual(declarationErrors(declaration([step({ action: { tool: 'club give', label: 'Open' } })])),
    ['steps[0].action: the tool name is not valid']);
  assert.deepEqual(declarationErrors(declaration([step({ action: { tool: 'club.give_members', label: 'Open', editable: {} } })])),
    ['steps[0].action: editable is not a key of an action button binding']);
});

test('a fill gives only a label and step IDs, and an empty list is valid', () => {
  assert.deepEqual(fillErrors(list(['members', 'rules']), CONTRACTS), []);
  assert.deepEqual(fillErrors(list([]), CONTRACTS), []);
  assert.deepEqual(fillErrors(list(['members', 'members']), CONTRACTS), ['data.steps: the items are not unique']);
  // A model cannot add a step, a date or an action: a fill has no key for them.
  assert.equal(fillErrors(list([{ id: 'fee', title: 'Pay a new fee', due: '2028-05-01' }]), CONTRACTS).length, 1);
  assert.equal(fillErrors({ ...list(['members']), data: { label: 'Next steps', steps: ['members'], due: '2028-05-12' } }, CONTRACTS).length, 1);
});

test('the element refuses a step ID that the page did not declare, and a fill before a declaration', () => {
  const declared = declaration();
  assert.deepEqual(stepListErrors({ label: 'Next steps', steps: ['rules', 'members'] }, declared, true), []);
  assert.deepEqual(stepListErrors({ label: 'Next steps', steps: [] }, declared, true), []);
  assert.deepEqual(stepListErrors({ label: 'Next steps', steps: ['rules', 'fee'] }, declared, true),
    ['data.steps[1]: names no step that the page declared']);
  assert.deepEqual(stepListErrors({ label: 'Next steps', steps: ['members'] }, null, true), ['data.steps: the page declared no steps']);
  assert.deepEqual(stepListErrors({ label: 'Next steps', steps: ['members'] }, declared, false),
    ['data.steps: a step has an action, but the page did not define mu-action-button']);
  assert.deepEqual(stepListErrors({ label: 'Next steps', steps: ['x'] }, declaration([step({ id: 'x' })]), false), []);
});
