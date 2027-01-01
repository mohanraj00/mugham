// The source kinds of values (catalog/README.md, "Source kinds"). Each expected result comes from the rules there.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindingErrors } from '../src/actions/action.js';
import { valuesOf } from '../src/render/bind.js';
import { declareSourceKinds, isSourceKind, sourceLabel, ValueSources } from '../src/source-kinds.js';

const SCANNER = { name: 'scanner', label: 'From the scanner' };
const STAFF = { name: 'staff', label: 'Typed by staff' };
const FORM = { tool: 'shop.count', editable: { stock: 'Stock count' }, arguments: { shelf: 'B2' } };
const VALUE = { value: '14', label: 'Stock count', meaning: 'stock-count' };
const KIND_ERROR = 'sources must map field names to source kinds that the page declared';

test('only model is declared before the page declares its kinds', () => {
  assert.equal(isSourceKind('model'), true);
  assert.equal(String(sourceLabel('model')), 'Model text');
  assert.equal(isSourceKind('scanner'), false);
  assert.ok(bindingErrors({ ...FORM, sources: { stock: 'scanner' } }).includes(KIND_ERROR));
  assert.throws(() => valuesOf({ stock: { ...VALUE, source: 'scanner' } }, 'values'), { name: 'TypeError', message: /values\.stock\.source: must be a source kind that the page declared/ });
});

test('a list that is not valid changes nothing', () => {
  const many = (count, from = 0) => Array.from({ length: count }, (_, index) => ({ name: `kind${from + index}`, label: 'Kind' }));
  for (const list of [null, {}, [], many(21), [null], [{ name: 'scanner' }], [{ label: 'From the scanner' }], [{ ...SCANNER, color: 'red' }],
    [{ ...SCANNER, name: 'Scanner' }], [{ ...SCANNER, name: 'a'.repeat(41) }], [{ ...SCANNER, name: 'hand-held' }], [{ ...SCANNER, label: '' }],
    [{ ...SCANNER, label: ' ' }], [{ ...SCANNER, label: 'x'.repeat(41) }], [{ name: 'model', label: 'Checked' }], [SCANNER, SCANNER],
    [SCANNER, { name: 'staff', label: () => '' }]]) {
    assert.throws(() => declareSourceKinds(list), TypeError, JSON.stringify(list));
    assert.equal(isSourceKind('scanner'), false);
  }
});

test('the page declares kinds, adds kinds and gives a new label', () => {
  declareSourceKinds([SCANNER]);
  declareSourceKinds([STAFF, { ...SCANNER, label: 'Scanned' }]);
  assert.equal(sourceLabel('scanner'), 'Scanned');
  assert.equal(sourceLabel('staff'), 'Typed by staff');
  declareSourceKinds([SCANNER]);
  assert.equal(sourceLabel('scanner'), 'From the scanner');
  assert.equal(isSourceKind('constructor'), false);
  const more = Array.from({ length: 19 }, (_, index) => ({ name: `kind${index}`, label: 'Kind' }));
  assert.throws(() => declareSourceKinds(more), /20 kinds in total/);
  assert.equal(isSourceKind('kind0'), false);
});

test('a binding accepts a declared kind for a name of editable or arguments', () => {
  for (const sources of [{}, { stock: 'scanner' }, { stock: 'model', shelf: 'staff' }]) assert.deepEqual(bindingErrors({ ...FORM, sources }), []);
  for (const sources of [null, [], 'scanner', { price: 'scanner' }, { stock: 'robot' }, { stock: null }, { stock: ['scanner'] }]) {
    assert.ok(bindingErrors({ ...FORM, sources }).includes(KIND_ERROR), JSON.stringify(sources));
  }
});

test('a bound value keeps its declared kind', () => {
  assert.equal(valuesOf({ stock: { ...VALUE, source: 'scanner' } }, 'values').stock.source, 'scanner');
  for (const source of ['robot', '', null, 1]) assert.throws(() => valuesOf({ stock: { ...VALUE, source } }, 'values'), TypeError);
});

test('a kind belongs to one value', () => {
  const sources = new ValueSources();
  sources.bind([['stock', 'scanner']]);
  sources.fill('stock', 14);
  sources.fill('price', 3);
  assert.deepEqual([sources.of('stock', 14), sources.of('stock', 15), sources.of('price', 3)], ['From the scanner', '', '']);
  sources.fill('stock', 14);
  assert.equal(sources.of('stock', 14), 'From the scanner');
  sources.fill('stock', 20);
  sources.fill('stock', 14);
  assert.equal(sources.of('stock', 14), '', 'a later fill with a different value removes the kind');
  sources.set('stock', 16, 'staff');
  assert.equal(sources.of('stock', 16), 'Typed by staff');
  sources.set('stock', 16);
  assert.equal(sources.of('stock', 16), '');
  sources.bind([['stock', 'scanner']]);
  sources.start('stock', '');
  assert.equal(sources.of('stock', ''), '', 'an empty value has no kind');
});
