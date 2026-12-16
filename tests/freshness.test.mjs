// Tests of the freshness state of a saved result (mohanraj00/mugham#354). Each expected result comes from
// docs/contracts/freshness.md: only the page sets the state, a record that is not valid gives the state unknown, the
// state unknown holds each action, and a replay keeps the state with no blocked tools. The browser check
// tests/browser/freshness.js covers the thread, the card, the citation, the surface, the dialog and the replay view.
// The data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.HTMLElement ??= class {};
globalThis.CSSStyleSheet ??= class { replaceSync() {} };
globalThis.ShadowRoot ??= class {};
const { fill } = await import('../src/kit.js');
const { CONTRACTS } = await import('../src/render/registry.js');
const { fillErrors } = await import('../src/render/validate.js');
const { readStream } = await import('../src/envelope/envelope.js');
const { validateReplay } = await import('../src/replay/record.js');
const { FRESHNESS, freshnessEntry, freshnessErrors, heldReason, placeFreshness, readFreshness } = await import('../src/render/freshness.js');

const NEEDS_CHECK = { state: 'needs_check', stated: '2028-05-02', reason: 'The fee schedule changed on 2 May',
  blocked: ['club.send_plan'] };
const REPLACED = { state: 'replaced', stated: '2028-05-09', reason: 'A new plan uses the new fee schedule',
  replacement: { label: 'Cost plan of 9 May', locator: 'https://library.example/plans/2028-05-09' } };

test('a valid record of each state has no errors, and null is no statement', () => {
  assert.deepEqual(freshnessErrors(null), []);
  assert.deepEqual(freshnessErrors({ state: 'current', stated: '2028-03-14' }), []);
  assert.deepEqual(freshnessErrors({ state: 'current', stated: '2028-03-14', reason: 'Checked with the fee schedule of March' }), []);
  assert.deepEqual(freshnessErrors(NEEDS_CHECK), []);
  assert.deepEqual(freshnessErrors(REPLACED), []);
  assert.deepEqual(freshnessErrors({ ...REPLACED, replacement: { label: 'Cost plan of 9 May' } }), []);
  assert.deepEqual(freshnessErrors({ ...REPLACED, replacement: { locator: 'https://library.example/plans/2028-05-09' } }), []);
  assert.equal(readFreshness(null).held, null);
  assert.equal(readFreshness(undefined).held, null);
});

test('an unknown state is not valid and gives the state unknown', () => {
  for (const state of ['stale', 'Current', '', undefined, 3]) {
    const { held, errors } = readFreshness({ state, stated: '2028-05-02', reason: 'x' });
    assert.deepEqual(errors, ['freshness.state: must be current, needs_check or replaced']);
    assert.deepEqual(held, { state: 'unknown', record: null });
  }
});

test('each other rule of the record is checked', () => {
  const first = (value) => freshnessErrors(value)[0];
  assert.equal(first('needs_check'), 'freshness: must be an object or null');
  assert.equal(first({ ...NEEDS_CHECK, model: 'x' }), 'freshness: unknown key model');
  assert.equal(first({ ...NEEDS_CHECK, stated: '2028-02-30' }), 'freshness.stated: must be a date as YYYY-MM-DD');
  assert.equal(first({ ...NEEDS_CHECK, stated: undefined }), 'freshness.stated: must be a date as YYYY-MM-DD');
  assert.equal(first({ ...NEEDS_CHECK, reason: undefined }), 'freshness.reason: must be a text of 1 to 200 characters');
  assert.equal(first({ ...NEEDS_CHECK, reason: 'x'.repeat(201) }), 'freshness.reason: must be a text of 1 to 200 characters');
  assert.equal(first({ ...NEEDS_CHECK, replacement: { label: 'New plan' } }), 'freshness.replacement: is permitted only with the state replaced');
  assert.equal(first({ ...REPLACED, replacement: {} }), 'freshness.replacement: must be an object with label, locator or the two');
  assert.equal(first({ ...REPLACED, replacement: { label: 'x'.repeat(81) } }), 'freshness.replacement.label: must be a text of 1 to 80 characters');
  for (const locator of ['http://library.example/plan', 'javascript:alert(1)', 'https://user@library.example/plan']) {
    assert.equal(first({ ...REPLACED, replacement: { locator } }), 'freshness.replacement.locator: must be an https: address with no user name');
  }
  assert.equal(first({ state: 'current', stated: '2028-03-14', blocked: ['club.send_plan'] }), 'freshness.blocked: is not permitted with the state current');
  assert.equal(first({ ...NEEDS_CHECK, blocked: [] }), 'freshness.blocked: must be a list of 1 to 40 tool names');
  assert.equal(first({ ...NEEDS_CHECK, blocked: Array.from({ length: 41 }, (_, index) => `club.tool_${index}`) }),
    'freshness.blocked: must be a list of 1 to 40 tool names');
  assert.equal(first({ ...NEEDS_CHECK, blocked: ['Send plan'] }), 'freshness.blocked[0]: must be a tool name');
});

test('the kit keeps a frozen copy, so a later change of the page object changes nothing', () => {
  const value = structuredClone(NEEDS_CHECK);
  const { held } = readFreshness(value);
  value.blocked.push('club.other');
  value.state = 'current';
  assert.equal(held.state, 'needs_check');
  assert.deepEqual(held.record.blocked, ['club.send_plan']);
  assert.ok(Object.isFrozen(held.record) && Object.isFrozen(held.record.blocked));
});

// A chain of plain objects stands for the elements of a page: a holder above an action element.
const chain = (...states) => {
  let node = { parentElement: null, parentNode: null };
  for (const value of states) node = { [FRESHNESS]: readFreshness(value).held, parentElement: node, parentNode: node };
  return { parentElement: node, parentNode: node };
};

test('a holder holds only its blocked tools, and the state current holds nothing', () => {
  const element = chain(NEEDS_CHECK);
  assert.equal(heldReason(element, 'club.send_plan'), 'The fee schedule changed on 2 May');
  assert.equal(heldReason(element, 'club.print_plan'), null);
  assert.equal(heldReason(chain({ state: 'current', stated: '2028-03-14' }), 'club.send_plan'), null);
  assert.equal(heldReason(chain(null), 'club.send_plan'), null);
  assert.equal(heldReason(chain({ ...REPLACED, blocked: ['club.send_plan'] }), 'club.send_plan'), 'A new plan uses the new fee schedule');
});

test('the state unknown holds each action, and a tool that one of two holders blocks is blocked', () => {
  const unknown = chain({ state: 'stale', stated: '2028-05-02' });
  assert.equal(heldReason(unknown, 'club.print_plan'), 'The page gave a state that this kit does not know.');
  const nested = chain({ ...NEEDS_CHECK, blocked: ['club.print_plan'] }, { state: 'current', stated: '2028-05-02' });
  assert.equal(heldReason(nested, 'club.print_plan'), 'The fee schedule changed on 2 May');
});

test('a fill cannot set the state: no contract has a freshness field', () => {
  const card = { ...fill('card', { title: 'Cost plan', freshness: 'current' }), slots: { authorship: { type: 'agent', id: 'desk' } } };
  assert.match(fillErrors(card, CONTRACTS).join(), /freshness/);
  const citation = { ...fill('citation', {}), slots: { authorship: { type: 'agent', id: 'desk' }, freshness: { state: 'current' } } };
  assert.match(fillErrors(citation, CONTRACTS).join(), /freshness/);
  for (const [name, contract] of Object.entries(CONTRACTS)) {
    assert.ok(!Object.hasOwn(contract.data ?? {}, 'freshness'), `${name} has no freshness field`);
  }
});

test('a stream cannot set the state: the reader keeps no freshness key of an event', () => {
  const actor = { type: 'agent', id: 'desk' };
  const result = readStream([
    { type: 'RUN_STARTED', threadId: 't-1', runId: 'r-1' },
    { type: 'TEXT_MESSAGE_START', messageId: 'm-1', role: 'assistant', freshness: NEEDS_CHECK,
      metadata: { mugham: { actor, freshness: NEEDS_CHECK } } },
    { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-1', delta: 'The plan costs EUR 120.' },
    { type: 'TEXT_MESSAGE_END', messageId: 'm-1' },
    { type: 'RUN_FINISHED', threadId: 't-1', runId: 'r-1' },
  ]);
  const message = result.messages.find((each) => each.messageId === 'm-1');
  assert.ok(message, 'the message shows');
  assert.ok(!JSON.stringify(result.messages).includes('needs_check'));
});

const AUTHOR = { type: 'agent', id: 'desk' };
const card = { component: 'card', version: '1.0.0', data: { title: 'Cost plan' }, slots: { authorship: AUTHOR } };
const replay = (change = {}) => structuredClone({
  format: 1, captured: '2028-05-02T10:00:00.000Z', kit: '1.5.0', theme: 'default', contracts: { card: '1.0.0' },
  content: { kind: 'arrange', region: 'answer', items: [card] }, sources: [], fixed: [], ...change,
});

test('a replay keeps the state of the content and of a card, with no blocked tools', () => {
  const entry = freshnessEntry('content', readFreshness(NEEDS_CHECK).held);
  assert.deepEqual(entry, { at: 'content', state: 'needs_check', stated: '2028-05-02', reason: 'The fee schedule changed on 2 May' });
  assert.deepEqual(freshnessEntry('content.items[0]', readFreshness({ state: 'stale' }).held), { at: 'content.items[0]', state: 'unknown' });
  assert.equal(freshnessEntry('content', null), null);
  assert.deepEqual(validateReplay(replay({ freshness: [entry, { ...freshnessEntry('content.items[0]', readFreshness(REPLACED).held) }] })), []);
  assert.deepEqual(validateReplay(replay({ freshness: [{ at: 'content.items[0]', state: 'unknown' }] })), []);
});

test('a replay refuses a freshness entry that is not valid', () => {
  const entry = { at: 'content', state: 'needs_check', stated: '2028-05-02', reason: 'The fee schedule changed on 2 May' };
  const refused = (freshness, change = {}) => validateReplay(replay({ freshness, ...change })).join();
  assert.match(refused([{ ...entry, blocked: ['club.send_plan'] }]), /freshness\[0\]: unknown key blocked/);
  assert.match(refused([{ ...entry, state: 'stale' }]), /freshness\[0\]\.state/);
  assert.match(refused([{ ...entry, reason: undefined }]), /freshness\[0\]\.reason/);
  assert.match(refused([{ at: 'content', state: 'unknown', stated: '2028-05-02' }]), /the state unknown has no other key/);
  assert.match(refused([entry, entry]), /content has two entries/);
  assert.match(refused([{ ...entry, at: 'content.items[1]' }]), /no view with a freshness state is at content.items\[1\]/);
  assert.match(refused([entry], { content: { kind: 'fill', fill: card } }), /no view with a freshness state is at content/);
  assert.match(refused([]), /freshness/);
  const table = { component: 'text', version: '1.0.0', data: { text: 'EUR 120' }, slots: { authorship: AUTHOR } };
  assert.match(refused([{ ...entry, at: 'content.items[0]' }], { contracts: { text: '1.0.0' },
    content: { kind: 'arrange', region: 'answer', items: [table] } }), /no view with a freshness state/);
});

test('a region or an area needs the view of the components', () => {
  // This test file loads the rules only, as src/kit.js in a page that did not call define().
  assert.throws(() => placeFreshness({}, null, () => {}),
    { name: 'TypeError', message: 'freshness: call define() of the components before the first state of a region or an area' });
});
