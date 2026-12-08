import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkFill, correction, fill, validateArrange, validateComposition, validateFill } from '../src/kit.js';
import { CONTRACTS } from '../src/render/registry.js';
import { fillErrors, schemaErrors } from '../src/render/validate.js';
import { MODEL_TEXT_LABEL, boundOf, resolveBindings, valuesOf } from '../src/render/bind.js';
import { errorTexts } from '../src/render/diagnostics.js';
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
const region = boundOf({ 'fact.value': ['amount-due'] }, CONTRACTS, 'regions[0].bound');
const fact = (data) => fill('fact', data);
const card = (facts, more = {}) => fill('card', { title: 'Loan L-1', facts, ...more });
const check = (item, context = { values, bound: region }, path = '') => {
  const result = resolveBindings(item, CONTRACTS, context, path);
  return { ...result, errors: errorTexts(result.errors) };
};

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
  assert.deepEqual(check(card([fact({ value: { bind: 'amount_due' } })]), { values, bound: {} }).errors,
    ['data.facts[0].data.value: the field accepts no bound meaning here']);
  assert.deepEqual(check(card([fact({ value: { bind: 'amount_due' } })]), {}).errors,
    ['data.facts[0].data.value: no value has the binding name amount_due']);
});

test('a fill with no binding and no bound field keeps its 1.2 behavior', () => {
  const plain = card([fact({ label: 'Step 1', value: 'Find the loan in your account.' })]);
  const { errors, fill: shown, bound } = check(plain, {});
  assert.deepEqual(errors, []);
  assert.deepEqual(shown, plain);
  assert.equal(bound.size, 0);
  assert.deepEqual(check(plain, { values, bound: {} }).errors, []);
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
  const bad = (bound) => () => boundOf(bound, CONTRACTS, 'regions[0].bound');
  assert.throws(bad({ 'fact.label': ['amount-due'] }), /the field label of fact does not take a bound value/);
  assert.throws(bad({ fact: ['amount-due'] }), /must name a component and its field/);
  assert.throws(bad({ 'fact.value': [] }), /must be a list of 1 to 20 different lowercase names/);
  assert.throws(bad({ 'fact.value': ['amount-due', 'amount-due'] }), /must be a list of 1 to 20/);
  assert.throws(bad([]), /regions\[0\]\.bound: must be an object/);
});

const AUTHOR = { slots: { authorship: { type: 'agent', id: 'loan-helper' } } };
const OPTIONS = { values: PAGE, bound: { 'fact.value': ['amount-due'] } };
const outer = (facts, more) => ({ ...card(facts, more), ...AUTHOR });

test('validateFill, checkFill and validateComposition read the bound values, and refuse a bind object with no values', () => {
  const bound = outer([fact({ value: { bind: 'amount_due' } })]);
  assert.deepEqual(validateFill(bound, OPTIONS), []);
  assert.deepEqual(validateComposition(bound, { ...OPTIONS, width: 'narrow' }), []);
  assert.deepEqual(validateFill(bound), ['data.facts[0].data.label: a required field is missing', 'data.facts[0].data.value: must be a string']);
  assert.deepEqual(checkFill(outer([fact({ label: 'Amount due', value: '80.00' })]), OPTIONS).map(({ path, code }) => [path, code]),
    [['data.facts[0].data.value', 'model-text-not-allowed']]);
  assert.deepEqual(validateFill(outer([fact({ value: { bind: 'amount_due' } })], { color: 'red' }), OPTIONS),
    ['data.color: the contract does not declare this field']);
});

test('the correction gives the names of the bindings that fit, and never a value or a name from the fill', () => {
  const text = correction(checkFill(outer([fact({ label: 'Fee', value: { bind: 'amount_paid' } }), fact({ label: 'Amount due', value: '79.99' }),
    fact({ label: 'Fee', value: { bind: 'fee_before_waiver' } })]), OPTIONS));
  const give = 'Give { "bind": "<name>" } with the name amount_due.';
  assert.deepEqual(text.split('\n'), [
    `data.facts[0].data.value (unknown-binding): ${give}`,
    `data.facts[1].data.value (model-text-not-allowed): ${give}`,
    `data.facts[2].data.value (meaning-mismatch): ${give}`,
    'data.facts[2].data.label (label-mismatch): Remove the label. The kit shows the label of the bound value.',
  ]);
});

test('a declaration or a check with bound values that are not valid causes a TypeError', () => {
  const declare = (region, more) => () => validateArrange({ arrange: 'a', items: [] },
    { regions: [{ name: 'a', allow: ['card'], max: 1, ...region }], ...more });
  assert.doesNotThrow(declare({ bound: OPTIONS.bound }, { values: PAGE }));
  assert.throws(declare({ bound: OPTIONS.bound }), /^TypeError: surface: regions\[0\]\.bound: values is necessary with bound$/);
  assert.throws(declare({ bound: { 'fact.label': ['amount-due'] } }, { values: PAGE }), /regions\[0\]\.bound\.fact\.label: the field label of fact/);
  assert.throws(declare({}, { values: { due: { value: '1' } } }), /^TypeError: surface: values: values\.due\.label/);
  assert.throws(() => validateFill(outer([]), { bound: OPTIONS.bound }), /values is necessary with bound/);
  assert.throws(() => validateFill(outer([]), { values: null }), TypeError);
});

test('a value that does not fit a field of its meaning causes a TypeError, because a model could not correct it', () => {
  const long = { amount_due: { ...PAGE.amount_due, label: 'A'.repeat(41) } };
  assert.throws(() => validateFill(outer([]), { ...OPTIONS, values: long }), /values\.amount_due\.label: must fit fact\.label/);
  assert.doesNotThrow(() => validateFill(outer([]), { values: long }));
});

test('a nested fill that is too deep or very large gives errors and does not throw', () => {
  let deep = fact({ value: { bind: 'amount_due' } });
  for (let index = 0; index < 20000; index += 1) deep = card([deep]);
  assert.deepEqual(validateFill({ ...deep, ...AUTHOR }, OPTIONS), ['data.facts[0].component: must be fact']);
  const many = Array.from({ length: 50000 }, () => fact({ value: { bind: 'other' } }));
  assert.match(validateFill(outer(many), OPTIONS).join(), /^data\.facts: more than \d+ items$/);
});

test('each conformance case of the bound values passes the arrange schema, because a bind object is data', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const schema = read('../docs/contracts/arrange-v1.schema.json');
  for (const { name, arrange } of read('../conformance/v1/arrange/bound-values.json').cases) {
    assert.deepEqual(schemaErrors(arrange, schema, schema, '', '(arrange)'), [], name);
  }
});
