import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginFieldObservation, beginUIObservation, observeUI, withUIObservationParent } from '../src/observation.js';
import { isLocalRefusal } from '../src/field-refusals.js';
import { ActionQueue, memoryStore } from '../src/offline/queue.js';

const tick = () => new Promise((resolve) => queueMicrotask(resolve));
const MARKER = 'synthetic-private-marker-812';

test('the observer is optional, scoped, asynchronous and removable', async () => {
  const root = {};
  const shadow = { host: root };
  const child = { parentNode: shadow };
  assert.equal(beginUIObservation(child, 'render'), undefined);
  const batches = [];
  const stop = observeUI(root, (batch) => batches.push(batch));
  assert.equal(beginUIObservation({}, 'render'), undefined);
  const finish = beginUIObservation(child, 'render');
  finish('rendered');
  finish('failed');
  assert.deepEqual(batches, []);
  await tick();
  assert.equal(batches.length, 1);
  assert.equal(batches[0].length, 1);
  assert.equal(batches[0][0].phase, 'render');
  assert.equal(batches[0][0].code, 'rendered');
  assert.equal(Object.isFrozen(batches[0]), true);
  assert.equal(Object.isFrozen(batches[0][0]), true);
  assert.equal(Number.isSafeInteger(batches[0][0].duration_ms), true);
  assert.ok(batches[0][0].duration_ms >= 0 && batches[0][0].duration_ms <= 60000);
  stop();
  assert.equal(beginUIObservation(child, 'render'), undefined);
});

test('nearest root receives a record and a replacement drops the earlier work', async () => {
  const outer = {};
  const inner = { parentNode: outer };
  const place = { parentNode: inner };
  const old = [];
  const nearest = [];
  const above = [];
  const stopOuter = observeUI(outer, (batch) => above.push(...batch));
  const stopOld = observeUI(inner, (batch) => old.push(...batch));
  const pending = beginUIObservation(place, 'receipt');
  beginUIObservation(place, 'validation')('valid');
  const stopInner = observeUI(inner, (batch) => nearest.push(...batch));
  stopOld();
  pending('done');
  beginUIObservation(place, 'action')('pending');
  await tick();
  assert.deepEqual(old, []);
  assert.deepEqual(above, []);
  assert.deepEqual(nearest.map(({ phase, code }) => [phase, code]), [['action', 'pending']]);
  stopInner();
  beginUIObservation(place, 'receipt')('ignored');
  await tick();
  assert.deepEqual(above.map(({ phase, code }) => [phase, code]), [['receipt', 'ignored']]);
  stopOuter();
});

test('only fixed phase and code pairs pass, with no extra data or markers', async () => {
  const root = { name: MARKER, textContent: MARKER };
  const output = [];
  const stop = observeUI(root, (batch) => output.push(...batch));
  const expected = [
    ['render', 'rendered'], ['render', 'refused'], ['render', 'failed'],
    ['validation', 'valid'], ['validation', 'invalid'], ['validation', 'failed'],
    ['action', 'pending'], ['action', 'stalled'], ['action', 'blocked'], ['action', 'canceled'], ['action', 'failed'],
    ['receipt', 'done'], ['receipt', 'refused'], ['receipt', 'stale'], ['receipt', 'ignored'], ['receipt', 'absent'],
    ['update', 'applied'], ['update', 'deferred'], ['update', 'stale'], ['update', 'refused'], ['update', 'failed'],
    ['interaction', 'base'], ['interaction', 'proposed'], ['interaction', 'changed'], ['interaction', 'invalid'],
    ['interaction', 'pending'], ['interaction', 'stalled'], ['interaction', 'refused'], ['interaction', 'stale'],
    ['interaction', 'base-changed'], ['interaction', 'canceled'], ['interaction', 'blocked'],
  ];
  assert.equal(beginUIObservation(root, MARKER), undefined);
  assert.equal(beginUIObservation(root, 'constructor'), undefined);
  for (const [phase, code] of expected) {
    beginUIObservation(root, phase, MARKER)(code, { error: MARKER, path: MARKER, value: MARKER });
    beginUIObservation(root, phase)(MARKER);
    beginUIObservation(root, phase)('constructor');
    beginUIObservation(root, phase)({ code, message: MARKER });
  }
  beginUIObservation(root, 'action')('done');
  beginUIObservation(root, 'render')('valid');
  await tick();
  assert.deepEqual(output.map(({ phase, code }) => [phase, code]), expected);
  assert.ok(output.every((record) => Object.keys(record).sort().join() === 'code,duration_ms,phase'));
  assert.equal(JSON.stringify(output).includes(MARKER), false);
  stop();
});

test('delivery has a fixed buffer and does not observe its synchronous callback', async () => {
  const root = {};
  const batches = [];
  const reentered = [];
  const stop = observeUI(root, (batch) => {
    batches.push(batch);
    reentered.push(beginUIObservation(root, 'render'));
  });
  for (let i = 0; i < 80; i += 1) beginUIObservation(root, 'render')('rendered');
  await tick();
  assert.deepEqual(batches.map((batch) => batch.length), [64]);
  beginUIObservation(root, 'render')('refused');
  await tick();
  assert.deepEqual(batches.map((batch) => batch.length), [64, 1]);
  assert.deepEqual(reentered, [undefined, undefined]);
  stop();
});

test('deferred pending checks are bounded and cannot affect the next check', async () => {
  const root = {};
  const output = [];
  let checked = 0;
  const stop = observeUI(root, (batch) => output.push(...batch));
  for (let i = 0; i < 80; i += 1) {
    beginUIObservation(root, 'action').afterDispatch(() => {
      checked += 1;
      return true;
    });
  }
  await tick();
  await tick();
  assert.equal(checked, 64);
  assert.equal(output.length, 64);
  assert.ok(output.every(({ phase, code }) => phase === 'action' && code === 'pending'));
  beginUIObservation(root, 'action').afterDispatch(() => { throw new Error(MARKER); });
  beginUIObservation(root, 'action').afterDispatch(() => false);
  beginUIObservation(root, 'action').afterDispatch(() => true);
  await tick();
  await tick();
  assert.equal(output.length, 65);
  beginUIObservation(root, 'action').afterDispatch(() => { checked += 1; return true; });
  stop();
  await tick();
  await tick();
  assert.equal(checked, 64);
  assert.equal(output.length, 65);
});

test('a failed callback does not affect an operation or later delivery', async () => {
  const root = {};
  const received = [];
  const stop = observeUI(root, (batch) => {
    received.push(batch[0].code);
    if (batch[0].code === 'valid') throw new Error(MARKER);
    if (batch[0].code === 'invalid') return Promise.reject(new Error(MARKER));
  });
  const operation = (code) => {
    const finish = beginUIObservation(root, 'validation');
    try { return code; } finally { finish(code); }
  };
  assert.equal(operation('valid'), 'valid');
  await tick();
  assert.equal(operation('invalid'), 'invalid');
  await tick();
  assert.equal(operation('valid'), 'valid');
  await tick();
  assert.deepEqual(received, ['valid', 'invalid', 'valid']);
  stop();
});

test('a cyclic or over-deep place cannot extend the lookup without a limit', () => {
  const root = {};
  const stop = observeUI(root, () => {});
  let place = root;
  for (let i = 0; i < 128; i += 1) place = { parentNode: place };
  assert.equal(beginUIObservation(place, 'render'), undefined);
  const cyclic = {};
  cyclic.parentNode = cyclic;
  assert.equal(beginUIObservation(cyclic, 'render'), undefined);
  stop();
});


test('a detached mount observes through its declared place only during the mount', async () => {
  const root = {};
  const detached = {};
  const child = { parentNode: { host: detached } };
  const output = [];
  const stop = observeUI(root, (batch) => output.push(...batch));
  assert.equal(beginUIObservation(child, 'render'), undefined);
  withUIObservationParent(detached, root, () => beginUIObservation(child, 'render')('rendered'));
  assert.equal(beginUIObservation(child, 'render'), undefined);
  assert.throws(() => withUIObservationParent(detached, root, () => { throw new Error(MARKER); }));
  assert.equal(beginUIObservation(child, 'render'), undefined);
  await tick();
  assert.deepEqual(output.map(({ phase, code }) => [phase, code]), [['render', 'rendered']]);
  stop();
});

test('each dispatch check runs after the refusal of its own dispatch', async () => {
  const root = {};
  const output = [];
  const stop = observeUI(root, (batch) => output.push(...batch));
  for (const refused of [true, false, true]) {
    const action = { waits: true };
    // The refusal is a microtask of the dispatch, as in connectActions of src/kit.js.
    queueMicrotask(() => { if (refused) action.waits = false; });
    beginUIObservation(root, 'action').afterDispatch(() => action.waits);
  }
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(output.map(({ phase, code }) => [phase, code]), [['action', 'pending']]);
  stop();
});

test('a field gives a record only when its state changes', async () => {
  const root = {};
  const output = [];
  const stop = observeUI(root, (batch) => output.push(...batch));
  for (const [before, state] of [[undefined, 'base'], ['', 'base'], ['base', 'base'], ['changed', 'changed'], ['base', 'changed'], ['changed', 'base'], [undefined, 'stale']]) {
    beginFieldObservation(root, before, state)?.(state);
  }
  await tick();
  assert.deepEqual(output.map(({ code }) => code), ['changed', 'base', 'stale']);
  stop();
});

test('the queue marks only a refusal of an action that did not leave the device', async () => {
  const request = () => ({ id: crypto.randomUUID(), key: crypto.randomUUID(), tool: 'library.save', arguments: {} });
  let time = 1000;
  let online = false;
  let answer = async ({ id }) => ({ id, ok: false, message: 'No.' });
  const options = { principal: 'p-1', events: null, locks: null, now: () => time, maxAge: 1000, online: () => online, timeout: 50,
    send: (sent) => answer(sent) };
  const queue = new ActionQueue({ ...options, store: memoryStore() });
  await queue.load();
  const expired = queue.perform(request());
  await new Promise((done) => setTimeout(done, 5));
  time = 5000;
  online = true;
  await queue.flush();
  assert.equal(isLocalRefusal(await expired), true);
  assert.equal(isLocalRefusal(await queue.perform(request())), false);
  // After a try with no receipt, the service possibly did the action.
  answer = async () => null;
  const tried = queue.perform(request());
  await new Promise((done) => setTimeout(done, 20));
  time = 9000;
  await queue.flush();
  const late = await tried;
  assert.equal(late.ok, false);
  assert.equal(isLocalRefusal(late), false);
  queue.close();
  assert.equal(isLocalRefusal(await queue.perform(request())), true);
  const broken = new ActionQueue({ ...options, store: { ...memoryStore(), put: async () => { throw new Error(MARKER); } } });
  await broken.load();
  assert.equal(isLocalRefusal(await broken.perform(request())), true);
  broken.close();
});
