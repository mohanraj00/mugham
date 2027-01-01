// The model brief and the schemas with bound values (mohanraj00/mugham#271). The expected texts of the library page are
// hand-written from the issue. tests/brief-catalog.txt has the brief of each catalog component. After a change to a
// contract, write it again with MUGHAM_WRITE_BRIEF=1 and read the diff.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { brief, createKit, describe, fill, toolSchema, validateArrange, validateFill } from '../src/kit.js';
import { CATALOG } from '../src/render/catalog.js';
import { BRAND, register } from '../src/render/registry.js';
import { schemaErrors } from '../src/render/validate.js';

const ACTOR = { type: 'agent', id: 'desk-helper' };
// A model cannot fill a page-only component, so it has no brief (tests/disclosure.test.mjs).
const NAMES = Object.keys(CATALOG).filter((name) => !CATALOG[name].page_only);
const kit = createKit({ actor: ACTOR });
// The instance check of the kit treats format as an annotation, so the test removes it.
const accepts = (schema, value) => schemaErrors(value, JSON.parse(JSON.stringify(schema), (key, item) => (key === 'format' ? undefined : item))).length === 0;
const passes = (value, options) => validateFill(value, options).length === 0;

// A synthetic loan page. The two fees of the waiver have the same label field in a fact, but not the same meaning.
const values = {
  amount_due: { value: '80.00', label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject: 'loan L-1',
    citation: { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' } },
  fee_before_waiver: { value: '120.00', label: 'Fee before waiver', meaning: 'fee-before-waiver', unit: 'EUR', subject: 'loan L-1' },
};
const bound = { 'fact.value': ['amount-due'] };

const LIBRARY_BRIEF = `Give a fill as JSON: { "component", "version", "data", "slots" }. Use only the components, the versions and the fields below.
A part is a fill with no slots. Use it only in a field that names it. Give plain text, with no markup.

card 1.1.0
A labeled card with a title, optional details and an optional collapse control. Each fact label and its value align on the baseline. In a thread, the card uses a subtle surface. If the author is the message actor, the visible line is shorter and a screen reader reads the full author.
- title: required, text, 1 to 120 characters
- summary: optional, text, at most 1000 characters
- date: optional, date as YYYY-MM-DD
- date_label: optional, text, at most 40 characters
- facts: optional, list of fills of fact, at most 6 items
- collapsible (Collapse control): optional, true or false
- collapsed (Start collapsed): optional, true or false
- status: optional, text, at most 120 characters
- collapsed_summary: optional, text, at most 200 characters
- follow_up (Follow-up action): optional, object { followUp: required, an id that the page gives; label: required, text, 1 to 80 characters }
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }
- slot citation: optional, object { source: required, text, 1 to 120 characters; locator: required, https address, at most 2000 characters }

action-button 1.0.0
A button that can ask for confirmation. A pending action can offer retry and cancel. The icon and display must match the binding. The icon display shows the label on hover and focus. After a successful receipt, the button shows Done and uses a check in an icon display.
- label: required, text, 1 to 40 characters
- description: optional, text, at most 200 characters
- icon: optional, one of check, cross, edit, delete, send, retry
- display: optional, one of text, icon, both
The label must be exactly "Renew loan".

fact 1.0.0 (part)
A label and a value in a card.
- value: required, only a bound value, no text: { "bind": "amount_due" }

Bound values
- amount_due: "Amount due", meaning amount-due
`;

test('the brief of the library page has the selected components, their parts and the bound names', () => {
  const options = { labels: { 'action-button': 'Renew loan' }, values, bound };
  assert.equal(brief(['card', 'action-button'], options), LIBRARY_BRIEF);
  // The code of docs/guides/operations/brief-a-model.md.
  const instructions = brief(['card', 'action-button'], { labels: { 'action-button': 'Renew loan' }, values, bound });
  const tools = ['card', 'action-button'].map((name) => ({ name, schema: toolSchema(name, { values, bound }) }));
  assert.equal(instructions, LIBRARY_BRIEF);
  assert.deepEqual(tools.map(({ schema }) => schema.properties.component.const), ['card', 'action-button']);
  assert.equal(brief(['card', 'action-button'], options), brief(['card', 'action-button'], structuredClone(options)));
});

// The sections of a brief: the rules, then one text for each component.
const sections = (text) => {
  const [rules, ...rest] = text.trimEnd().split('\n\n');
  return { rules, parts: new Map(rest.map((part) => [part.slice(0, part.indexOf(' ')), part])) };
};
// The stored copy shows each change of the text in a review. The code writes it, so it is not an expected result. The
// literal texts in this file and the fills that the tests make from the text are the expected results.
const STORED = new URL('brief-catalog.txt', import.meta.url);
if (process.env.MUGHAM_WRITE_BRIEF === '1') writeFileSync(STORED, brief(NAMES));
const stored = sections(readFileSync(STORED, 'utf8'));

test('the stored brief has each catalog component one time', () => {
  assert.deepEqual([...stored.parts.keys()], NAMES);
});
for (const name of NAMES) {
  test(`${name}: the brief is equal to the stored copy`, () => {
    const { rules, parts } = sections(brief([name]));
    assert.equal(rules, stored.rules);
    assert.equal(parts.get(name), stored.parts.get(name));
    // A part is a nested fill, so it has the mark and no slots.
    for (const [part, text] of [...parts].slice(1)) {
      const copy = stored.parts.get(part).split('\n').filter((line) => !line.startsWith('- slot '));
      copy[0] += ' (part)';
      assert.equal(text, copy.join('\n'), part);
    }
  });
}

// The components that a field of the contract accepts, at each depth.
const reach = (names) => {
  const all = new Set(names);
  for (const name of all) {
    const walk = (field) => {
      if (field.type === 'list') walk(field.items);
      if (field.type === 'record') Object.values(field.fields).forEach(walk);
      if (field.type !== 'component') return;
      for (const target of field.field ? NAMES.filter((each) => CATALOG[each].field) : field.names ?? [field.name]) all.add(target);
    };
    Object.values(CATALOG[name].data).forEach(walk);
  }
  return all;
};
test('a brief has no component outside the names and their parts', () => {
  for (const name of NAMES) {
    const found = [...sections(brief([name])).parts.keys()];
    assert.deepEqual(new Set(found), reach([name]), name);
    assert.equal(found.length, new Set(found).size);
  }
});
test('a field that accepts several components gives only the selected ones', () => {
  const text = brief(['editable-form', 'field', 'date-field']);
  assert.match(text, /^- fields: required, list of fills of date-field or field, at most 20 items$/m);
  assert.deepEqual([...sections(text).parts.keys()], ['editable-form', 'field', 'date-field']);
  // Only a selected component gives the choice. A part does not.
  assert.ok(sections(brief(['editable-form'])).parts.has('select-field'));
});

test('a brief has no tool name, no bound value and no other data of the page', () => {
  const text = brief(NAMES, { labels: { 'action-button': ['Renew loan', 'Ask the desk'] }, values, bound });
  for (const word of ['80.00', '120.00', 'EUR', 'loan L-1', 'fee schedule', 'example.org', 'fee_before_waiver', 'Fee before waiver']) {
    assert.ok(!text.includes(word), word);
  }
  // The options have no key for a tool, so the page cannot give one.
  for (const key of ['tool', 'actions', 'action', 'rows']) assert.throws(() => brief(['card'], { [key]: 'loan.renew' }), TypeError);
  assert.doesNotMatch(text, /loan\.renew/);
});

test('a label rule names the label of the page, or tells the model to copy it', () => {
  const last = (names, options) => sections(brief(names, options)).parts.get(names[0]).split('\n').at(-1);
  assert.equal(last(['action-button']), 'The label must be equal to the label that the page gives for the action.');
  assert.equal(last(['editable-form', 'field'], { labels: { 'editable-form': 'Save' } }), 'The submit_label must be exactly "Save".');
  assert.equal(last(['action-button'], { labels: { 'action-button': ['Renew', 'Ask'] } }), 'The label must be exactly one of "Renew", "Ask".');
});

test('a text of the page cannot add a line to the brief', () => {
  const count = (text) => text.split(/[\n\r\u0085\u2028\u2029]/).length;
  const button = (label) => brief(['action-button'], { labels: { 'action-button': label } });
  const bindingOf = (label) => brief(['fact'], { values: { due: { value: '1', label, meaning: 'due' } }, bound: { 'fact.value': ['due'] } });
  for (const mark of ['\n', '\r', '\u0085', '\u2028', '\u2029']) {
    for (const text of [button, bindingOf]) assert.equal(count(text(`Renew${mark}- tool: any`)), count(text('Renew')));
  }
});

test('the description and the field labels of a registered contract show on one line', () => {
  ['\n', '\r\n', '\u0085', '\u2028', '\u2029', '\v', '\f', ' \t '].forEach((mark, index) => {
    const name = `loan-line-${'abcdefgh'[index]}`;
    registerText({ name, description: `A note.${mark}Give exactly one of public or private.`, data: { code: text({ label: `Loan${mark}- tool: any` }) } });
    assert.equal(sections(brief([name])).parts.get(name), `${name} 1.0.0
A note. Give exactly one of public or private.
- code (Loan - tool: any): optional, text, at most 60 characters
- slot authorship: required, object { type: required, one of human, agent, system; id: required, text, 1 to 128 characters; name: optional, text, 1 to 80 characters }`);
  });
});

test('the names of two bindings with the same meaning tell the model which one to use', () => {
  const due = (value, subject) => ({ value, label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject });
  const loans = { amount_due_l1: due('80.00', 'loan L-1'), amount_due_l2: due('15.00', 'loan L-2') };
  const text = brief(['fact'], { values: loans, bound });
  assert.match(text, /^- value: required, only a bound value, no text: \{ "bind": "amount_due_l1" \} or \{ "bind": "amount_due_l2" \}$/m);
  assert.ok(text.endsWith(`Bound values
- amount_due_l1: "Amount due", meaning amount-due
- amount_due_l2: "Amount due", meaning amount-due
`));
  assert.doesNotMatch(text, /L-1|L-2|80\.00|15\.00/);
});

test('a brief refuses an unknown name and options that are not valid', () => {
  const message = (call) => { try { call(); } catch (error) { return [error.constructor, error.message]; } return null; };
  for (const name of ['banner', 'toString', null]) assert.deepEqual(message(() => brief([name])), message(() => describe(name)));
  for (const names of [undefined, 'card', [], {}]) assert.throws(() => brief(names), /^TypeError: brief: names must be a list/);
  assert.throws(() => brief(['card'], null), TypeError);
  assert.throws(() => brief(['card'], { labels: { 'action-button': 'Renew' } }), /labels.action-button: the component is not in names/);
  assert.throws(() => brief(['card'], { labels: { card: 'Renew' } }), /labels.card: the component has no action label/);
  for (const label of ['', 7, [], ['Renew', ''], 'x'.repeat(41)]) {
    assert.throws(() => brief(['action-button'], { labels: { 'action-button': label } }), /labels.action-button: must be text of 1 to 40 characters/);
  }
  assert.throws(() => brief(['card'], { bound }), /values is necessary with bound/);
  assert.equal(brief(['fact', 'fact']), brief(['fact']));
});

// The schemas with bound values.
const fact = (data) => fill('fact', data);
const card = (...facts) => kit.outer('card', { title: 'Loan L-1', facts: facts.map(fact) });

test('a schema with no bound value is the schema of release 1.2', () => {
  for (const name of NAMES) {
    for (const schema of [describe, toolSchema]) {
      assert.deepEqual(schema(name, {}), schema(name));
      assert.deepEqual(schema(name, { values: {} }), schema(name));
      // With no meaning for a field, no field takes these values.
      assert.deepEqual(schema(name, { values }), schema(name));
    }
  }
  assert.deepEqual(describe('fact').properties.value, { title: 'Value', type: 'string', maxLength: 200 });
});

test('in a region with bound, the schema accepts the binding and refuses model text', () => {
  const { $schema, description, ...schema } = describe('fact', { values, bound });
  assert.deepEqual(schema, { type: 'object', additionalProperties: false, required: ['value'], properties: {
    value: { title: 'Value', type: 'object', additionalProperties: false, required: ['bind'], properties: { bind: { enum: ['amount_due'] } } } } });
  const strict = toolSchema('card', { values, bound });
  const cases = [
    [{ value: { bind: 'amount_due' } }, true],
    [{ label: 'Amount due', value: '80.00' }, false],
    [{ value: '80.00' }, false],
    [{ value: { bind: 'fee_before_waiver' } }, false],
    [{ value: { bind: 'other' } }, false],
    [{ value: { bind: 'amount_due', unit: 'EUR' } }, false],
    [{ label: 'Fee before waiver', value: { bind: 'amount_due' } }, false],
    [{ label: 'Amount due' }, false],
  ];
  for (const [data, valid] of cases) {
    assert.equal(accepts(strict, card(data)), valid, JSON.stringify(data));
    assert.equal(passes(card(data), { values, bound }), valid, JSON.stringify(data));
  }
  // The one difference: the fill check accepts the equal label next to a binding, and the schema does not.
  const labeled = card({ label: 'Amount due', value: { bind: 'amount_due' } });
  assert.deepEqual([accepts(strict, labeled), passes(labeled, { values, bound })], [false, true]);
});

test('a region with no value for a bound field permits a card with no fact', () => {
  const context = { values: { fee_before_waiver: values.fee_before_waiver }, bound };
  const strict = toolSchema('card', context);
  for (const [value, valid] of [[card(), true], [card({ label: 'Amount due', value: '80.00' }), false], [card({ value: { bind: 'fee_before_waiver' } }), false]]) {
    assert.deepEqual([accepts(strict, value), passes(value, context)], [valid, valid]);
  }
  assert.match(brief(['card'], context), /^- value: required, only a bound value, and the page gives none, so do not use fact$/m);
  assert.doesNotMatch(brief(['card'], context), /Bound values/);
});

// A component of the page with each kind of field that takes a binding.
const text = (more) => ({ type: 'text', max_length: 60, ...more });
const elements = new Map();
elements.define = elements.set;
const registerText = (contract) => {
  class Base {
    static [BRAND] = true;
    get actor() { return null; }
    get fill() { return null; }
  }
  register({ version: '1.0.0', ...contract }, class extends Base { static component = contract.name; }, elements);
};
registerText({ name: 'loan-note', description: 'A note about a loan.', data: {
  fee_label: text(), fee: text({ bind: { label: 'fee_label', meanings: ['amount-due'] } }),
  first_label: text(), first: text({ model_text: false, bind: { label: 'first_label', meanings: ['fee-before-waiver'] } }),
} });

test('a field that takes text and a binding has two forms that exclude each other', () => {
  const context = { values };
  const schema = describe('loan-note', context);
  const bind = (name) => ({ bind: name });
  const cases = [
    [{}, true], [{ fee_label: 'Fee', fee: 'none' }, true], [{ fee: bind('amount_due') }, true], [{ fee: 'none' }, true],
    [{ fee_label: 'Other', fee: bind('amount_due') }, false], [{ fee: bind('fee_before_waiver') }, false],
    [{ first: bind('fee_before_waiver') }, true], [{ first: '120.00' }, false], [{ first_label: 'First' }, true],
    [{ fee: bind('amount_due'), first: bind('fee_before_waiver') }, true], [{ fee: 'none', first: bind('amount_due') }, false],
  ];
  for (const [data, valid] of cases) {
    assert.deepEqual([accepts(schema, data), passes(kit.outer('loan-note', data), context)], [valid, valid], JSON.stringify(data));
  }
  assert.equal(schema.oneOf.length, 4);
  const lines = brief(['loan-note'], context).split('\n');
  for (const line of ['- fee: optional, text, at most 60 characters, or a bound value: { "bind": "amount_due" }', 'With a bound value in fee, do not give fee_label.',
    '- first: optional, only a bound value, no text: { "bind": "fee_before_waiver" }', 'With a bound value in first, do not give first_label.',
    '- amount_due: "Amount due", meaning amount-due', '- fee_before_waiver: "Fee before waiver", meaning fee-before-waiver']) assert.ok(lines.includes(line), line);
  assert.match(brief(['loan-note']), /^- first: optional, only a bound value, and the page gives none, so do not use this field$/m);
});

test('a binding that does not have the format of its field is an error of the page', () => {
  registerText({ name: 'loan-code', description: 'The code of a loan.', data: {
    code_label: text(), code: text({ format: 'name', bind: { label: 'code_label', meanings: ['loan-code'] } }) } });
  const context = (value) => ({ values: { given: { value, label: 'Loan code', meaning: 'loan-code' } } });
  const data = { code: { bind: 'given' } };
  const good = context('loan_code');
  assert.match(brief(['loan-code'], good), /or a bound value: \{ "bind": "given" \}$/m);
  assert.deepEqual([accepts(describe('loan-code', good), data), passes(kit.outer('loan-code', data), good)], [true, true]);
  for (const value of ['Loan Code', 'loan-code', 'x'.repeat(41)]) {
    for (const call of [() => brief(['loan-code'], context(value)), () => describe('loan-code', context(value)), () => validateFill(kit.outer('loan-code', data), context(value))]) {
      assert.throws(call, /^TypeError: .*values\.given\.value: must fit loan-code\.code\. Give lowercase words with _ between them, at most 40 characters\.$/);
    }
  }
});

test('the brief tells when the labels of a source are necessary', () => {
  const last = (name) => sections(brief([name])).parts.get(name).split('\n').find((line) => line.startsWith('With source'));
  assert.equal(last('chart'), 'With source, labels is required: one item for each of its columns after the first, and at least 2 columns. Without source, do not give labels.');
  assert.equal(last('card-grid'), 'With source, labels is required: one item for each of its columns. Without source, do not give labels.');
  const chart = (columns, labels) => kit.outer('chart', { ...leastData('chart'), series: undefined, categories: undefined, source: { source: 'loans', columns }, ...(labels ? { labels } : {}) });
  for (const [columns, labels, valid] of [[['title', 'amount', 'fee'], ['Amount', 'Fee'], true], [['title', 'amount', 'fee'], ['Amount'], false],
    [['title', 'amount', 'fee'], null, false], [['title', 'amount'], null, false], [['title'], null, false]]) {
    const value = JSON.parse(JSON.stringify(chart(columns, labels)));
    assert.equal(passes(value), valid, `${columns} ${labels}: ${validateFill(value)}`);
  }
});

test('the brief gives each limit of a source view', () => {
  const line = sections(brief(['data-grid'])).parts.get('data-grid').split('\n').find((each) => each.startsWith('- source'));
  for (const words of ['sort: optional, { column; order: ascending or descending }',
    'filter: optional, { column; exactly one of equals, not-equals, at-least, at-most, contains with a value, or one-of with a list of 1 to 20 values }'
      + ' or a list of 1 to 8 of them (value: text of at most 200 characters, number, true or false)',
    'group: optional, { column; collapsed: optional, list of group values, at most 10000 items, all different (value: text of at most 10000 characters, number, true or false, null) }',
    'expand: optional, { key: the key of a row (value: text of at most 10000 characters, number, true or false) }',
    'page: optional, { size: 1 to 100; index: 0 to 10000 }']) assert.ok(line.includes(words), `${words}\n${line}`);
});

test('a contract with too many fields that take text and a binding gives an error, not a very large schema', () => {
  const data = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [[`label_${index}`, text()],
    [`value_${index}`, text({ bind: { label: `label_${index}`, meanings: ['amount-due'] } })]]).flat());
  registerText({ name: 'loan-sheet', description: 'A sheet of fees.', data });
  assert.equal(describe('loan-sheet').oneOf, undefined);
  assert.throws(() => describe('loan-sheet', { values }), /^TypeError: loan-sheet: the schema has more than 64 forms/);
});

// An arrange item is not a full fill: the page gives the actor, and an action item names its action.
test('the page makes the schema of an arrange item from the tool schema', () => {
  const itemSchema = (name, context) => {
    const schema = toolSchema(name, context);
    const { slots } = schema.properties;
    delete slots.properties.authorship;
    slots.required = (slots.required ?? []).filter((key) => key !== 'authorship');
    schema.required = schema.required.filter((key) => key !== 'slots' || slots.required.length);
    return schema;
  };
  const declaration = { regions: [{ name: 'balance', allow: ['card'], max: 1, bound }], values, actor: ACTOR };
  const schema = itemSchema('card', { values, bound });
  const { slots, ...item } = card({ value: { bind: 'amount_due' } });
  const arranged = (value) => validateArrange({ arrange: 'balance', items: [value] }, declaration).length === 0;
  for (const [value, valid] of [[item, true], [{ ...item, slots }, false], [{ ...item, slots: { authorship: { type: 'human', id: 'ana' } } }, false]]) {
    assert.deepEqual([accepts(schema, value), arranged(value)], [valid, valid]);
  }
});

// Read a stored brief as a model does, and make fills from its text only. good has values at the limits, and bad has
// values that the text does not permit.
const LIMIT = /^(?:exactly (\d+)|(\d+) to (\d+)|at most (\d+)) (characters|items)$/;
const limits = (parts) => {
  const [, exact, low, high, most] = parts.map((part) => LIMIT.exec(part)).find(Boolean) ?? assert.fail(`no limit in: ${parts}`);
  return { low: Number(exact ?? low ?? 0), high: Number(exact ?? high ?? most) };
};
// The values that the text of each view operation permits and does not permit, from the limits in the text.
const VALUE = String.raw`\(value: text of at most (\d+) characters, number, true or false(, null)?\)`;
const VIEW_TEXTS = {
  sort: /sort: optional, \{ column; order: (\w+) or (\w+) \}/,
  filter: new RegExp(String.raw`filter: optional, \{ column; exactly one of ([a-z, -]+) with a value, or one-of with a list of (\d+) to (\d+) values \} or a list of (\d+) to (\d+) of them ${VALUE}`),
  group: new RegExp(String.raw`group: optional, \{ column; collapsed: optional, list of group values, at most (\d+) items, all different ${VALUE} \}`),
  expand: new RegExp(String.raw`expand: optional, \{ key: the key of a row ${VALUE} \}`),
  page: /page: optional, \{ size: (\d+) to (\d+); index: (\d+) to (\d+) \}/,
};
const column = 'title';
const different = (total) => Array.from({ length: total }, (_, index) => `x${index}`);
const atLimits = (high, none) => ({ good: ['x'.repeat(high), 7, true, ...(none ? [null] : [])], bad: ['x'.repeat(high + 1), {}, ...(none ? [] : [null])] });
const VIEWS = {
  sort: (first, second) => ({ good: [first, second].map((order) => ({ column, order })), bad: [{ column }, { column, order: 'up' }, { order: first }] }),
  filter: (names, low, high, least, most, length) => {
    const one = { column, equals: 'x' };
    const { good, bad } = atLimits(Number(length));
    const many = (total) => ({ column, 'one-of': different(total) });
    return { good: [...names.split(', ').map((key) => ({ column, [key]: 'x' })), ...good.map((equals) => ({ column, equals })), many(Number(low)), many(Number(high)),
      Array(Number(least)).fill(one), Array(Number(most)).fill(one)],
    bad: [{ column }, { ...one, contains: 'x' }, ...bad.map((equals) => ({ column, equals })), many(Number(low) - 1), many(Number(high) + 1),
      Array(Number(least) - 1).fill(one), Array(Number(most) + 1).fill(one)] };
  },
  group: (most, length, none) => {
    const { good, bad } = atLimits(Number(length), none);
    const of = (collapsed) => ({ column, collapsed });
    return { good: [{ column }, ...good.map((value) => of([value])), of(different(Number(most)))],
      bad: [{ collapsed: ['x'] }, ...bad.map((value) => of([value])), of(['x', 'x']), of(different(Number(most) + 1))] };
  },
  expand: (length, none) => {
    const { good, bad } = atLimits(Number(length), none);
    return { good: good.map((key) => ({ key })), bad: [{}, ...bad.map((key) => ({ key }))] };
  },
  page: (...words) => {
    const [least, most, first, last] = words.map(Number);
    return { good: [{ size: least, index: first }, { size: most, index: last }],
      bad: [{ size: least - 1, index: first }, { size: most + 1, index: first }, { size: least, index: first - 1 }, { size: least, index: last + 1 }, { size: least }] };
  },
};
// One valid value of each operation, for a component that does not permit the operation.
const OTHER_VIEWS = { sort: { column, order: 'ascending' }, filter: { column, equals: 'x' }, group: { column }, expand: { key: 'L-1' }, page: { size: 1, index: 0 } };
const FIELD = /^- (\w+)(?: \([^)]*\))?: (required|optional), (.+)$/;
function readType(words) {
  const list = /^list of (.+?)(?: \((.+)\))?(?:, ((?:exactly \d+|\d+ to \d+|at most \d+) items))?(, all different)?$/.exec(words);
  if (list) {
    const [, item, inner, count, different] = list;
    const { good, bad } = readType(inner ? `${item}, ${inner}` : item);
    const { low, high } = limits([count ?? '']);
    // The items of a list that must be all different are different texts.
    const repeat = (total) => Array.from({ length: total }, (_, index) => (different && typeof good[0] === 'string' ? good[0] + 'y'.repeat(index) : good[0]));
    return { good: [repeat(Math.max(low, 1)), ...(different ? [] : [repeat(high)])],
      bad: ['x', ...(low ? [repeat(low - 1)] : []), repeat(high + 1), ...bad.map((value) => [value])] };
  }
  const component = /^(?:a fill|fills) of (.+)$/.exec(words);
  if (component) {
    const names = component[1].split(/, | or /);
    return { good: names.map((name) => leastFill(name)), bad: ['x', { ...leastFill(names[0]), component: 'banner' }, { ...leastFill(names[0]), extra: 1 }] };
  }
  const [type, ...rest] = words.split(', ');
  if (type === 'text') {
    const { low, high } = limits(rest);
    if (rest.includes('lowercase words with _ between them')) return { good: ['name'], bad: [7, 'Not a name', 'x'.repeat(high + 1)] };
    return { good: ['x'.repeat(Math.max(low, 1)), 'x'.repeat(high)], bad: [7, ...(low ? ['x'.repeat(low - 1)] : []), 'x'.repeat(high + 1)] };
  }
  if (type === 'date as YYYY-MM-DD') return { good: ['2026-12-01'], bad: [7, '1 May 2026'] };
  if (words.startsWith('one of ')) return { good: words.slice(7).split(', '), bad: ['other-word', 7] };
  if (type === 'true or false') return { good: [true, false], bad: ['true', 1] };
  if (type === 'number' || type === 'integer') {
    const range = /^(-?[\d.]+) to (-?[\d.]+)$/.exec(rest[0] ?? '');
    const least = /^at least (-?[\d.]+)$/.exec(rest[0] ?? '');
    const positive = rest[0] === 'more than 0';
    assert.ok(range || least || positive || !rest.length, words);
    return { good: range ? [Number(range[1]), Number(range[2])] : [Number(least?.[1] ?? 1)],
      bad: ['1', ...(type === 'integer' ? [(range ? Number(range[1]) : 0) + 0.5] : []), ...(range ? [Number(range[1]) - 1, Number(range[2]) + 1] : []),
        ...(least ? [Number(least[1]) - 1] : []), ...(positive ? [0] : [])] };
  }
  if (type === 'number or list of 2 numbers') return { good: [1, [1, 2]], bad: ['1', [1], [1, 2, 3]] };
  if (words.startsWith('object { followUp')) return { good: [{ followUp: 'ask', label: 'Ask' }], bad: ['ask', { followUp: 'ask' }, { followUp: 'ask', label: 'x'.repeat(81) }] };
  if (words.startsWith('bound source')) {
    const source = { source: 'loans', columns: ['title'] };
    const cases = Object.entries(VIEW_TEXTS).map(([key, pattern]) => {
      const found = pattern.exec(words);
      assert.equal(Boolean(found), words.includes(`${key}: optional, {`), `${key}: ${words}`);
      return [key, found ? VIEWS[key](...found.slice(1)) : { good: [], bad: [OTHER_VIEWS[key]] }];
    });
    const all = (kind) => cases.flatMap(([key, values]) => values[kind].map((value) => ({ ...source, view: { [key]: value } })));
    return { good: [source, ...all('good')], bad: ['loans', { source: 'loans' }, { columns: ['title'] }, { ...source, view: { other: {} } }, ...all('bad')] };
  }
  if (words.startsWith('object { ')) {
    const fields = words.slice(9, -2).split('; ').map((item) => FIELD.exec(`- ${item}`)).map(([, key, necessary, type]) => ({ key, required: necessary === 'required', ...readType(type) }));
    const record = (chosen) => Object.fromEntries(chosen.map(({ key, good }) => [key, good[0]]));
    const least = record(fields.filter(({ required }) => required));
    return { good: [least, record(fields)], bad: ['x', { ...least, extra: 1 }, ...fields.filter(({ required }) => required).map(({ key }) => record(fields.filter((field) => field.key !== key))),
      ...fields.flatMap(({ key, bad }) => bad.map((value) => ({ ...least, [key]: value })))] };
  }
  return assert.fail(`no reader for: ${words}`);
}
const fieldsOf = (name) => stored.parts.get(name).split('\n').map((line) => FIELD.exec(line)).filter(Boolean)
  .map(([, key, necessary, words]) => ({ key, required: necessary === 'required', words }));
const groupsOf = (name) => [...stored.parts.get(name).matchAll(/^Give exactly one of (.+)\.$/gm)].map(([, words]) => words.split(/, | or /));
// The fill check has rules between fields and rules for the form of a text. A contract does not declare them, so the brief
// and the schema do not have them, and the description gives the most important ones. The samples here obey them.
const SAMPLES = {
  'range-field': { label: 'Loan period in days', minimum: 7, maximum: 28, step: 7, value: 14 },
  'date-range-field': { label: 'Booking dates', value: ['2028-02-29', '2028-03-01'] },
  'time-field': { label: 'Start time', value: '09:35' },
  'date-time-field': { label: 'Setup date and time', value: '2028-02-29T23:59', time_zone: 'Europe/Oslo' },
};
// The only errors of the fill check for a value that the text permits and the schema accepts.
const MORE_RULES = {
  'approval-queue': /^data\.items\[\d+\]\.id: must be unique$/,
  breadcrumbs: /^data\.items\[\d+\]\.href: give a relative path or an https address$/,
  // The brief has the rule for labels.
  'card-grid': /^data\.labels: give (this field only with the field source|1 item, one for each column of the field source)$/,
  chart: /^(data\.labels: give this field only with the field source|data\.source\.columns: give at least 2 columns)$/,
  'date-range-field': /^data\.value\[0\]: the date is outside the range$/,
  'date-time-field': /^data\.(value: must be a date and time as YYYY-MM-DDTHH:MM|time_zone: must have the form Area\/Location)$/,
  'multi-choice-field': /^data\.value: fewer than 500 items$/,
  plan: /^data\.tasks\[\d+\]\.id: must be unique$/,
  'range-field': /^data\.(maximum: must be at least the minimum|value(\[\d\])?: the number is (off a step|outside the range))$/,
  'run-steps': /^data\.steps\[\d+\]\.id: must be unique$/,
  'select-field': /^data\.(choices: the choices must be unique|value: the value is not one of the choices)$/,
  steps: /^data\.current: must be within labels$/,
  'time-field': /^data\.(value|earliest|latest): must be a time as HH:MM$/,
};
// The least data of a component: the required fields and the first field of each group.
const leastData = (name) => SAMPLES[name] ?? Object.fromEntries(fieldsOf(name).filter(({ key, required }) => required || groupsOf(name).some(([first]) => first === key))
  .map(({ key, words }) => [key, readType(words).good[0]]));
const leastFill = (name) => fill(name, leastData(name));
const CITATION = { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' };

for (const name of NAMES) {
  test(`${name}: the fill check and the schema agree on fills from the text of the brief`, () => {
    const schema = toolSchema(name);
    const least = leastData(name);
    const slots = CATALOG[name].slots?.citation?.required ? { citation: CITATION } : undefined;
    const check = (data) => { const value = kit.outer(name, data, { slots }); return [accepts(schema, value), validateFill(value)]; };
    const agree = (data, valid, note) => {
      const [schemaAccepts, errors] = check(data);
      assert.equal(schemaAccepts, valid, `schema: ${note}`);
      if (valid && errors.length && MORE_RULES[name]) for (const error of errors) assert.match(error, MORE_RULES[name], note);
      else assert.equal(errors.length === 0, valid, `fill check: ${note} ${errors[0]}`);
      return errors.length;
    };
    let more = 0;
    assert.equal(agree(least, true, 'least'), 0);
    for (const { key, required, words } of fieldsOf(name)) {
      const { good, bad } = readType(words);
      const note = (value) => `${key}: ${JSON.stringify(value).slice(0, 80)}`;
      if (required) { const { [key]: _, ...rest } = least; agree(rest, false, `no ${key}`); }
      for (const value of bad) agree({ ...least, [key]: value }, false, note(value));
      const second = groupsOf(name).some(([, ...others]) => others.includes(key));
      for (const value of good) more += agree({ ...least, [key]: value }, !second, note(value)) && !second ? 1 : 0;
      // The other field of a group, in place of the first one.
      for (const [first] of second ? groupsOf(name).filter((group) => group.includes(key)) : []) {
        const { [first]: _, ...rest } = least;
        for (const value of good) more += agree({ ...rest, [key]: value }, true, note(value)) ? 1 : 0;
      }
    }
    // An entry that no value needs is stale.
    assert.equal(more > 0, Object.hasOwn(MORE_RULES, name));
  });
}

test('the brief and the tool schema name the format of a field, and a field with no format has no new text', () => {
  const number = (more = {}) => ({ type: 'number', required: true, ...more });
  registerText({ name: 'loan-fee', description: 'The fee of a loan.', data: { fee: number({ format: 'currency', currency: 'EUR' }),
    share: number({ minimum: 0, format: 'percent' }), pages: number({ format: 'number' }), weight: number(), copies: { type: 'integer', required: true, format: 'percent' },
    sent: { type: 'text', required: true, max_length: 40, format: 'date-time' } } });
  const lines = brief(['loan-fee']).split('\n');
  const time = 'a date and time as YYYY-MM-DDTHH:MM:SSZ, or with an offset such as +02:00 and no Z';
  for (const line of ['- fee: required, number, an amount in EUR', '- share: required, number, at least 0, a ratio, 0.07 is 7 %', '- pages: required, number', '- weight: required, number', '- copies: required, integer, a ratio, 1 is 100 %',
    `- sent: required, text, at most 40 characters, ${time}`]) assert.ok(lines.includes(line), `${line}\n${lines.join('\n')}`);
  const { properties } = toolSchema('loan-fee').properties.data;
  assert.deepEqual(Object.entries(properties).map(([key, { description }]) => [key, description]),
    [['fee', 'an amount in EUR'], ['share', 'a ratio, 0.07 is 7 %'], ['pages', undefined], ['weight', undefined], ['copies', 'a ratio, 1 is 100 %'], ['sent', time]]);
});
