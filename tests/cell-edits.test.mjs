// The expected results come from "Typed edits" in catalog/README.md and src/components/data-grid.md, and from the record
// versions in docs/contracts/offline-queue.md (#360).
import assert from 'node:assert/strict';
import test from 'node:test';
import { memoryStore, openQueue, typedEditsError } from '../src/offline/queue.js';

const ARGS = Object.freeze({ row: 'b2', column: 'count', value: 12, shop: 'toy-1' });
const edit = (more = {}) => ({ field: 'count', row: 'b2', type: 'correction', old_value: 14, new_value: 12,
  actor: { type: 'human', id: 'staff-1' }, time: '2026-12-01T09:30:00.000Z', ...more });
const request = (more = {}) => ({ id: crypto.randomUUID(), key: crypto.randomUUID(), tool: 'stock.set_count', arguments: { ...ARGS }, edits: [edit()], ...more });
const until = async (check) => { for (let i = 0; i < 200 && !check(); i += 1) await new Promise((done) => setTimeout(done, 5)); assert.ok(check()); };

const BAD = {
  'a different row': [edit({ row: 'b3' })], 'a different column': [edit({ field: 'note' })], 'a row that is not a text': [edit({ row: 2 })],
  'no type': [edit({ type: null })], 'an unknown type': [edit({ type: 'guess' })], 'a different new value': [edit({ new_value: 13 })],
  'no change': [edit({ old_value: 12 })], 'an old value that is a list': [edit({ old_value: [1, 2] })], 'an old value with no number': [edit({ old_value: NaN })],
  'an extra key': [edit({ note: 'x' })], 'an agent': [edit({ actor: { type: 'agent', id: 'a' } })], 'a bad time': [edit({ time: 'today' })],
  'two edits': [edit(), edit()], 'an empty token': [edit({ base_revision: '' })],
};

test('the check accepts the edit of the cell that the request names', () => {
  assert.equal(typedEditsError([edit()], ARGS), '');
  assert.equal(typedEditsError([edit({ base_revision: 'r-1' })], ARGS), '');
  assert.equal(typedEditsError([edit({ old_value: '' })], ARGS), '');
  assert.equal(typedEditsError([edit({ new_value: '' })], { ...ARGS, value: '' }), '');
  for (const [name, edits] of Object.entries(BAD)) assert.notEqual(typedEditsError(edits, ARGS), '', name);
  assert.notEqual(typedEditsError([edit()], { count: 12 }), '', 'a request with no cell');
});

test('the queue keeps and sends the edit of a cell, and refuses a bad one', async () => {
  const store = memoryStore();
  const sent = [];
  let online = false;
  const options = { principal: 'staff-1', store, online: () => online, events: new EventTarget(), locks: null,
    send: async (each) => { sent.push(each); return { id: each.id, ok: true }; } };
  const before = await openQueue(options);
  for (const [name, edits] of Object.entries(BAD)) {
    assert.deepEqual(await before.perform(request({ edits })), { ok: false, message: 'The edits are not valid.' }, name);
  }
  before.perform(request());
  await until(() => before.entries.length === 1);
  const [record] = await store.all();
  assert.equal(record.version, 3);
  assert.deepEqual(record.edits, [edit()]);
  before.close();
  online = true;
  const after = await openQueue(options);
  await until(() => sent.length === 1);
  assert.deepEqual(sent[0].edits, [edit()]);
  assert.deepEqual(Object.keys(sent[0].edits[0]), Object.keys(edit()));
  after.close();
});

test('a record of version 1 or 2 with the edit of a cell is unreadable', async () => {
  const store = memoryStore();
  const open = (from) => openQueue({ principal: 'staff-1', store: from, online: () => false, events: new EventTarget(), locks: null,
    send: async () => assert.fail('a send') });
  const queue = await open(store);
  queue.perform(request());
  await until(() => queue.entries.length === 1);
  const [record] = await store.all();
  queue.close();
  for (const [version, state] of [[1, 'unreadable'], [2, 'unreadable'], [3, 'queued']]) {
    const other = memoryStore();
    await other.put({ ...record, version });
    const next = await open(other);
    assert.deepEqual(next.entries.map((entry) => entry.state), [state], String(version));
    next.close();
  }
});
