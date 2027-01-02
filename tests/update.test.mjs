// Tests of the update helper. Each expected result comes from "The update helper" in
// docs/contracts/offline-queue.md. tests/browser/update.js has the checks with real workers and two tabs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore, openQueue } from '../src/offline/queue.js';
import { watchUpdate } from '../src/offline/update.js';
import '../src/offline/worker.js';

class Worker extends EventTarget {
  constructor(version, state = 'installed') { super(); Object.assign(this, { version, state, messages: [] }); }
  postMessage(data, [port] = []) {
    this.messages.push(data.type);
    if (data.type === 'mugham-version' && this.version) port.postMessage({ version: this.version });
  }
  become(state) { this.state = state; this.dispatchEvent(new Event('statechange')); }
}

// A page with an old worker in control, and the calls that change its registration.
function page({ old = new Worker('41', 'activated'), waiting = null } = {}) {
  const registration = Object.assign(new EventTarget(), { active: old, waiting, installing: null });
  const container = Object.assign(new EventTarget(), { controller: old });
  const reports = [];
  const self = { registration, container, reports, reloads: 0 };
  self.update = watchUpdate(registration, { container, reload: () => { self.reloads += 1; },
    onState: ({ state, version, reason }) => reports.push([state, version, reason].join()) });
  self.install = (worker) => {
    worker.state = 'installing';
    registration.installing = worker;
    registration.dispatchEvent(new Event('updatefound'));
    const before = registration.waiting;
    Object.assign(registration, { installing: null, waiting: worker });
    worker.become('installed');
    before?.become('redundant');
  };
  self.control = (worker) => {
    Object.assign(registration, { active: worker, waiting: registration.waiting === worker ? null : registration.waiting });
    container.controller = worker;
    container.dispatchEvent(new Event('controllerchange'));
  };
  return self;
}
const settled = () => new Promise((done) => setTimeout(done, 20));

test('a page with no new version has the state none, and apply changes nothing', async () => {
  const self = page();
  assert.equal(self.update.state, 'none');
  assert.deepEqual(await self.update.apply(), { ok: false, reason: 'none' });
  assert.deepEqual([self.reports, self.reloads], [[], 0]);
});

test('the first worker of an application is no update', async () => {
  const self = page({ old: null });
  const first = new Worker('41');
  self.install(first);
  await settled();
  self.control(first);
  await settled();
  assert.deepEqual([self.reports, self.update.state], [[], 'none']);
});

test('each new worker gives one report, also a worker that waits at the start', async () => {
  const self = page({ waiting: new Worker('42') });
  await settled();
  self.registration.waiting.become('installed');
  self.install(new Worker('43'));
  await settled();
  assert.deepEqual(self.reports, ['waiting,42,', 'waiting,43,']);
  assert.equal(self.reloads, 0);
});

test('a worker that gives no version has an empty version', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const self = page({ waiting: new Worker('') });
  t.mock.timers.tick(1000);
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(self.reports, ['waiting,,']);
});

test('apply activates the worker and loads the page again one time after the control', async () => {
  const worker = new Worker('42');
  const self = page({ waiting: worker });
  await settled();
  const applied = self.update.apply({ check: async () => true });
  await settled();
  assert.deepEqual([worker.messages.at(-1), self.reloads, self.update.state], ['mugham-activate', 0, 'applying']);
  assert.deepEqual(await self.update.apply(), { ok: false, reason: 'applying' });
  self.control(worker);
  assert.deepEqual(await applied, { ok: true, reason: '' });
  assert.deepEqual([self.reloads, self.reports], [1, ['waiting,42,', 'applying,42,']]);
});

test('only the value true of the check permits the reload', async () => {
  for (const check of [() => false, () => undefined, () => 1, () => { throw new Error('no'); }, async () => { throw new Error('no'); }]) {
    const worker = new Worker('42');
    const self = page({ waiting: worker });
    await settled();
    assert.deepEqual(await self.update.apply({ check }), { ok: false, reason: 'check' });
    assert.deepEqual([worker.messages, self.reloads, self.reports.at(-1)], [['mugham-version'], 0, 'refused,42,check']);
  }
  await assert.rejects(page().update.apply({ check: true }), TypeError);
});

test('the guard runs again after the control, and the next apply needs no activation', async () => {
  const worker = new Worker('42');
  const self = page({ waiting: worker });
  await settled();
  let free = true;
  const applied = self.update.apply({ check: () => free });
  await settled();
  free = false;
  self.control(worker);
  assert.deepEqual(await applied, { ok: false, reason: 'check' });
  assert.deepEqual([self.reloads, self.reports.at(-1)], [0, 'refused,42,check']);
  free = true;
  assert.deepEqual(await self.update.apply({ check: () => free }), { ok: true, reason: '' });
  assert.deepEqual([self.reloads, worker.messages.filter((type) => type === 'mugham-activate').length], [1, 1]);
});

test('a queue that sends an action refuses the reload, also if the send starts during the check', async () => {
  let end;
  const queue = await openQueue({ principal: 'person-ana', store: memoryStore(), locks: null, events: null, online: () => true,
    send: () => new Promise((done) => { end = done; }) });
  const send = () => queue.perform({ id: crypto.randomUUID(), key: crypto.randomUUID(), tool: 'shop.order', arguments: { item: 'kite' } });
  const worker = new Worker('42');
  const self = page({ waiting: worker });
  await settled();
  const action = send();
  await settled();
  let asked = 0;
  assert.deepEqual(await self.update.apply({ check: () => { asked += 1; return true; } }), { ok: false, reason: 'active' });
  assert.equal(asked, 0);
  end({ ok: false });
  await action;
  await settled();
  let second;
  assert.deepEqual(await self.update.apply({ check: () => { second = send(); return true; } }), { ok: false, reason: 'active' });
  assert.ok(!worker.messages.includes('mugham-activate'));
  await settled();
  end({ ok: false });
  await second;
  queue.close();
});

test('a queue that removes an action refuses the reload until the store removed it', async () => {
  for (const way of ['cancel', 'clear', 'dismiss']) {
    const store = memoryStore();
    let end;
    const remove = store.remove.bind(store);
    store.remove = async (key) => { await new Promise((done) => { end = done; }); return remove(key); };
    let online = false;
    const queue = await openQueue({ principal: 'person-ana', store, locks: null, events: null, online: () => online,
      send: async (request) => ({ id: request.id, key: request.key, ok: false, message: 'No.' }) });
    const key = crypto.randomUUID();
    const action = queue.perform({ id: crypto.randomUUID(), key, tool: 'shop.order', arguments: { item: 'kite' } });
    await settled();
    if (way === 'dismiss') {
      online = true;
      queue.flush();
      await action;
      await settled();
    }
    const self = page();
    self.control(new Worker('42'));
    await settled();
    const removed = queue[way](key);
    assert.deepEqual(await self.update.apply(), { ok: false, reason: 'active' }, way);
    assert.deepEqual([self.reloads, (await store.all()).length], [0, 1], way);
    await settled();
    end();
    await removed;
    await settled();
    assert.deepEqual([await self.update.apply(), self.reloads], [{ ok: true, reason: '' }, 1], way);
    queue.close();
  }
});

test('a worker that a newer one replaces while the helper asks its version is not activated', async () => {
  const slow = new Worker('');
  const self = page({ waiting: slow });
  const applied = self.update.apply();
  await settled();
  self.install(new Worker('43'));
  assert.deepEqual(await applied, { ok: false, reason: 'superseded' });
  await settled();
  assert.ok(!slow.messages.includes('mugham-activate'));
  assert.deepEqual([self.reloads, self.reports], [0, ['refused,43,superseded', 'waiting,43,']]);
});

test('a newer version in the place of the applied one refuses and gives a new report', async () => {
  const self = page({ waiting: new Worker('42') });
  await settled();
  const applied = self.update.apply();
  await settled();
  self.install(new Worker('43'));
  assert.deepEqual(await applied, { ok: false, reason: 'superseded' });
  await settled();
  assert.equal(self.reports.at(-1), 'waiting,43,');
  assert.equal(self.reports.filter((item) => item.startsWith('refused') && item.endsWith('superseded')).length, 1);
  assert.equal(self.reloads, 0);
});

test('a worker that does not take control in 10 seconds refuses', async (t) => {
  const self = page({ waiting: new Worker('42') });
  await settled();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const applied = self.update.apply();
  for (let i = 0; i < 20; i += 1) await new Promise((done) => setImmediate(done));
  t.mock.timers.tick(10000);
  assert.deepEqual(await applied, { ok: false, reason: 'timeout' });
  assert.deepEqual([self.reloads, self.reports.at(-1)], [0, 'refused,42,timeout']);
});

test('a page whose worker changed through a different tab reports it and loads again only on apply', async () => {
  const worker = new Worker('42');
  const self = page({ waiting: worker });
  await settled();
  self.control(worker);
  await settled();
  assert.deepEqual([self.reports, self.reloads], [['waiting,42,', 'replaced,42,'], 0]);
  assert.deepEqual(await self.update.apply(), { ok: true, reason: '' });
  assert.equal(self.reloads, 1);
});

test('a closed helper gives no report and no reload', async () => {
  const worker = new Worker('42');
  const self = page({ waiting: worker });
  await settled();
  const applied = self.update.apply();
  await settled();
  self.update.close();
  assert.deepEqual(await applied, { ok: false, reason: 'closed' });
  assert.deepEqual(await self.update.apply(), { ok: false, reason: 'closed' });
  self.control(worker);
  await settled();
  assert.deepEqual([self.reloads, self.reports], [0, ['waiting,42,', 'applying,42,']]);
});

test('a wrong argument throws', () => {
  const { registration, container } = page();
  assert.throws(() => watchUpdate(null, { container, onState() {} }), /registration/);
  assert.throws(() => watchUpdate(registration, { container }), /onState/);
  assert.throws(() => watchUpdate(registration, { container, onState() {}, reload: 1 }), /reload/);
  assert.throws(() => watchUpdate(registration, { container: {}, onState() {} }), /container/);
});

test('the worker does a message only for a page in its scope', () => {
  const ORIGIN = 'https://app.example';
  let listener;
  let skipped = 0;
  globalThis.mughamOffline.serve({ location: { href: ORIGIN + '/app/worker.js' }, registration: { scope: ORIGIN + '/app/' },
    addEventListener: (type, value) => { if (type === 'message') listener = value; }, skipWaiting: async () => { skipped += 1; } },
  { version: '42', files: ['./'] });
  const answers = [];
  const send = (data, source) => listener({ data, source, ports: [{ postMessage: (value) => answers.push(value) }], waitUntil() {} });
  const client = (path, type = 'window') => ({ type, url: ORIGIN + path });
  for (const source of [client('/other/'), client('/app'), client('/app/', 'worker'), { type: 'window', url: 'https://other.example/app/' }, null]) {
    send({ type: 'mugham-activate' }, source);
    send({ type: 'mugham-version' }, source);
  }
  for (const data of [null, 'mugham-activate', { type: 'skip' }]) send(data, client('/app/'));
  assert.deepEqual([skipped, answers], [0, []]);
  send({ type: 'mugham-version' }, client('/app/form'));
  send({ type: 'mugham-activate' }, client('/app/form'));
  assert.deepEqual([skipped, answers], [1, [{ version: '42' }]]);
});
