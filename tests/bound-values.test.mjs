import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fill } from '../src/kit.js';
import { CONTRACTS } from '../src/render/registry.js';
import { fillErrors } from '../src/render/validate.js';
import { MODEL_TEXT_LABEL, boundOf, resolveBindings, valuesOf } from '../src/render/bind.js';
import { citationErrors, safeLocator } from '../src/render/locator.js';

// The synthetic loan page of the issue: two checked values with the same subject and two meanings.
const SCHEDULE = { source: 'Fee schedule', locator: 'https://example.org/fees#late' };
const PAGE = {
  fee_before_waiver: { value: '120.00', label: 'Fee before waiver', unit: 'EUR', subject: 'loan L-1',
    citation: SCHEDULE, meaning: 'fee-before-waiver' },
  amount_due: { value: '80.00', label: 'Amount due', unit: 'EUR', subject: 'loan L-1', citation: SCHEDULE,
    meaning: 'amount-due' },
};
const values = valuesOf(PAGE, 'surface: values');
const region = boundOf({ 'fact.value': ['amount-due'] }, CONTRACTS, ['card', 'fact'], 'regions[0].bound');
const fact = (data) => fill('fact', data);
const card = (facts, more = {}) => fill('card', { title: 'Loan L-1', facts, ...more });
const check = (item, context = { values, bound: region }, path = '') => resolveBindings(item, CONTRACTS, context, path);

test('a bound fact passes, and the kit shows the full binding', () => {
  const { errors, fill: shown, bound } = check(card([fact({ value: { bind: 'amount_due' } })]));
  assert.deepEqual(errors, []);
  assert.deepEqual(shown.data.facts[0].data, { value: '80.00', label: 'Amount due' });
  assert.deepEqual([...bound.keys()], ['data.facts[0].data.value']);
  assert.equal(bound.get('data.facts[0].data.value').unit, 'EUR');
  assert.deepEqual(fillErrors({ ...shown, slots: { authorship: { type: 'agent', id: 'loan-helper' } } }, CONTRACTS), []);
});

test('an equal label beside a binding passes', () => {
  assert.deepEqual(check(card([fact({ label: 'Amount due', value: { bind: 'amount_due' } })])).errors, []);
});

test('a binding with a different meaning and a different label is refused', () => {
  assert.deepEqual(check(card([fact({ label: 'Amount due', value: { bind: 'fee_before_waiver' } })]), undefined, 'items[0]').errors, [
    'items[0].data.facts[0].data.value: the field accepts amount-due here, not fee-before-waiver',
    'items[0].data.facts[0].data.label: must be the label of the binding fee_before_waiver, or absent',
  ]);
});

test('a literal in a field that takes only a bound value is refused', () => {
  assert.deepEqual(check(card([fact({ label: 'Amount due', value: '80.00' })])).errors,
    ['data.facts[0].data.value: this field takes only a value that the page bound, as { "bind": "<name>" }']);
});

test('model text in a card summary beside a bound fact passes', () => {
  const { errors, fill: shown } = check(card([fact({ value: { bind: 'amount_due' } })], { summary: 'The waiver applies.' }));
  assert.deepEqual(errors, []);
  assert.equal(shown.data.summary, 'The waiver applies.');
  assert.equal(MODEL_TEXT_LABEL, 'Model text');
});

test('an unknown binding, an extra key, a field with no bind and a field with no meaning are refused', () => {
  assert.deepEqual(check(card([fact({ value: { bind: 'amount_paid' } })])).errors,
    ['data.facts[0].data.value: no value has the binding name amount_paid']);
  assert.deepEqual(check(card([fact({ value: { bind: 'amount_due', value: '1.00' } })])).errors,
    ['data.facts[0].data.value.value: unknown key']);
  assert.deepEqual(check(card([], { title: { bind: 'amount_due' } })).errors,
    ['data.title: this field does not take a bound value']);
  assert.deepEqual(check(card([fact({ value: { bind: 'amount_due' } })]), { values, bound: new Map() }).errors,
    ['data.facts[0].data.value: the field accepts no bound meaning here']);
  assert.deepEqual(check(card([fact({ value: { bind: 'amount_due' } })]), null).errors,
    ['data.facts[0].data.value: no value has the binding name amount_due']);
});

test('a fill with no binding and no bound field keeps its 1.2 behavior', () => {
  const plain = card([fact({ label: 'Step 1', value: 'Find the loan in your account.' })]);
  const { errors, fill: shown, bound } = check(plain, null);
  assert.deepEqual(errors, []);
  assert.deepEqual(shown, plain);
  assert.equal(bound.size, 0);
  assert.deepEqual(check(plain, { values, bound: new Map() }).errors, []);
});

test('two bindings with the same meaning keep their subjects, and the kit shows the subject of the chosen one', () => {
  const two = valuesOf({
    due_l1: { value: '80.00', label: 'Amount due', unit: 'EUR', subject: 'loan L-1', meaning: 'amount-due' },
    due_l2: { value: '15.00', label: 'Amount due', unit: 'EUR', subject: 'loan L-2', meaning: 'amount-due' },
  }, 'values');
  const { errors, bound } = check(card([fact({ value: { bind: 'due_l2' } })]), { values: two, bound: region });
  assert.deepEqual(errors, []);
  assert.equal(bound.get('data.facts[0].data.value').subject, 'loan L-2');
});

test('the copy of the bound values is frozen, and a later change of the page object changes nothing', () => {
  const page = structuredClone(PAGE);
  const copy = valuesOf(page, 'values');
  page.amount_due.value = '0.00';
  page.amount_due.citation.locator = 'https://example.org/other';
  assert.equal(copy.amount_due.value, '80.00');
  assert.equal(copy.amount_due.citation.locator, SCHEDULE.locator);
  assert.ok(Object.isFrozen(copy) && Object.isFrozen(copy.amount_due) && Object.isFrozen(copy.amount_due.citation));
});

test('a binding that is not valid causes a TypeError', () => {
  const bad = (binding, name = 'amount_due') => () => valuesOf({ [name]: binding }, 'surface: values');
  const good = PAGE.amount_due;
  assert.throws(bad(good, 'Amount'), /values\.Amount: the name must be a lowercase name/);
  assert.throws(bad({ ...good, label: undefined }), /values\.amount_due\.label: must be text/);
  assert.throws(bad({ value: '1', label: 'A' }), /values\.amount_due\.meaning: a required field is missing/);
  assert.throws(bad({ ...good, meaning: 'Amount due' }), /values\.amount_due\.meaning: must be a lowercase name/);
  assert.throws(bad({ ...good, value: 'x'.repeat(201) }), /values\.amount_due\.value: must be text of 1 to 200/);
  assert.throws(bad({ ...good, style: 'color: red' }), /values\.amount_due\.style: unknown key/);
  assert.throws(() => valuesOf({ amount_due: { ...good, read: () => 1 } }, 'values'), /values: must be data/);
});

test('a citation that the provenance check refuses causes a TypeError', () => {
  for (const locator of ['http://example.org/fees', 'https://reader@example.org/fees', 'javascript:alert(1)', 'https://']) {
    assert.throws(() => valuesOf({ amount_due: { ...PAGE.amount_due, citation: { source: 'Fees', locator } } }, 'values'),
      TypeError, locator);
  }
});

test('the binding check and the card provenance accept the same citations', () => {
  const locators = ['https://example.org/fees', 'https://xn--bcher-kva.example/a', 'http://example.org/fees',
    'https://reader@example.org/fees', 'https://example.org/a b', 'ftp://example.org/fees'];
  for (const locator of locators) {
    const citation = { source: 'Fees', locator };
    const slot = fillErrors(fill('card', { title: 'Loan' }, { slots: { authorship: { type: 'agent', id: 'a' }, citation } }), CONTRACTS);
    const accepted = slot.length === 0 && safeLocator(locator) !== null;
    assert.equal(citationErrors(citation, 'citation').length === 0, accepted, locator);
  }
});

test('a bound field map that is not valid causes a TypeError', () => {
  const bad = (bound, allow = ['card', 'fact']) => () => boundOf(bound, CONTRACTS, allow, 'regions[0].bound');
  assert.throws(bad({ 'fact.label': ['amount-due'] }), /the field label of fact does not take a bound value/);
  assert.throws(bad({ 'fact.value': ['amount-due'] }, ['card']), /the region does not permit fact/);
  assert.throws(bad({ fact: ['amount-due'] }), /must name a component and its field/);
  assert.throws(bad({ 'fact.value': [] }), /must be a list of 1 to 20 different lowercase names/);
  assert.throws(bad({ 'fact.value': ['amount-due', 'amount-due'] }), /must be a list of 1 to 20/);
  assert.throws(bad([]), /regions\[0\]\.bound: must be an object/);
});
