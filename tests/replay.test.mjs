// Tests of the replay record (mohanraj00/mugham#317). Each expected result comes from docs/contracts/replay.md: a
// record names each contract version and has the stored rows of each bound source, the kit refuses a record that
// does not agree with the schema or with itself, and a version that is not available gives a partial replay. The
// browser check tests/browser/replay.mjs covers the capture and the render. The data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTENT_KINDS, fillsOf, missingParts, validateReplay } from '../src/replay/record.js';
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
  assert.deepEqual(Object.keys(CONTENT_KINDS), ['fill', 'arrange', 'message']);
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
