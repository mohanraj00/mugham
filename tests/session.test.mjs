// Tests of the session change (mohanraj00/mugham#314). Each expected result comes from docs/contracts/session.md:
// a late result of an old session never shows, a missing session value counts as a different value, a page with
// no session works as before, and the discard event has the kind of the result and no data. The data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindSession, onSessionChange, sessionAccepts, sessionCurrent, sessionToken } from '../src/session.js';
import { bindSource, resolveSource } from '../src/render/source.js';
import { deliverReceipt } from '../src/actions/action.js';

const ANA = 'ana@north#1';
const BEN = 'ben@south#1';
const COLUMNS = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }];

// A node of a page: a parent and the discard events that reach it.
function node(parentNode = null) {
  const events = [];
  return { parentNode, events, dispatchEvent(event) { events.push(event); return true; } };
}

function bound(value = ANA, options = {}) {
  const root = node();
  const { errors, session } = bindSession(root, { value, ...options });
  assert.deepEqual(errors, []);
  return { root, session };
}

const kinds = (root) => root.events.filter((event) => event.type === 'mu-session-discard').map((event) => event.detail);

test('a bind checks the root, the value and the options', () => {
  assert.deepEqual(bindSession(null, { value: ANA }).errors, ['root: must be an object, for example the page element']);
  for (const value of [undefined, '', 7, 'x'.repeat(129)]) {
    assert.deepEqual(bindSession(node(), { value }).errors, ['value: must be a text of 1 to 128 characters']);
  }
  assert.deepEqual(bindSession(node(), { value: '\u{1F600}'.repeat(128) }).errors, []);
  assert.deepEqual(bindSession(node(), { value: ANA, read: 'ana' }).errors, ['read: must be a function']);
  assert.deepEqual(bindSession(node(), { value: ANA, other: 1 }).errors, ['options: unknown key "other"']);
  assert.deepEqual(bindSession(node(), null).errors, ['options: must be an object']);
  const { root } = bound();
  assert.deepEqual(bindSession(root, { value: BEN }).errors, ['root: a session is already bound on this root']);
});

test('change and end give the new value, and change refuses a value that is not valid', () => {
  const { session } = bound();
  assert.equal(session.value, ANA);
  assert.ok(Object.isFrozen(session));
  assert.deepEqual(session.change(''), ['next: must be a text of 1 to 128 characters']);
  assert.equal(session.value, ANA);
  assert.deepEqual(session.change(BEN), []);
  assert.equal(session.value, BEN);
  session.end();
  assert.equal(session.value, null);
  assert.deepEqual(session.change(ANA), []);
  assert.equal(session.value, ANA);
});

test('a result of the current session is current, and a change makes it late', () => {
  const { root, session } = bound();
  const child = node(node(root));
  const token = sessionToken(child);
  assert.equal(sessionCurrent(child, token), true);
  session.change(BEN);
  assert.equal(sessionCurrent(child, token), false);
  assert.equal(sessionCurrent(child, sessionToken(child)), true);
  // A change back to the first value does not make the old result current again.
  session.change(ANA);
  assert.equal(sessionCurrent(child, token), false);
  const signedIn = sessionToken(child);
  session.end();
  assert.equal(sessionCurrent(child, signedIn), false);
  assert.equal(sessionCurrent(child, sessionToken(child)), false, 'after a sign-out no result shows');
});

test('a missing session value counts as a different value', () => {
  const root = node();
  const child = node(root);
  const before = sessionToken(child);
  assert.equal(sessionCurrent(child, before), true, 'with no session, each result shows as in release 1.2.0');
  bindSession(root, { value: ANA });
  assert.equal(sessionCurrent(child, before), false);
  assert.equal(sessionAccepts(child, undefined), false);
  assert.equal(sessionAccepts(child, BEN), false);
  assert.equal(sessionAccepts(child, ANA), true);
  assert.equal(sessionAccepts(node(), undefined), true, 'a node with no session accepts each result');
});

test('a node that leaves its session root gets no late result', () => {
  const { root } = bound();
  const child = node(root);
  const token = sessionToken(child);
  child.parentNode = null;
  assert.equal(sessionCurrent(child, token), false);
});

test('the walk goes from a shadow root to its host', () => {
  const { root, session } = bound();
  const host = node(root);
  const inner = node({ host });
  const token = sessionToken(inner);
  assert.equal(sessionCurrent(inner, token), true);
  session.change(BEN);
  assert.equal(sessionCurrent(inner, token), false);
});

test('the read function of the origin decides before each show, and a throw shows nothing', () => {
  let shared = ANA;
  const { root } = bound(ANA, { read: () => shared });
  const child = node(root);
  const token = sessionToken(child);
  assert.equal(sessionCurrent(child, token), true);
  shared = BEN;
  assert.equal(sessionCurrent(child, token), false, 'another tab changed the session');
  assert.equal(sessionAccepts(child, ANA), false);
  shared = ANA;
  assert.equal(sessionCurrent(child, token), true);
  const { root: other } = bound(ANA, { read: () => { throw new Error('locked'); } });
  const inner = node(other);
  assert.equal(sessionCurrent(inner, sessionToken(inner)), false);
  assert.equal(sessionAccepts(inner, ANA), false);
});

test('a change calls each reset below the root one time, and a throw does not stop the others', () => {
  const { root, session } = bound();
  const outside = node();
  const below = node(node(root));
  const calls = [];
  const reported = [];
  const report = globalThis.reportError;
  globalThis.reportError = (error) => reported.push(error.message);
  try {
    onSessionChange(below, () => { calls.push('first'); throw new Error('reset failed'); });
    const stop = onSessionChange(below, () => calls.push('second'));
    onSessionChange(outside, () => calls.push('outside'));
    session.change(BEN);
    assert.deepEqual(calls, ['first', 'second']);
    assert.deepEqual(reported, ['reset failed']);
    stop();
    session.end();
    assert.deepEqual(calls, ['first', 'second', 'first']);
    // A change to the same value is no change.
    session.change(ANA);
    calls.length = 0;
    session.change(ANA);
    assert.deepEqual(calls, []);
  } finally {
    globalThis.reportError = report;
  }
});

test('a nested session governs its own nodes', () => {
  const { root, session } = bound();
  const inner = node(root);
  const { session: own } = bindSession(inner, { value: BEN });
  const leaf = node(inner);
  const calls = [];
  onSessionChange(leaf, () => calls.push('leaf'));
  const token = sessionToken(leaf);
  session.change('cy@west#1');
  assert.deepEqual(calls, []);
  assert.equal(sessionCurrent(leaf, token), true);
  own.end();
  assert.deepEqual(calls, ['leaf']);
});

test('a late fetch of a bound source gives no rows and sends one rows discard', async () => {
  const { root, session } = bound();
  let answer;
  bindSource(root, 'loans', { columns: COLUMNS, fetch: () => new Promise((resolve) => { answer = resolve; }) });
  const open = resolveSource(root, 'loans');
  session.change(BEN);
  answer([{ id: 'L-1', title: 'River maps' }]);
  await assert.rejects(open, /the open was cancelled/);
  assert.deepEqual(kinds(root), [{ kind: 'rows' }]);
  // A fetch of the current session gives its rows.
  const next = resolveSource(root, 'loans');
  answer([{ id: 'L-2', title: 'Clay pots' }]);
  assert.deepEqual(await next, [{ id: 'L-2', title: 'Clay pots' }]);
  assert.equal(kinds(root).length, 1);
});

test('a source with no session gives its rows as in release 1.2.0', async () => {
  const root = node();
  bindSource(root, 'loans', { columns: COLUMNS, fetch: async () => [{ id: 'L-1', title: 'River maps' }] });
  assert.deepEqual(await resolveSource(root, 'loans'), [{ id: 'L-1', title: 'River maps' }]);
  assert.deepEqual(kinds(root), []);
});

test('a late receipt does not reach its element and sends one receipt discard', async () => {
  const { root, session } = bound();
  const shown = [];
  const element = { ...node(root), action: { state: 'pending' }, receipt: (value) => shown.push(value), noReceipt: () => shown.push('none') };
  const request = { id: 'r-1', key: 'k-1', tool: 'loans.renew', arguments: {} };
  let answer;
  const late = deliverReceipt(element, request, () => new Promise((resolve) => { answer = resolve; }));
  session.change(BEN);
  answer({ id: 'r-1', key: 'k-1', ok: true });
  await late;
  assert.deepEqual(shown, []);
  assert.deepEqual(kinds(root), [{ kind: 'receipt' }]);
  // A receipt of the current session shows.
  await deliverReceipt(element, request, async () => ({ id: 'r-1', key: 'k-1', ok: true }));
  assert.equal(shown.length, 1);
});

test('a discard event carries no data of the result', async () => {
  const { root, session } = bound();
  bindSource(root, 'loans', { columns: COLUMNS, fetch: async () => {
    session.end();
    return [{ id: 'L-9', title: 'Secret title' }];
  } });
  await assert.rejects(resolveSource(root, 'loans'));
  const [event] = root.events;
  assert.equal(event.type, 'mu-session-discard');
  assert.equal(event.bubbles, true);
  assert.equal(event.composed, true);
  assert.deepEqual(Object.keys(event.detail), ['kind']);
  assert.ok(!JSON.stringify(event.detail).includes('Secret'));
});

test('the bound rows of a source do not show after a change or an end', async () => {
  const { root, session } = bound();
  const host = node(root);
  const rows = [{ id: 'L-1', title: 'River maps' }];
  assert.deepEqual(bindSource(root, 'loans', { columns: COLUMNS, rows }).errors, []);
  assert.deepEqual(await resolveSource(root, 'loans', { host }), rows);
  assert.notDeepEqual(bindSource(root, 'loans', { columns: COLUMNS, rows }).errors, [], 'the rows of the current session stay bound');
  session.change(BEN);
  await assert.rejects(resolveSource(root, 'loans', { host }), /the bound rows belong to an earlier session/);
  const next = [{ id: 'L-2', title: 'Clay pots' }];
  assert.deepEqual(bindSource(root, 'loans', { columns: COLUMNS, rows: next }).errors, [], 'the page binds the rows of the new session');
  assert.deepEqual(await resolveSource(root, 'loans', { host }), next);
  session.end();
  await assert.rejects(resolveSource(root, 'loans', { host }), /the bound rows belong to an earlier session/);
});

test('the first bind of a session keeps the rows that the page bound before it', async () => {
  const root = node();
  const rows = [{ id: 'L-1', title: 'River maps' }];
  bindSource(root, 'loans', { columns: COLUMNS, rows });
  const { session } = bindSession(root, { value: ANA });
  assert.deepEqual(await resolveSource(root, 'loans'), rows);
  session.change(BEN);
  await assert.rejects(resolveSource(root, 'loans'), /an earlier session/);
});

test('the session of the element governs a source that the page bound above the session', async () => {
  const page = node();
  const desk = node(page);
  const host = node(desk);
  const { session } = bindSession(desk, { value: ANA });
  let answer;
  bindSource(page, 'loans', { columns: COLUMNS, fetch: () => new Promise((resolve) => { answer = resolve; }) });
  bindSource(page, 'fixed', { columns: COLUMNS, rows: [{ id: 'L-1', title: 'River maps' }] });
  const late = resolveSource(page, 'loans', { host });
  session.end();
  answer([{ id: 'L-1', title: 'River maps' }]);
  await assert.rejects(late, /the open was cancelled/);
  assert.deepEqual(kinds(desk), [{ kind: 'rows' }]);
  const signedOut = resolveSource(page, 'loans', { host });
  answer([{ id: 'L-1', title: 'River maps' }]);
  await assert.rejects(signedOut, /the open was cancelled/);
  await assert.rejects(resolveSource(page, 'fixed', { host }), /an earlier session/);
});
