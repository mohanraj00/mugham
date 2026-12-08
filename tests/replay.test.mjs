// Tests of the replay record (mohanraj00/mugham#317). Each expected result comes from docs/contracts/replay.md: a
// record names each contract version and has the stored rows of each bound source, the kit refuses a record that
// does not agree with the schema or with itself, and a version that is not available gives a partial replay. The
// browser check tests/browser/replay.mjs covers the capture and the render. The data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import SCHEMA from '../src/replay/record-v1.schema.json' with { type: 'json' };
import { CONTENT_KINDS, fillsOf, missingParts, validateReplay } from '../src/replay/record.js';
import { CATALOG } from '../src/render/catalog.js';
import { KIT_VERSION } from '../src/version.js';

const AUTHOR = { type: 'agent', id: 'loans-agent' };
const outer = (component, data, version = '1.0.0') => ({ component, version, data, slots: { authorship: AUTHOR } });
const TABLE = outer('table', { label: 'Payments', columns: ['Date', 'Amount'],
  source: { source: 'payments', columns: ['paid', 'amount'], view: { sort: { column: 'paid', order: 'ascending' } } } });
const SOURCE = {
  at: 'content.items[0]', name: 'payments', version: 'v7', key: 'id',
  columns: [{ name: 'paid', type: 'date' }, { name: 'amount', type: 'number' }, { name: 'id', type: 'text' }],
  view: { sort: { column: 'paid', order: 'ascending' }, page: { size: 10, index: 0 } },
  rows: [{ paid: '2026-05-01', amount: 20, id: 'P-1' }, { paid: '2026-05-08', amount: 25, id: 'P-2' }],
  total: 2,
};

function record(change = {}) {
  return structuredClone({
    format: 1, captured: '2026-12-05T10:00:00.000Z', kit: '1.2.1', theme: 'default', contracts: { table: '1.0.0' },
    content: { kind: 'arrange', region: 'answer', items: [TABLE] }, sources: [SOURCE], fixed: [], ...change,
  });
}

test('the kit version is the release of the conformance set', () => {
  const manifest = JSON.parse(readFileSync(new URL('../conformance/v1/manifest.json', import.meta.url), 'utf8'));
  assert.equal(KIT_VERSION, manifest.kit);
});

test('a valid record has no errors, and the check does not change it', () => {
  const value = record();
  const before = JSON.stringify(value);
  assert.deepEqual(validateReplay(value), []);
  assert.equal(JSON.stringify(value), before);
});

test('a record that is not data or does not pass the schema is refused', () => {
  for (const value of [null, undefined, 'record', [], 7, () => {}]) assert.notDeepEqual(validateReplay(value), []);
  assert.match(validateReplay(record({ format: 2 })).join(), /^format: must be 1/);
  assert.match(validateReplay(record({ captured: 'yesterday' })).join(), /^captured: /);
  assert.match(validateReplay({ ...record(), script: 'x' }).join(), /^script: unknown key/);
  const cyclic = record();
  cyclic.content.items[0].data.self = cyclic;
  assert.notDeepEqual(validateReplay(cyclic), []);
});

test('an unknown content kind is refused', () => {
  assert.deepEqual(Object.keys(CONTENT_KINDS), ['fill', 'arrange', 'message', 'compose']);
  assert.notDeepEqual(validateReplay(record({ content: { kind: 'other', items: [TABLE] }, sources: [] })), []);
});

test('each kind gives the path of each outer fill, and the fixed regions come after the content', () => {
  const card = outer('card', { title: 'Note' });
  const paths = (value) => fillsOf(value).map(({ at, fill }) => `${at} ${fill.component}`);
  assert.deepEqual(paths(record({ fixed: [{ name: 'citations', fills: [card, card] }] })),
    ['content.items[0] table', 'fixed[0].fills[0] card', 'fixed[0].fills[1] card']);
  assert.deepEqual(paths(record({ content: { kind: 'fill', fill: card } })), ['content.fill card']);
  assert.deepEqual(paths(record({ content: { kind: 'message', messageId: 'm1', actor: AUTHOR,
    parts: [{ type: 'text', text: 'Hello' }, { type: 'component', fill: card }] } })), ['content.parts[1].fill card']);
});

test('a record names the contract version of each component, at each depth', () => {
  assert.deepEqual(validateReplay(record({ contracts: {} })), ['contracts: missing table']);
  const nested = outer('card', { title: 'Loan', facts: [{ component: 'fact', version: '1.0.0', data: { label: 'Due', value: '3' } }] });
  const content = { kind: 'fill', fill: nested };
  assert.deepEqual(validateReplay(record({ content, sources: [], contracts: { card: '1.0.0' } })), ['contracts: missing fact']);
  assert.deepEqual(validateReplay(record({ content, sources: [], contracts: { card: '1.0.0', fact: '1.0.0' } })), []);
});

test('each component with a source has one entry, and each entry agrees with its fill', () => {
  assert.deepEqual(validateReplay(record({ sources: [] })), ['sources: no entry for content.items[0]']);
  assert.deepEqual(validateReplay(record({ sources: [SOURCE, SOURCE] })), ['sources[1].at: content.items[0] has two entries']);
  assert.deepEqual(validateReplay(record({ sources: [SOURCE, { ...SOURCE, at: 'content.items[4]' }] })),
    ['sources[1].at: no component with a source is at content.items[4]']);
  assert.deepEqual(validateReplay(record({ sources: [{ ...SOURCE, name: 'orders' }] })),
    ['sources[0].name: the fill names the source payments']);
});

test('the stored rows agree with the stored columns', () => {
  const rows = [{ ...SOURCE.rows[0], amount: 'twenty' }];
  assert.match(validateReplay(record({ sources: [{ ...SOURCE, rows }] })).join(), /^sources\[0\]: .*amount/);
  const columns = SOURCE.columns.filter(({ name }) => name !== 'amount');
  assert.notDeepEqual(validateReplay(record({ sources: [{ ...SOURCE, columns }] })), []);
  assert.deepEqual(validateReplay(record({ sources: [{ ...SOURCE, total: 1 }] })), ['sources[0].total: less than the count of the rows']);
});

test('the stored view agrees with the stored columns, and a deep record is refused', () => {
  const view = { sort: { column: 'other', order: 'ascending' } };
  assert.match(validateReplay(record({ sources: [{ ...SOURCE, view }] })).join(), /^sources\[0\]: .*other/);
  let deep = {};
  for (let level = 0; level < 60; level += 1) deep = { deep };
  const content = { kind: 'fill', fill: outer('old-panel', { deep }) };
  assert.deepEqual(validateReplay(record({ content, sources: [], contracts: { 'old-panel': '1.0.0' } })), ['(record): more than 40 levels']);
});

test('a record with available versions misses nothing', () => {
  assert.deepEqual(missingParts(record(), { theme: 'default' }), { reasons: [], asText: new Set() });
});

test('a contract version that the kit does not have shows its component as text', () => {
  const content = { kind: 'arrange', region: 'answer', items: [{ ...TABLE, version: '9.0.0' }, outer('card', { title: 'Note' })] };
  const value = record({ content, contracts: { table: '9.0.0', card: '1.0.0' } });
  assert.deepEqual(validateReplay(value), [], 'the record is valid, also for a version that is not available');
  assert.deepEqual(missingParts(value, { theme: 'default' }),
    { reasons: ['The component table 9.0.0 is not available.'], asText: new Set(['content.items[0]']) });
  const unknown = record({ content: { kind: 'fill', fill: outer('old-panel', { title: 'Note' }) }, sources: [], contracts: { 'old-panel': '1.0.0' } });
  assert.deepEqual(validateReplay(unknown), []);
  assert.deepEqual(missingParts(unknown, { theme: 'default' }).reasons, ['The component old-panel 1.0.0 is not available.']);
});

test('an image is not in the record, so it shows as text', () => {
  const image = outer('image', { url: 'https://images.example/a.png', alt: 'A map', width: 4, height: 3 });
  const value = record({ content: { kind: 'fill', fill: image }, sources: [], contracts: { image: '1.0.0' } });
  assert.deepEqual(missingParts(value, { theme: 'default' }),
    { reasons: ['The record does not contain the image file.'], asText: new Set(['content.fill']) });
});

test('a record keeps the locale of the page, and a different locale misses nothing', () => {
  for (const locale of ['de-DE', 'ar-EG', 'th-TH-u-ca-buddhist']) {
    assert.deepEqual(validateReplay(record({ locale })), [], locale);
    assert.deepEqual(missingParts(record({ locale }), { theme: 'default' }).reasons, [], locale);
  }
  for (const locale of ['', 'de_DE', 'a', 'de-DE ', '<b>', 5, null, {}, `de-${'x'.repeat(300)}`]) {
    assert.match(validateReplay(record({ locale })).join(), /^locale: /, String(locale));
  }
});

test('a stored column keeps its format and its currency, with the rules of a source', () => {
  const at = (index, more) => validateReplay(record({ sources: [{ ...SOURCE, columns: SOURCE.columns.map((column, each) => (each === index ? { ...column, ...more } : column)) }] }));
  for (const [index, more] of [[0, { format: 'date' }], [1, { format: 'number' }], [1, { format: 'percent' }], [1, { format: 'currency', currency: 'EUR' }], [2, { format: 'date-time' }]]) {
    assert.deepEqual(at(index, more), [], JSON.stringify(more));
  }
  for (const [index, more] of [[0, { format: 'currency', currency: 'EUR' }], [1, { format: 'money' }], [1, { format: 'currency' }], [1, { format: 'currency', currency: 'eur' }],
    [1, { currency: 'EUR' }], [1, { format: 'percent', currency: 'EUR' }], [2, { format: 'number' }]]) {
    assert.match(at(index, more).join(), /^sources\[0\]/, JSON.stringify(more));
  }
});

test('a theme that is not available gives a reason, and each component shows as text', () => {
  assert.deepEqual(missingParts(record({ theme: 'slate' }), { theme: 'default' }),
    { reasons: ['The theme slate is not available.'], asText: new Set(['content.items[0]']) });
  assert.deepEqual(missingParts(record({ theme: 'slate' }), { theme: 'slate' }).reasons, []);
});

const PERSON = { type: 'human', id: 'ana' };
const message = (actor, component, author, more = {}) => {
  const fill = { component, version: more.version ?? '1.0.0', data: more.data ?? { title: 'Loan' }, slots: { authorship: author } };
  return record({ content: { kind: 'message', messageId: 'm1', actor, parts: [{ type: 'component', fill }] }, contracts: { [component]: fill.version, ...more.contracts },
    sources: [], fixed: [], ...more.record });
};

test('a component of a message has the author that the thread permits, also as text', () => {
  const other = { type: 'agent', id: 'other-agent' };
  for (const version of ['1.0.0', '9.0.0']) {
    assert.deepEqual(validateReplay(message(AUTHOR, 'card', AUTHOR, { version })), []);
    assert.deepEqual(validateReplay(message(AUTHOR, 'card', other, { version })), [], 'the page can bind another agent as the author of a card');
    assert.deepEqual(validateReplay(message(PERSON, 'card', PERSON, { version })), []);
    assert.match(validateReplay(message(AUTHOR, 'card', PERSON, { version }))[0], /^content\.parts\[0\]\.fill\.slots\.authorship: /);
    assert.match(validateReplay(message({ type: 'system', id: 'desk' }, 'card', PERSON, { version }))[0], /slots\.authorship: /);
  }
  const status = { version: '9.0.0', data: { label: 'Paid' } };
  assert.deepEqual(validateReplay(message(AUTHOR, 'status', AUTHOR, status)), []);
  assert.match(validateReplay(message(AUTHOR, 'status', other, status))[0], /slots\.authorship: /);
  const inner = { component: 'card', version: '9.0.0', data: { title: 'In' }, slots: { authorship: PERSON } };
  assert.match(validateReplay(message(AUTHOR, 'card', AUTHOR, { version: '9.0.0', data: { items: [inner] } }))[0], /slots\.authorship: /);
});

test('a producer record obeys the rules of the envelope', () => {
  const made = (producer, actor = AUTHOR) => validateReplay(message(actor, 'card', actor, { record: { producer } }));
  assert.deepEqual(made({ label: 'Loans' }), []);
  assert.deepEqual(made({ label: 'Loans', fallback: true, reason: 'slow' }), []);
  for (const producer of [{ label: 'Loans', reason: 'slow' }, { label: 'Loans', fallback: false, reason: 'slow' }]) {
    assert.match(made(producer)[0], /^producer\.reason: /);
  }
  assert.match(made({ label: 'Loans' }, PERSON)[0], /^producer: /);
});

test('a source reference that is not valid gives an error and does not throw', () => {
  for (const version of ['1.0.0', '9.0.0']) {
    for (const source of [{ source: 'payments', columns: 1 }, { source: 'payments', columns: [1] }, { source: 'payments', view: 1, columns: ['paid'] }, { columns: ['paid'] }, {}]) {
      const item = { ...TABLE, version, data: { ...TABLE.data, source } };
      const errors = validateReplay(record({ contracts: { table: version }, content: { kind: 'arrange', region: 'answer', items: [item] } }));
      assert.notDeepEqual(errors, [], JSON.stringify(source));
    }
  }
});

test('the check stops at a limit of the items, the text and the levels during the copy', () => {
  const large = (value) => record({ content: { kind: 'fill', fill: { component: 'later-part', version: '1.0.0', data: { value } } }, contracts: { 'later-part': '1.0.0' }, sources: [] });
  assert.deepEqual(validateReplay(large(Array(10000).fill('a'))), []);
  const reads = { count: 0 };
  const item = { get a() { reads.count += 1; return 'a'; } };
  const keys = Object.fromEntries(Array.from({ length: 10001 }, (_, index) => [`k${index}`, 1]));
  const many = Array(9000).fill(Array(9000).fill(item));
  let deep = 'a';
  for (let level = 0; level < 5000; level += 1) deep = [deep];
  const value = large('a');
  for (const [name, data] of Object.entries({ list: Array(10001).fill(''), keys, many, deep, text: ['a'.repeat(3e6), 'a'.repeat(3e6)] })) {
    value.content.fill.data.value = data;
    assert.match(validateReplay(value)[0], /^\(record\): more than /, name);
  }
  assert.ok(reads.count < 300000);
});

test('each stored row agrees with the stored filter, and an entry has one page at most', () => {
  const change = (view, more = {}) => validateReplay(record({ sources: [{ ...SOURCE, view, ...more }] }));
  assert.deepEqual(change({ filter: { column: 'amount', 'at-least': 20 } }), []);
  assert.match(change({ filter: { column: 'amount', 'at-least': 21 } })[0], /^sources\[0\]\.rows\[0\]: /);
  assert.match(change({ filter: [{ column: 'amount', 'at-least': 20 }, { column: 'id', equals: 'P-1' }] })[0], /^sources\[0\]\.rows\[1\]: /);
  assert.deepEqual(change({ page: { size: 2, index: 3 } }, { total: 9 }), []);
  assert.match(change({ page: { size: 1, index: 0 } })[0], /^sources\[0\]\.rows: more than one page/);
});

// The kind compose (mohanraj00/mugham#330). The limits are 6 levels and 60 nodes, and a node has no more than 20 children.
const node = (component, data, children, version = component === 'card' ? '1.0.0' : '1.1.0') => ({ component, version, data, ...(children ? { children } : {}) });
const note = (title) => outer('card', { title });
const stack = (...children) => node('stack', { label: 'Answer' }, children);
const tabs = (children, names = ['rows', 'picture'], more = {}) => node('tabs', { label: 'Views', tabs: names.map((name) => ({ name, label: `Tab ${name}` })), ...more }, children);
const PARTS = { stack: '1.1.0', grid: '1.1.0', tabs: '1.1.0', card: '1.0.0', table: '1.0.0' };
const composed = (root, change = {}) => record({ contracts: PARTS, sources: [], content: { kind: 'compose', area: 'answer', root }, ...change });
const CHART = outer('chart', { title: 'Payments', type: 'bar', units: 'EUR', x_label: 'Date', y_label: 'Amount', labels: ['Amount'],
  source: { source: 'payments', columns: ['paid', 'amount'], view: { sort: { column: 'paid', order: 'ascending' } } } }, '1.1.0');

test('a composed tree is a valid record, and each node has its path, a parent before its children', () => {
  const root = stack(node('grid', { label: 'Cards' }, [note('One'), note('Two')]), tabs([TABLE, CHART]));
  const at = (index) => `content.root.children[1].children[${index}]`;
  const value = composed(root, { contracts: { ...PARTS, chart: '1.1.0' }, sources: [0, 1].map((index) => ({ ...SOURCE, at: at(index) })) });
  const before = JSON.stringify(value);
  assert.deepEqual(validateReplay(value), []);
  assert.equal(JSON.stringify(value), before);
  assert.deepEqual(missingParts(value), { reasons: [], asText: new Set() });
  assert.deepEqual(fillsOf(value).map((each) => `${each.at} ${each.fill.component} ${Object.hasOwn(each.fill, 'children')}`), [
    'content.root stack false', 'content.root.children[0] grid false', 'content.root.children[0].children[0] card false',
    'content.root.children[0].children[1] card false', 'content.root.children[1] tabs false', `${at(0)} table false`, `${at(1)} chart false`]);
  assert.deepEqual(validateReplay(composed(note('One'))), [], 'a tree of one component');
});

test('a source at the longest path of a tree has its entry', () => {
  let root = stack(...Array.from({ length: 19 }, () => note('Note')), TABLE);
  for (let level = 0; level < 4; level += 1) root = stack(root);
  const path = `content.root${'.children[0]'.repeat(4)}.children[19]`;
  assert.deepEqual(validateReplay(composed(root, { sources: [{ ...SOURCE, at: path }] })), []);
  assert.deepEqual(validateReplay(composed(root)), [`sources: no entry for ${path}`]);
  assert.deepEqual(validateReplay(composed(stack(note('One')), { sources: [{ ...SOURCE, at: 'content.root.children[0]' }] })),
    ['sources[0].at: no component with a source is at content.root.children[0]']);
  assert.deepEqual(validateReplay(composed(stack(note('One')), { values: [{ at: 'content.root.children[1]', values: {}, bound: {} }] })),
    ['values[0].at: no component is at content.root.children[1]']);
  // No path of a tree with 6 levels and 20 children is longer than the schema permits.
  const { maxLength } = SCHEMA.$defs.source.properties.at;
  assert.ok(`content.root${'.children[19]'.repeat(5)}`.length <= maxLength);
  assert.equal(SCHEMA.$defs.values.properties.at.maxLength, maxLength);
});

test('a tree that is not valid is refused', () => {
  const errors = (root, change) => validateReplay(composed(root, change));
  let deep = note('Deep');
  for (let level = 0; level < 5; level += 1) deep = stack(deep);
  assert.deepEqual(errors(deep), [], '6 levels');
  assert.deepEqual(errors(stack(deep)), [`content.root${'.children[0]'.repeat(6)}: the tree is deeper than 6 levels`]);
  const cards = (count) => Array.from({ length: count }, () => note('Note'));
  assert.deepEqual(errors(stack(stack(...cards(19)), stack(...cards(19)), stack(...cards(18)))), [], '60 nodes');
  assert.deepEqual(errors(stack(stack(...cards(19)), stack(...cards(19)), stack(...cards(19)))), ['content.root: the tree has more than 60 nodes']);
  assert.deepEqual(errors({ ...note('One'), children: [note('Two')] }), ['content.root.children: card does not take children']);
  assert.deepEqual(errors(node('stack', { label: 'Answer' })), ['content.root.children: a required field is missing']);
  assert.match(errors(stack())[0], /^content\.root\.children: /);
  assert.match(errors(stack(...cards(21)))[0], /^content\.root\.children: /);
  assert.deepEqual(errors(tabs([note('One')])), ['content.root.children: must have one child for each tab, 2 here']);
  assert.deepEqual(errors(tabs([note('One'), note('Two')], ['rows', 'rows'])), ['content.root.data.tabs[1].name: must be unique']);
  assert.deepEqual(errors(tabs([note('One'), note('Two')], undefined, { selected: 'other' })), ['content.root.data.selected: no tab has this name']);
  assert.match(errors({ ...stack(note('One')), action: 'pay-now' })[0], /^content\.root: unknown key action/);
  assert.match(errors(stack({ ...note('One'), view: {} }))[0], /^content\.root\.children\[0\]: unknown key view/);
  assert.match(errors(stack(node('card', { title: 7 })))[0], /^content\.root\.children\[0\]\./);
  assert.notDeepEqual(validateReplay(record({ content: { kind: 'compose', area: 'answer' }, sources: [] })), []);
  for (const root of [null, 'stack', [], 7]) assert.notDeepEqual(errors(root), []);
  assert.deepEqual(errors(stack(note('One')), { contracts: { stack: '1.1.0' } }), ['contracts: missing card']);
});

test('a very wide or a very deep tree is refused at the limits of the kit, before the check of its nodes', () => {
  // Each node is wrong, so an error of a node shows that the check read it.
  const wide = { children: Array.from({ length: 9000 }, () => ({ children: [{}, {}] })) };
  assert.deepEqual(validateReplay(composed(wide)), ['content.root: the tree has more than 60 nodes']);
  let deep = {};
  for (let level = 0; level < 15; level += 1) deep = { children: [deep] };
  assert.deepEqual(validateReplay(composed(deep)), [`content.root${'.children[0]'.repeat(6)}: the tree is deeper than 6 levels`]);
});

test('a leaf that is not available shows as text, and a layout part that is not available shows with each node below it', () => {
  const missing = (root, contracts, options) => {
    const value = composed(root, { contracts: { ...PARTS, ...contracts } });
    assert.deepEqual(validateReplay(value), []);
    const { reasons, asText } = missingParts(value, options);
    return [reasons, [...asText]];
  };
  const old = { ...note('Old'), version: '9.0.0' };
  const oldStack = { ...stack(note('One'), stack(note('Two'))), version: '9.0.0' };
  // One name has one stored contract version, so the old leaf has a name of its own.
  const panel = node('old-panel', { title: 'Old' }, undefined, '1.0.0');
  assert.deepEqual(missing(stack(note('One'), panel), { 'old-panel': '1.0.0' }),
    [['The component old-panel 1.0.0 is not available.'], ['content.root.children[1]']]);
  assert.deepEqual(missing(old, { card: '9.0.0' }), [['The component card 9.0.0 is not available.'], ['content.root']]);
  const grid = node('grid', { label: 'Cards' }, [note('One'), stack(note('Two'))], '9.0.0');
  assert.deepEqual(missing(stack(note('First'), grid), { grid: '9.0.0' }), [['The component grid 9.0.0 is not available.'],
    ['content.root.children[1]', 'content.root.children[1].children[0]', 'content.root.children[1].children[1]', 'content.root.children[1].children[1].children[0]']]);
  assert.equal(missing(oldStack, { stack: '9.0.0' })[1].length, 4);
  // The data of a version that is not available can have a form that the kit does not know.
  assert.equal(missing({ ...tabs([note('One')]), version: '9.0.0', data: { views: 3 } }, { tabs: '9.0.0' })[1].length, 2);
  assert.equal(missing(node('split', {}, [note('One')], '1.0.0'), { split: '1.0.0' })[1].length, 2, 'a layout part of a later kit');
  assert.deepEqual(missing(stack(note('One')), {}, { theme: 'slate' }), [['The theme default is not available.'], ['content.root', 'content.root.children[0]']]);
});

test('each node of a tree has the same author, also a node that shows as text', () => {
  const other = (author, version = '1.0.0') => ({ ...note('Two'), version, slots: { authorship: author } });
  const errors = (...children) => validateReplay(composed(stack(...children), { contracts: { ...PARTS, card: children.at(-1).version } }));
  const wrong = ['content.root.children[1].slots.authorship: must be the author of the other nodes'];
  assert.deepEqual(errors(note('One'), note('Two')), []);
  for (const author of [PERSON, { type: 'agent', id: 'other-agent' }, { ...AUTHOR, type: 'system' }, { ...AUTHOR, name: 'Ana' }]) {
    assert.deepEqual(errors(note('One'), other(author)), wrong, JSON.stringify(author));
    assert.deepEqual(errors(note('One'), other(author, '9.0.0')), wrong, 'a version that is not available');
  }
  const inner = node('old-panel', { items: [{ ...note('In'), slots: { authorship: PERSON } }] }, undefined, '1.0.0');
  assert.deepEqual(validateReplay(composed(stack(note('One'), inner), { contracts: { ...PARTS, 'old-panel': '1.0.0' } })), wrong);
  // The rule is for one tree. A fixed region is content of the page.
  assert.deepEqual(validateReplay(composed(stack(note('One')), { fixed: [{ name: 'side', fills: [other(PERSON)] }] })), []);
});

test('a tree has only the components that surface.compose permits as a node', () => {
  const badge = node('badge', { text: 'Reviewed', tone: 'success' }, undefined, CATALOG.badge.version);
  const refused = (value, contracts) => validateReplay(composed(value, { contracts: { ...PARTS, ...contracts } }));
  for (const version of [CATALOG.badge.version, '9.0.0']) {
    assert.deepEqual(refused({ ...badge, version }, { badge: version }), ['content.root.component: badge has no model content, so a model cannot compose it']);
  }
  const fact = outer('fact', { label: 'Due', value: '3' }, '1.0.0');
  assert.match(refused(stack(fact), { fact: '1.0.0' }).join(), /^content\.root\.children\[0\]\.component: fact has no element of its own, so it cannot be a node\./);
  const button = node('action-button', { label: 'Pay now' }, undefined, '1.0.0');
  assert.deepEqual(refused(stack(note('One'), button), { 'action-button': '1.0.0' }), []);
});

test('a bind object or a nested fill in the data of tabs does not stop the check of the tabs', () => {
  const extra = [{ bind: 'missing' }, { component: 'old-panel', version: '1.0.0', data: {} }];
  for (const value of extra) {
    const errors = validateReplay(composed(tabs([note('One'), note('Two')], ['one', 'one'], { extra: value }), { contracts: { ...PARTS, 'old-panel': '1.0.0' } }));
    assert.match(errors.join(), /^content\.root\.data\.extra: /, JSON.stringify(value));
  }
});

test('a bound field of a component that is not available does not refuse the other nodes', () => {
  const due = { amount_due: { value: '80.00', label: 'Amount due', unit: 'EUR', subject: 'Loan L-20', meaning: 'amount-due' } };
  const known = outer('card', { title: 'Loan', facts: [{ component: 'fact', version: CATALOG.fact.version, data: { value: { bind: 'amount_due' } } }] }, CATALOG.card.version);
  const check = (last, bound, contracts) => {
    const paths = ['content.root', 'content.root.children[0]', 'content.root.children[1]'];
    const value = composed(tabs([known, last]), { contracts: { ...PARTS, card: CATALOG.card.version, fact: CATALOG.fact.version, ...contracts },
      values: paths.map((at, index) => ({ at, values: index === 1 ? due : {}, bound: { 'fact.value': ['amount-due'], ...bound } })) });
    const errors = validateReplay(value);
    return errors.length ? errors : [...missingParts(value).asText];
  };
  const panel = node('old-panel', { amount: '3' }, undefined, '1.0.0');
  assert.deepEqual(check(panel, { 'old-panel.amount': ['amount-due'] }, { 'old-panel': '1.0.0' }), ['content.root.children[1]']);
  const table = { ...TABLE, version: '9.0.0', data: { label: 'Payments' } };
  assert.deepEqual(check(table, { 'table.amount': ['amount-due'] }, { table: '9.0.0' }), ['content.root.children[1]']);
  // A field of an available component must take a bound value, and each key names a component and a field.
  assert.match(check(note('Two'), { 'card.title': ['amount-due'] }).join(), /card\.title/);
  assert.match(check(note('Two'), { other: ['amount-due'] }).join(), /must name a component and its field/);
});
