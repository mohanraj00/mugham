// The rules of the disclosure card that need no page: the digest, the checks of the data and of the actions, and the
// refusal of a model fill. The expected results come from catalog/README.md, "Disclosure card", and from
// catalog/schema/README.md, "Page-only components". tests/browser/disclosure.js covers the element.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { brief, describe, fill, mount, surface, toolSchema, validateFill } from '../src/kit.js';
import { readEnvelope } from '../src/envelope/envelope.js';
import { CATALOG } from '../src/render/catalog.js';
import { nodeProblem } from '../src/render/compose.js';
import { contractErrors } from '../src/render/validate.js';

globalThis.HTMLElement = class {};
globalThis.CSSStyleSheet = class { replaceSync() {} };
const { actionsErrors, disclosureDigest, disclosureErrors, serialize } = await import('../src/components/disclosure-card.js');

const { cases } = JSON.parse(readFileSync(new URL('./browser/disclosure-digests.json', import.meta.url), 'utf8'));
const BASE = { purpose: 'Why', destination: 'Who', route: ['Hop'] };
const text = (more) => disclosureErrors({ ...BASE, text: 'Hello', ...more });
const field = (value) => disclosureErrors({ ...BASE, fields: [{ label: 'Branch', ...value }] });

test('the kit and the Python function of the guide give the same digest', async () => {
  for (const { name, data, shown } of cases) assert.equal(await disclosureDigest(data), shown, name);
});

test('the serialization has each shown value in the fixed order', () => {
  assert.equal(serialize({ ...BASE, text: 'Hi "A"', spans: [{ form: 'token', end: 2, start: 0 }] }),
    '["mu-disclosure-card/1","Why","Who",["Hop"],null,null,null,"text","Hi \\"A\\"",[[0,2,"token"]]]');
});

test('a fill gives exactly one of fields and text', () => {
  const both = { ...cases[0].data, text: 'Hello' };
  assert.deepEqual(validateFill(fill('disclosure-card', cases[0].data)), []);
  assert.deepEqual(validateFill(fill('disclosure-card', { ...BASE, text: 'x'.repeat(20000) })), []);
  assert.equal(validateFill(fill('disclosure-card', { ...BASE, text: 'x'.repeat(20001) })).length, 1);
  assert.equal(validateFill(fill('disclosure-card', both)).length, 1);
  assert.equal(validateFill(fill('disclosure-card', BASE)).length, 1);
});

test('a token has no value, and each other form needs one', () => {
  assert.deepEqual(field({ form: 'token' }), []);
  assert.deepEqual(field({ form: 'token', value: 'North' }), ['data.fields[0].value: a token has no value']);
  assert.deepEqual(field({ form: 'exact' }), ['data.fields[0].value: a required field is missing']);
});

test('the spans are in order, do not overlap and stay in the text', () => {
  const span = (start, end) => ({ start, end, form: 'token' });
  assert.deepEqual(text({ spans: [span(0, 2), span(2, 5)] }), []);
  assert.deepEqual(text({ spans: [span(0, 3), span(2, 5)] }), ['data.spans[1].start: must not be before the end of the earlier span']);
  assert.deepEqual(text({ spans: [span(2, 2)] }), ['data.spans[0].end: must be after start']);
  assert.deepEqual(text({ spans: [span(2, 6)] }), ['data.spans[0].end: is after the end of the text']);
  assert.deepEqual(text({ text: '\u{1F4DA}', spans: [span(0, 2)] }), ['data.spans[0].end: is after the end of the text']);
  assert.deepEqual(disclosureErrors({ ...BASE, fields: [{ label: 'A', form: 'token' }], spans: [span(0, 1)] }), ['data.spans: needs text']);
});

test('the contract address needs a name and https, and a text has no half of a surrogate pair', () => {
  const locator = 'https://library.example/terms';
  assert.deepEqual(text({ contract_ref: 'Terms', contract_locator: locator }), []);
  assert.deepEqual(text({ contract_locator: locator }), ['data.contract_locator: needs contract_ref']);
  for (const bad of ['http://library.example/', 'https://ana@library.example/', 'javascript:alert(1)']) {
    assert.deepEqual(text({ contract_ref: 'Terms', contract_locator: bad }), ['data.contract_locator: must be an https: address with no user name']);
  }
  assert.deepEqual(text({ route: ['Hop \ud800'] }), ['data: a text has a half of a surrogate pair']);
});

test('the actions have only a tool and arguments, with no shown argument', () => {
  const agree = { tool: 'library.agree' };
  assert.deepEqual(actionsErrors({ agree, decline: agree }), []);
  assert.deepEqual(actionsErrors({ agree, decline: agree, later: agree }), ['later: is not an action of the card']);
  assert.deepEqual(actionsErrors({ agree, decline: { ...agree, arguments: { shown: 'x' } } }), ['decline.arguments.shown: the card gives this argument']);
  assert.deepEqual(actionsErrors(null), ['must be an object with agree and decline']);
});

test('each place that takes model output refuses a page-only component', () => {
  const name = 'disclosure-card';
  const message = { envelope: 1, agui: '1.0', threadId: 't-1', messageId: 'm-1', role: 'assistant', actor: { type: 'agent', id: 'agent-books' }, state: 'final',
    parts: [{ type: 'component', format: 2, fill: fill(name, cases[0].data) }] };
  assert.deepEqual(readEnvelope(message).parts, [{ type: 'refusal', errors: [`component: only page code can fill ${name}`] }]);
  for (const call of [() => describe(name), () => toolSchema(name), () => brief([name]), () => mount(name, cases[0].data)]) {
    assert.throws(call, /only page code can fill disclosure-card/);
  }
  const root = { querySelectorAll: () => [] };
  assert.throws(() => surface(root, { regions: [{ name: 'main', allow: [name], max: 1 }] }), /only page code can fill disclosure-card/);
  assert.equal(nodeProblem(name, CATALOG), `only page code can fill ${name}, so a model cannot compose it`);
});

test('a page-only contract has no model content, and no other contract refers to it', () => {
  const contract = (more, data = {}) => ({ format: 2, name: 'loan-note', version: '1.0.0', kind: 'component', description: 'A note.', ai_content: false, data,
    states: ['default'], tokens: [], accessibility: { role: 'none', keyboard: [], forced_colors: true, reduced_motion: true }, ...more });
  const rule = 'page_only: a page-only contract must have ai_content false and no field key';
  assert.deepEqual(contractErrors(contract({ page_only: true }), CATALOG), []);
  assert.deepEqual(contractErrors(contract({ page_only: true, field: true }), CATALOG), [rule]);
  assert.deepEqual(contractErrors(contract({ page_only: true, ai_content: true, slots: { authorship: { required: true } } }), CATALOG), [rule]);
  const nested = { card: { type: 'component', label: 'Card', required: true, name: 'disclosure-card' } };
  assert.deepEqual(contractErrors(contract({}, nested), CATALOG), ['data.card: only page code can fill disclosure-card, so it cannot be in a different component']);
});
