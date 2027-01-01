// Tests of the offline queue. Each expected result comes from docs/contracts/offline-queue.md: a queued action
// is pending and never done, the queue sends each action one time and in order with one key, a rejection shows
// on its action, and the store holds no secret. The data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActionQueue, indexedDbStore, memoryStore, openQueue, queueFill } from '../src/offline/queue.js';
import { richTextLinkSchemes, setRichTextLinkSchemes } from '../src/render/rich-text.js';
import { ActionState } from '../src/actions/action.js';
import FIELD_REFUSAL_RECORDS from './vectors/field-refusal-records-v3.json' with { type: 'json' };

const RECORD_KEYS = ['arguments', 'key', 'label', 'message', 'order', 'owner', 'principal', 'queued', 'state', 'tool', 'tries'];
const UNREADABLE = 'A saved action that this version cannot read';
const recovery = (key) => ({ key, label: UNREADABLE, state: 'unreadable' });
const sleep = (ms = 0) => new Promise((done) => setTimeout(done, ms));
async function until(condition, what) {
  for (let i = 0; i < 200; i += 1) {
    if (await condition()) return;
    await sleep(5);
  }
  assert.fail('timeout: ' + what);
}

const request = (toolId = 'T-01', extra = {}) => ({ id: crypto.randomUUID(), key: crypto.randomUUID(), tool: 'tool.reserve',
  arguments: { tool_id: toolId }, ...extra });
const fill = (component, data) => ({ component, version: '1.0.0', data });
const paragraph = (...content) => fill('rich-paragraph', { content });
const note = (...blocks) => fill('rich-text', { blocks });
const link = (url) => fill('rich-link', { text: 'Reading list', url });
const span = (text) => fill('rich-span', { text });
const edit = (old_value, new_value) => ({ field: 'note', type: 'correction', old_value, new_value,
  actor: { type: 'human', id: 'editor' }, time: '2026-11-25T12:00:00.000Z' });

function assertFrozenTree(value) {
  assert.ok(Object.isFrozen(value));
  for (const child of Object.values(value)) {
    if (child !== null && typeof child === 'object') assertFrozenTree(child);
  }
}

// A page part that waits for a receipt. It records each detail that the queue gives.
const element = (label = 'Reserve Ladder') => ({ action: { label }, holds: [], canceled: [],
  hold(update) { this.holds.push(update); return true; }, cancel(key) { this.canceled.push(key); return true; } });

// A device with a network switch, and a service that records each request that it gets.
function device({ answer, ...options } = {}) {
  const net = { online: true, events: new EventTarget(), sent: [], store: options.store ?? memoryStore() };
  net.go = (online) => {
    net.online = online;
    net.events.dispatchEvent(new Event(online ? 'online' : 'offline'));
  };
  net.send = async (value, context) => {
    net.sent.push(value);
    return (answer ?? (() => ({ ok: true, reference: 'R-' + net.sent.length })))(value, context, net.sent.length);
  };
  net.open = (more = {}) => openQueue({ send: net.send, principal: 'member-1', store: net.store, online: () => net.online, events: net.events,
    locks: null, timeout: 200, ...options, ...more });
  return net;
}

test('an action made offline is queued and pending, and the queue sends nothing', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  const button = element();
  const first = request();
  let receipt = 'none';
  queue.perform(first, button).then((value) => { receipt = value; });
  await until(() => queue.entries.length === 1, 'the entry');
  await sleep(20);
  assert.equal(net.sent.length, 0);
  assert.equal(receipt, 'none');
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.tool, entry.label, entry.state, entry.tries, entry.message]),
    [[first.key, 'tool.reserve', 'Reserve Ladder', 'queued', 0, 'Waiting for a connection.']]);
  assert.deepEqual(button.holds.at(-1), { key: first.key, wait: 'queued', tries: 0, message: 'Waiting for a connection.' });
  assert.ok(!queue.entries.some((entry) => entry.state === 'done'));
  assert.equal((await net.store.all()).length, 1);
  queue.close();
});

test('after the device reconnects, the queue sends each action one time, in order, with its key', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  const requests = [request('T-01'), request('T-02'), request('T-03')];
  const receipts = requests.map((item) => queue.perform(item, element()));
  await until(() => queue.entries.length === 3, 'three entries');
  net.go(true);
  const got = await Promise.all(receipts);
  assert.deepEqual(net.sent.map((item) => item.arguments.tool_id), ['T-01', 'T-02', 'T-03']);
  assert.deepEqual(net.sent.map((item) => item.key), requests.map((item) => item.key));
  assert.deepEqual(got.map((item) => [item.ok, item.key, item.reference]), requests.map((item, index) => [true, item.key, 'R-' + (index + 1)]));
  assert.deepEqual(queue.entries, []);
  assert.deepEqual(await net.store.all(), []);
  queue.close();
});

test('the queue copies text lists and sends them after it opens again', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  for (const value of [[1, 'plant'], Array(1), Array(501).fill('Plant'), ['x'.repeat(161)]]) {
    const receipt = await queue.perform(request('T-01', { arguments: { plants: value } }));
    assert.deepEqual([receipt.ok, receipt.message], [false, 'The arguments are not valid.']);
  }
  const plants = ['Dune bell', 'M'.repeat(160)];
  const edits = [{ field: 'plants', type: 'judgment', old_value: [], new_value: plants,
    actor: { type: 'human', id: 'gardener' }, time: '2026-11-25T12:00:00.000Z' }];
  const saved = request('T-01', { arguments: { plants }, edits });
  void queue.perform(saved);
  await until(async () => (await net.store.all()).length === 1, 'stored action');
  plants.reverse();
  assert.deepEqual(queue.entries[0].arguments.plants, ['Dune bell', 'M'.repeat(160)]);
  assert.ok(Object.isFrozen(queue.entries[0].arguments.plants));
  queue.close();
  const reopened = await net.open();
  net.go(true);
  await until(() => net.sent.length === 1, 'sent action');
  assert.equal(net.sent[0].key, saved.key);
  assert.deepEqual(net.sent[0].arguments.plants, ['Dune bell', 'M'.repeat(160)]);
  assert.deepEqual(net.sent[0].edits[0].old_value, []);
  assert.deepEqual(net.sent[0].edits[0].new_value, ['Dune bell', 'M'.repeat(160)]);
  reopened.close();
});

test('the queue stores and sends a numeric pair and its edit', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  const arguments_ = { price: [15, 30] };
  const edits = [{ field: 'price', type: 'correction', old_value: [10, 30], new_value: [15, 30],
    actor: { type: 'human', id: 'editor' }, time: '2026-11-25T12:00:00.000Z' }];
  const outcome = queue.perform(request('T-01', { arguments: arguments_, edits }));
  await until(() => queue.entries.length === 1, 'the entry');
  assert.deepEqual(queue.entries[0].arguments.price, [15, 30]);
  assert.ok(Object.isFrozen(queue.entries[0].arguments.price));
  assert.deepEqual((await net.store.all())[0].edits, edits);
  arguments_.price[0] = 30;
  edits[0].old_value[0] = 30;
  net.go(true);
  assert.equal((await outcome).ok, true);
  assert.deepEqual(net.sent[0].arguments.price, [15, 30]);
  assert.deepEqual(net.sent[0].edits[0].old_value, [10, 30]);
  queue.close();
});

test('the queue keeps a frozen copy of a rich text argument after the link policy changes', async (t) => {
  const schemes = richTextLinkSchemes();
  t.after(() => setRichTextLinkSchemes(schemes));
  setRichTextLinkSchemes(['https:', 'http:']);
  const net = device();
  net.online = false;
  const queue = await net.open();
  const original = note(paragraph(link('http://example.org/reading')));
  const save = request('T-01', { tool: 'note.save', arguments: { note: structuredClone(original) } });
  void queue.perform(save);
  await until(() => queue.entries.length === 1, 'the rich text save');
  save.arguments.note.data.blocks[0].data.content[0].data.text = 'A later edit.';
  assert.deepEqual(queue.entries[0].arguments.note, original);
  assertFrozenTree(queue.entries[0].arguments.note);
  assert.deepEqual((await net.store.all())[0].arguments.note, original);
  queue.close();

  setRichTextLinkSchemes(['https:']);
  const reopened = await net.open();
  assert.deepEqual(reopened.entries.map((entry) => entry.key), [save.key]);
  assert.deepEqual(reopened.entries[0].arguments.note, original);
  assertFrozenTree(reopened.entries[0].arguments.note);
  net.online = true;
  await reopened.flush();
  assert.equal(net.sent[0].key, save.key);
  assert.deepEqual(net.sent[0].arguments.note, original);
  assertFrozenTree(net.sent[0].arguments.note);
  reopened.close();
});

test('a pending action with rich text of the contract version before release 1.0.0 goes out after an upgrade', async () => {
  // Decision 0008: version 1 records stay valid, and a pending action must not disappear after an upgrade of the kit.
  // An earlier kit stored each rich text node with the version 0.1.0.
  const earlier = (component, data) => ({ component, version: '0.1.0', data });
  const stored = (text) => earlier('rich-text', { blocks: [earlier('rich-paragraph', { content: [earlier('rich-span', { text })] })] });
  const net = device();
  net.online = false;
  const queue = await net.open();
  const save = request('T-01', { tool: 'note.save', arguments: { note: stored('A new note.') },
    edits: [edit(stored('An old note.'), stored('A new note.'))] });
  void queue.perform(save);
  await until(() => queue.entries.length === 1, 'the stored save');
  assert.equal(queue.entries[0].state, 'queued');
  queue.close();

  const reopened = await net.open();
  assert.deepEqual(reopened.entries.map((entry) => [entry.key, entry.state]), [[save.key, 'queued']]);
  net.online = true;
  await reopened.flush();
  assert.equal(net.sent.length, 1);
  assert.equal(net.sent[0].key, save.key);
  assert.deepEqual(net.sent[0].arguments.note, stored('A new note.'));
  assert.deepEqual(net.sent[0].edits[0].old_value, stored('An old note.'));
  reopened.close();
});

test('the queue keeps and sends a typed rich text edit after the link policy changes', async (t) => {
  const schemes = richTextLinkSchemes();
  t.after(() => setRichTextLinkSchemes(schemes));
  setRichTextLinkSchemes(['https:', 'http:']);
  const net = device();
  net.online = false;
  const queue = await net.open();
  const old = note(paragraph(link('http://example.org/old')));
  const next = note(paragraph(link('http://example.org/reading')));
  const expected = edit(old, next);
  const change = structuredClone(expected);
  const save = request('T-01', { tool: 'note.save', arguments: { note: structuredClone(next) }, edits: [change] });
  void queue.perform(save);
  await until(() => queue.entries.length === 1, 'the typed rich text edit');
  change.old_value.data.blocks.length = 0;
  change.new_value.data.blocks.length = 0;
  assert.deepEqual((await net.store.all())[0].edits, [expected]);
  queue.close();

  setRichTextLinkSchemes(['https:']);
  const reopened = await net.open();
  assert.deepEqual(reopened.entries.map((entry) => entry.key), [save.key]);
  net.online = true;
  await reopened.flush();
  assert.deepEqual(net.sent[0].edits, [expected]);
  assertFrozenTree(net.sent[0].edits[0].old_value);
  assertFrozenTree(net.sent[0].edits[0].new_value);
  reopened.close();
});

test('the queue sends one action at a time', async () => {
  let flying = 0;
  let most = 0;
  const net = device({ answer: async () => {
    flying += 1;
    most = Math.max(most, flying);
    await sleep(10);
    flying -= 1;
    return { ok: true };
  } });
  const queue = await net.open();
  await Promise.all([queue.perform(request('T-01')), queue.perform(request('T-02')), queue.perform(request('T-03'))]);
  assert.equal(most, 1);
  assert.deepEqual(net.sent.map((item) => item.arguments.tool_id), ['T-01', 'T-02', 'T-03']);
  queue.close();
});

test('two online events and a flush during a try send no duplicate', async () => {
  const net = device({ answer: async () => {
    await sleep(20);
    return { ok: true };
  } });
  net.online = false;
  const queue = await net.open();
  const receipts = [queue.perform(request('T-01')), queue.perform(request('T-02'))];
  await until(() => queue.entries.length === 2, 'two entries');
  net.go(true);
  net.go(true);
  queue.flush();
  await sleep(5);
  queue.flush();
  await Promise.all(receipts);
  await queue.flush();
  assert.deepEqual(net.sent.map((item) => item.arguments.tool_id), ['T-01', 'T-02']);
  queue.close();
});

test('a try with no receipt stays pending as stalled, and a retry has the same key and a new id', async () => {
  const net = device({ answer: (value, context, count) => {
    if (count === 1) throw new Error('The connection closed.');
    return { ok: true, reference: 'R-9' };
  } });
  const queue = await net.open();
  const button = element();
  const first = request();
  let receipt = 'none';
  const promise = queue.perform(first, button).then((value) => { receipt = value; return value; });
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled state');
  assert.equal(receipt, 'none');
  assert.deepEqual(button.holds.at(-1), { key: first.key, wait: 'stalled', tries: 1, message: 'No receipt came back.' });
  // The queue stops at the action with no receipt. A later action waits behind it.
  const later = queue.perform(request('T-02'), element());
  await promise;
  await later;
  assert.equal(net.sent.length, 3);
  assert.deepEqual(net.sent.map((item) => item.key), [first.key, first.key, net.sent[2].key]);
  assert.notEqual(net.sent[0].id, net.sent[1].id);
  assert.deepEqual([receipt.ok, receipt.key, receipt.reference], [true, first.key, 'R-9']);
  queue.close();
});

test('a retry of a person sends a stalled action again and gives the same promise', async () => {
  let fail = true;
  const net = device({ answer: () => {
    if (fail) throw new Error('The connection closed.');
    return { ok: true };
  } });
  const queue = await net.open();
  const first = request();
  const promise = queue.perform(first, element());
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled state');
  fail = false;
  // The element sends a new request for the retry: the same key and a new id.
  const again = queue.perform({ ...first, id: crypto.randomUUID() }, element());
  assert.equal(again, promise);
  assert.deepEqual(await promise, { id: first.id, key: first.key, ok: true, message: '', reference: '' });
  assert.equal(net.sent.length, 2);
  assert.ok(net.sent.every((item) => item.key === first.key));
  queue.close();
});

test('a try with no answer in the time limit is stalled, and its signal aborts', async () => {
  let signal = null;
  const net = device({ timeout: 20, answer: (value, context) => {
    signal = context.signal;
    return new Promise(() => {});
  } });
  const queue = await net.open();
  queue.perform(request(), element());
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled state');
  assert.equal(signal.aborted, true);
  assert.equal(queue.entries[0].tries, 1);
  queue.close();
});

test('a result that is not a valid receipt is no receipt', async () => {
  for (const value of [null, 'ok', { ok: 'yes' }, { ok: true, id: 'other' }, { ok: true, key: 'other' },
    { ok: true, id: undefined }, { ok: true, key: undefined },
    { ok: true, message: 'm'.repeat(201) }, { ok: true, reference: 'r'.repeat(81) }]) {
    const net = device({ answer: () => value });
    const queue = await net.open();
    queue.perform(request(), element());
    await until(() => queue.entries[0]?.state === 'stalled', 'the stalled state for ' + JSON.stringify(value));
    queue.close();
  }
});

test('null text in a receipt leaves the stored record pending', async (t) => {
  for (const field of ['message', 'reference']) {
    await t.test(field, async () => {
      const net = device({ answer: () => ({ ok: true, [field]: null }) });
      const queue = await net.open();
      const first = request();
      queue.perform(first, element());
      await until(() => net.sent.length === 1, 'the try');
      await queue.flush();
      assert.equal(queue.entries[0]?.state, 'stalled');
      assert.deepEqual((await net.store.all()).map((record) => [record.key, record.state]), [[first.key, 'stalled']]);
      queue.close();
    });
  }
});

test('a rejection of a queued action shows on that action', async () => {
  const net = device({ answer: (value) => (value.arguments.tool_id === 'T-02'
    ? { ok: false, message: 'The tool T-02 is already reserved.' } : { ok: true }) });
  net.online = false;
  const queue = await net.open();
  const receipts = [queue.perform(request('T-01'), element()), queue.perform(request('T-02'), element('Reserve Drill'))];
  await until(() => queue.entries.length === 2, 'two entries');
  net.go(true);
  const [done, rejected] = await Promise.all(receipts);
  assert.equal(done.ok, true);
  assert.deepEqual([rejected.ok, rejected.message], [false, 'The tool T-02 is already reserved.']);
  assert.deepEqual(queue.entries, []);
  queue.close();
});

test('the proposed version 3 record cases have their expected entry states', async () => {
  for (const { name, record, state } of FIELD_REFUSAL_RECORDS.cases) {
    const store = memoryStore();
    await store.put(record);
    const queue = await openQueue({ send: async () => assert.fail('the offline fixture sent a request'), principal: record.principal,
      store, online: () => false, events: new EventTarget(), locks: null });
    assert.deepEqual(queue.entries.map((entry) => entry.state), [state], name);
    if (state === 'rejected') assert.deepEqual(queue.entries[0].fields, record.fields, name);
    queue.close();
  }
});

test('the queue refuses stored address accessors without reading them', async () => {
  const record = structuredClone(FIELD_REFUSAL_RECORDS.cases[0].record);
  let reads = 0;
  Object.defineProperty(record, 'sent_fields', { enumerable: true, get() { reads += 1; return ['shelf']; } });
  const store = {
    all: async () => [record],
    put: async () => assert.fail('the invalid record was adopted'),
    remove: async () => assert.fail('the invalid record was removed'),
  };
  const queue = await openQueue({ send: async () => assert.fail('the invalid record was sent'), principal: record.principal,
    store, online: () => false, events: new EventTarget(), locks: null });
  assert.deepEqual(queue.entries.map((entry) => entry.state), ['unreadable']);
  assert.equal(reads, 0);
  queue.close();
});

test('a queued form card can retain all 400 sent field names', async () => {
  const names = Array.from({ length: 400 }, (_, index) => 'field_' + index);
  const editable = Object.fromEntries(names.map((name) => [name, name]));
  const values = Object.fromEntries(names.map((name) => [name, 1]));
  const action = new ActionState();
  assert.deepEqual(action.bind({ tool: 'library.save', editable }), []);
  const request = action.start(values, false, undefined, 'form');
  assert.ok(request);
  const net = device();
  net.online = false;
  const queue = await net.open();
  queue.perform(request);
  await until(() => queue.entries.length === 1, 'the large form card record');
  const [record] = await net.store.all();
  assert.equal(record.version, 3);
  assert.deepEqual(record.sent_fields, names);
  assert.equal(net.sent.length, 0);
  queue.close();
});

test('a form receipt uses its persisted submitted field list after restart', async () => {
  const action = new ActionState();
  action.bind({ tool: 'library.save', arguments: { loan_id: 'L-1' }, editable: { shelf: 'Shelf', due_date: 'Due date' } });
  const request = action.start({ shelf: 'C-2', due_date: '2026-12-31' }, false, undefined, 'form');
  const fields = [{ field: 'shelf', code: 'range', message: 'Use shelf A1 to F9.' },
    { field: 'due_date', code: 'date-range', message: 'Give a later date.' }];
  const net = device({ answer: (_request, _context, count) => ({ ok: false, message: 'Review the fields.',
    fields: count === 1 ? [{ field: 'loan_id', code: 'range', message: 'Wrong address.' }] : fields }) });
  net.online = false;
  const before = await net.open();
  before.perform(request);
  await until(() => before.entries.length === 1, 'the form record');
  const [stored] = await net.store.all();
  assert.equal(stored.version, 3);
  assert.deepEqual(stored.sent_fields, ['shelf', 'due_date']);
  assert.equal(Object.hasOwn(request, 'sent_fields'), false);
  before.close();

  const after = await net.open();
  await after.flush();
  assert.equal(net.sent.length, 0);
  net.go(true);
  await until(() => after.entries[0]?.state === 'stalled', 'the unknown field is refused');
  assert.equal(net.sent.length, 1);
  assert.equal(after.entries[0].fields, undefined);
  assert.equal(net.sent[0].key, request.key);
  assert.equal(Object.hasOwn(net.sent[0], 'sent_fields'), false);
  assert.equal(after.retry(request.key), true);
  await until(() => after.entries[0]?.state === 'rejected', 'the matching receipt');
  assert.deepEqual(after.entries[0].fields, fields);
  assert.ok(Object.isFrozen(after.entries[0].fields) && after.entries[0].fields.every(Object.isFrozen));
  assert.deepEqual((await net.store.all())[0].fields, fields);
  assert.equal(net.sent[1].key, request.key);
  after.close();

  const again = await net.open();
  assert.equal(again.entries[0].state, 'rejected');
  assert.equal(again.entries[0].message, 'Review the fields.');
  assert.deepEqual(again.entries[0].fields, fields);
  assert.equal(net.sent.length, 2);
  again.close();
});

test('a persisted grid field receipt must match the exact sent cell', async () => {
  const action = new ActionState();
  action.bind({ tool: 'shelf.set', editable: { row: 'Row', column: 'Column', value: 'Value' } });
  const request = action.start({ row: 'shelf-1', column: 'count', value: 12 }, false, undefined, 'grid');
  const fields = [{ field: { row: 'shelf-1', column: 'count' }, code: 'range', message: 'Use a count from 1 to 20.' }];
  const net = device({ answer: (_request, _context, count) => ({ ok: false,
    fields: count === 1 ? [{ ...fields[0], field: { row: 'shelf-2', column: 'count' } }] : fields }) });
  net.online = false;
  const before = await net.open();
  before.perform(request);
  await until(() => before.entries.length === 1, 'the grid record');
  assert.deepEqual((await net.store.all())[0].sent_fields, [fields[0].field]);
  before.close();
  const after = await net.open();
  await after.flush();
  assert.equal(net.sent.length, 0);
  net.go(true);
  await until(() => after.entries[0]?.state === 'stalled', 'the other cell is refused');
  assert.equal(net.sent.length, 1);
  assert.equal(after.retry(request.key), true);
  await until(() => after.entries[0]?.state === 'rejected', 'the exact cell is refused');
  assert.deepEqual(after.entries[0].fields, fields);
  assert.equal(net.sent.length, 2);
  after.close();
});

test('a lower-level form name outside the field address limit keeps the ordinary queue record', async () => {
  const field = 'a'.repeat(41);
  const action = new ActionState();
  assert.deepEqual(action.bind({ tool: 'library.save', editable: { [field]: 'Label' } }), []);
  const request = action.start({ [field]: 1 }, false, undefined, 'form');
  assert.ok(request);
  const net = device();
  net.online = false;
  const queue = await net.open();
  const outcome = queue.perform(request);
  await until(() => queue.entries.length === 1, 'the ordinary record');
  await queue.flush();
  const [record] = await net.store.all();
  assert.equal(record.version, 1);
  assert.equal(Object.hasOwn(record, 'sent_fields'), false);
  assert.equal(net.sent.length, 0);
  net.go(true);
  assert.equal((await outcome).ok, true);
  assert.deepEqual(net.sent[0].arguments, request.arguments);
  assert.equal(net.sent.length, 1);
  queue.close();
});

test('a version 3 typed form without a field refusal keeps the ordinary positive receipt', async () => {
  const action = new ActionState();
  action.bind({ tool: 'library.save', editable: { insured: 'Insurance' }, unknown: { insured: 'I do not know' } });
  const request = action.start({ insured: { state: 'unknown' } }, false, undefined, 'form');
  const net = device();
  net.online = false;
  const before = await net.open();
  before.perform(request);
  await until(() => before.entries.length === 1, 'the typed form record');
  const [record] = await net.store.all();
  assert.equal(record.version, 3);
  assert.deepEqual(record.arguments.insured, { state: 'unknown' });
  assert.deepEqual(record.sent_fields, ['insured']);
  before.close();

  const after = await net.open();
  const receipts = [];
  after.watch((_entries, change) => { if (change) receipts.push(change.receipt); });
  net.go(true);
  await until(() => receipts.length === 1 && after.entries.length === 0, 'the ordinary receipt');
  assert.equal(net.sent.length, 1);
  assert.equal(net.sent[0].key, request.key);
  assert.deepEqual(net.sent[0].arguments.insured, { state: 'unknown' });
  assert.equal(Object.hasOwn(net.sent[0], 'sent_fields'), false);
  assert.equal(receipts[0].ok, true);
  assert.equal(Object.hasOwn(receipts[0], 'fields'), false);
  await until(async () => (await net.store.all()).length === 0, 'the removed record');
  after.close();
});

// The expected records come from "What the queue stores" in docs/contracts/offline-queue.md (#355).
test('a queued request keeps its revision tokens after a restart and for each try', async () => {
  const action = new ActionState();
  action.bind({ tool: 'library.update_loan', editable: { due_date: 'Due date', note: 'Note' }, typed: ['due_date'],
    editor: { type: 'human', id: 'person-ana' } });
  const request = action.start({ due_date: '2027-03-15', note: 'Call first' }, false, [{ field: 'due_date', type: 'judgment',
    old_value: '2027-03-01', time: '2027-03-01T09:30:00.000Z', base_revision: 'loan-L1-r4' }], 'form', { note: 'note-L1-r2' });
  const net = device({ answer: (_request, _context, count) => (count === 1 ? null : { ok: true }) });
  net.online = false;
  const before = await net.open();
  before.perform(request);
  await until(() => before.entries.length === 1, 'the record with tokens');
  const [record] = await net.store.all();
  assert.equal(record.version, 3);
  assert.deepEqual(record.base_revisions, { note: 'note-L1-r2' });
  assert.equal(record.edits[0].base_revision, 'loan-L1-r4');
  before.close();

  net.online = true;
  const after = await net.open();
  await until(() => after.entries[0]?.state === 'stalled', 'the first try with no receipt');
  after.retry(request.key);
  await until(() => net.sent.length === 2 && after.entries.length === 0, 'the second try');
  for (const sent of net.sent) {
    assert.equal(sent.key, request.key);
    assert.deepEqual(sent.edits, request.edits);
    assert.deepEqual(sent.base_revisions, request.base_revisions);
  }
  after.close();
});

test('the queue takes a token with no sent field list, and refuses a token that breaks a rule', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  const args = { note: 'Call first', row: 'b2', column: 'count', value: 12 };
  const ask = (more) => ({ ...request(), arguments: args, ...more });
  for (const map of [{ note: 'r-1' }, { count: 'r-1' }, { note: 'r'.repeat(128) }]) queue.perform(ask({ base_revisions: map }));
  await until(() => queue.entries.length === 3, 'the valid maps');
  const records = await net.store.all();
  assert.ok(records.every((record) => record.version === 3 && !Object.hasOwn(record, 'sent_fields')));
  const typed = { edits: [{ ...edit('Old', 'Call first'), base_revision: 'r-1' }] };
  for (const map of [{}, [], null, 'r-1', { shelf: 'r-1' }, { note: '' }, { note: 7 }, { note: 'r'.repeat(129) }]) {
    const receipt = await queue.perform(ask({ base_revisions: map }));
    assert.equal(receipt.ok, false);
    assert.equal(receipt.message, 'The revision tokens are not valid.', JSON.stringify(map));
  }
  assert.equal((await queue.perform(ask({ ...typed, base_revisions: { note: 'r-1' } }))).message, 'The revision tokens are not valid.');
  assert.equal((await queue.perform(ask({ edits: [{ ...typed.edits[0], base_revision: '' }] }))).message, 'The edits are not valid.');
  assert.equal(queue.entries.length, 3);
  queue.close();
});

test('a record of version 1 or 2 with a token, and a version 3 record with no list and no token, are unreadable', async () => {
  const good = { ...structuredClone(FIELD_REFUSAL_RECORDS.cases[0].record), base_revisions: { shelf: 'r-1' } };
  const { sent_fields: list, ...bare } = good;
  const { base_revisions: map, ...empty } = bare;
  const typed = { ...empty, edits: [{ field: 'shelf', type: 'correction', old_value: 'A-1', new_value: 'C-2',
    actor: { type: 'human', id: 'editor' }, time: '2026-11-25T12:00:00.000Z', base_revision: 'r-1' }] };
  const cases = [[good, 'queued'], [bare, 'queued'], [typed, 'queued'], [empty, 'unreadable'], [{ ...bare, version: 1 }, 'unreadable'],
    [{ ...typed, version: 1 }, 'unreadable'], [{ ...bare, base_revisions: { other: 'r-1' } }, 'unreadable']];
  for (const [record, state] of cases) {
    const store = memoryStore();
    await store.put(record);
    const queue = await openQueue({ send: async () => assert.fail('the offline fixture sent a request'), principal: record.principal,
      store, online: () => false, events: new EventTarget(), locks: null });
    assert.deepEqual(queue.entries.map((entry) => entry.state), [state], JSON.stringify(record));
    queue.close();
  }
  assert.deepEqual([list, map], [['shelf'], { shelf: 'r-1' }]);
});

test('a legacy queued request cannot acquire a sent field address from its receipt', async () => {
  const net = device({ answer: (_request, _context, count) => count === 1
    ? { ok: false, fields: [{ field: 'tool_id', code: 'range', message: 'Wrong field.' }] }
    : { ok: false, message: 'The tool is unavailable.' } });
  const queue = await net.open();
  const sent = request();
  const pending = queue.perform(sent);
  await until(() => queue.entries[0]?.state === 'stalled', 'the untrusted field list is refused');
  const [record] = await net.store.all();
  assert.equal(record.version, 1);
  assert.equal(Object.hasOwn(record, 'sent_fields'), false);
  queue.retry(sent.key);
  const receipt = await pending;
  assert.equal(receipt.ok, false);
  assert.equal(receipt.message, 'The tool is unavailable.');
  assert.equal(Object.hasOwn(receipt, 'fields'), false);
  queue.close();
});

test('after a reload, the queue takes the stored actions and sends them with the same key', async () => {
  const net = device();
  net.online = false;
  const before = await net.open();
  const first = request('T-01');
  const second = request('T-02');
  before.perform(first, element());
  before.perform(second, element('Reserve Drill'));
  await until(() => before.entries.length === 2, 'two entries');
  before.close();
  // A new queue on the same store is the page after a reload. It has no element for the stored actions.
  const changes = [];
  const after = await net.open({ send: async (value) => {
    net.sent.push(value);
    return value.arguments.tool_id === 'T-02' ? { ok: false, message: 'The tool T-02 is already reserved.' } : { ok: true };
  } });
  after.watch((entries, change) => changes.push(change));
  assert.deepEqual(after.entries.map((entry) => [entry.key, entry.label, entry.state]),
    [[first.key, 'Reserve Ladder', 'queued'], [second.key, 'Reserve Drill', 'queued']]);
  net.go(true);
  await until(() => net.sent.length === 2, 'two tries');
  await after.flush();
  assert.deepEqual(net.sent.map((item) => item.key), [first.key, second.key]);
  // The rejection of an action with no element stays until a person dismisses it.
  assert.deepEqual(after.entries.map((entry) => [entry.key, entry.state, entry.message]),
    [[second.key, 'rejected', 'The tool T-02 is already reserved.']]);
  assert.deepEqual(changes.filter(Boolean).map((change) => [change.key, change.receipt.ok]), [[first.key, true], [second.key, false]]);
  assert.equal(after.dismiss(first.key), false);
  assert.equal(after.dismiss(second.key), true);
  await until(async () => (await net.store.all()).length === 0, 'the empty store');
  after.close();
});

test('a cancel removes a waiting action, and the queue refuses a cancel of a try in flight', async () => {
  let release;
  const net = device({ answer: () => new Promise((done) => { release = () => done({ ok: true }); }) });
  net.online = false;
  const queue = await net.open();
  const button = element();
  const first = request();
  const promise = queue.perform(first, button);
  await until(() => queue.entries.length === 1, 'the entry');
  assert.equal(queue.cancel(first.key), true);
  assert.equal(await promise, null);
  // The store has no record of the action at the time of the cancel.
  assert.deepEqual(await net.store.all(), []);
  assert.deepEqual(button.canceled, [first.key]);
  assert.deepEqual(queue.entries, []);
  net.go(true);
  const second = request('T-02');
  const flying = queue.perform(second, element());
  await until(() => net.sent.length === 1, 'the try');
  assert.equal(queue.entries[0].state, 'sent');
  assert.equal(queue.cancel(second.key), false);
  assert.equal(queue.cancel('unknown'), false);
  release();
  assert.equal((await flying).ok, true);
  assert.equal(net.sent.length, 1);
  queue.close();
});

test('the store holds only the keys of the contract, and no secret of the request or of the send function', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open({ send: async (value) => {
    // The application adds its credential here. The queue never gets it.
    net.sent.push({ ...value, headers: { authorization: 'Bearer synthetic-credential' } });
    return { ok: true };
  } });
  const first = request('T-01', { headers: { authorization: 'Bearer synthetic-credential' }, token: 'synthetic-credential',
    arguments: { tool_id: 'T-01', note: 'b' },
    edits: [{ field: 'note', type: 'correction', old_value: 'a', new_value: 'b', actor: { type: 'human', id: 'person-1' }, time: '2026-11-24T10:00:00.000Z' }] });
  queue.perform(first, element());
  await until(() => queue.entries.length === 1, 'the entry');
  const [record] = await net.store.all();
  assert.deepEqual(Object.keys(record).sort(), [...RECORD_KEYS, 'edits', 'version'].sort());
  assert.deepEqual(record.arguments, { tool_id: 'T-01', note: 'b' });
  assert.ok(!JSON.stringify(await net.store.all()).includes('synthetic-credential'));
  net.go(true);
  await until(() => net.sent.length === 1, 'the try');
  await queue.flush();
  assert.ok(!JSON.stringify(await net.store.all()).includes('synthetic-credential'));
  queue.close();
});

test('the queue refuses an argument name that looks like a credential, online and offline', async () => {
  for (const online of [true, false]) {
    for (const name of ['token', 'api_key', 'apiKey', 'access_token', 'password', 'client_secret', 'authorization', 'session_cookie']) {
      const net = device();
      net.online = online;
      const queue = await net.open();
      const receipt = await queue.perform({ ...request(), arguments: { tool_id: 'T-01', [name]: 'synthetic-credential' } }, element());
      assert.deepEqual([receipt.ok, receipt.message], [false, `The queue does not keep the argument ${name}. Its name looks like a credential.`]);
      assert.equal(net.sent.length, 0);
      assert.deepEqual(await net.store.all(), []);
      queue.close();
    }
  }
});

test('the queue refuses a field of a repeated group whose name looks like a credential', async () => {
  const time = '2026-11-24T10:00:00.000Z';
  const actor = { type: 'human', id: 'person-1' };
  const group = (fields) => ({ kind: 'group', items: [{ id: 'm-1', fields }] });
  const cases = [
    // A field of an item in the argument.
    [{ tool_id: 'T-01', members: group({ name: 'Ana', api_key: 'synthetic-credential' }) }, undefined, 'api_key'],
    // A field of a removed item, which is only in its edit.
    [{ tool_id: 'T-01', members: group({ name: 'Ana' }) },
      [{ field: 'members', item: 'm-2', op: 'remove', type: 'judgment', old_value: { name: 'Bo', password: 'synthetic-credential' }, actor, time }],
      'password'],
  ];
  for (const online of [true, false]) {
    for (const [args, edits, member] of cases) {
      const net = device();
      net.online = online;
      const queue = await net.open();
      const receipt = await queue.perform({ ...request(), arguments: args, ...(edits ? { edits } : {}) }, element());
      assert.deepEqual([receipt.ok, receipt.message],
        [false, `The queue does not keep the field ${member} of the argument members. Its name looks like a credential.`]);
      assert.equal(net.sent.length, 0);
      assert.deepEqual(await net.store.all(), []);
      queue.close();
    }
  }
});

test('the queue refuses a request that is not valid and keeps nothing', async () => {
  const net = device();
  const queue = await net.open();
  const cases = [
    [null, 'The request is not valid.'],
    [{ ...request(), id: '' }, 'The request has no valid id.'],
    [{ ...request(), key: 'a b' }, 'The request has no valid key.'],
    [{ ...request(), tool: 'Tool Reserve' }, 'The tool name is not valid.'],
    [request('T-01', { file: new File(['Synthetic text'], 'note.txt') }), 'The queue cannot keep a file.'],
    [{ ...request(), arguments: { nested: { a: 1 } } }, 'The arguments are not valid.'],
    [{ ...request(), edits: [{ actor: { nested: {} } }] }, 'The edits are not valid.'],
    [{ ...request(), arguments: { note: 'n'.repeat(200001) } }, 'The action is too large for the queue.'],
  ];
  for (const [value, message] of cases) {
    assert.deepEqual(await queue.perform(value, element()), { ok: false, message });
  }
  assert.equal(net.sent.length, 0);
  assert.deepEqual(await net.store.all(), []);
  queue.close();
});

// #243: docs/contracts/offline-queue.md says that an element shows the service and the code of a refusal.
test('a receipt from the queue keeps the service and the code of the service receipt (#243)', async () => {
  const answers = [
    { ok: false, message: 'The tool is on loan', service: 'Tool library', code: 'on-loan' },
    { ok: false, code: 'on-loan' },
    { ok: true, reference: 'R-1', service: 'Tool library' },
    { ok: false, message: 'The tool is on loan' },
  ];
  const net = device({ answer: (_value, _context, count) => answers[count - 1] });
  net.online = false;
  const queue = await net.open();
  // A queued action: the receipt comes back after the device connects again.
  const first = request();
  const outcome = queue.perform(first, element());
  await until(() => queue.entries.length === 1, 'the queued action');
  net.go(true);
  assert.deepEqual(await outcome, { id: first.id, key: first.key, ok: false, message: 'The tool is on loan', reference: '',
    service: 'Tool library', code: 'on-loan' });
  // The action state of an element shows the two values after the message.
  const action = new ActionState();
  action.bind({ tool: 'tool.reserve', label: 'Reserve' });
  const sent = action.start();
  assert.equal(action.receipt(await queue.perform(sent, element())), true);
  assert.deepEqual([action.state, action.service, action.code, action.outcome], ['error', '', 'on-loan', 'Code: on-loan.']);
  // A receipt with ok: true keeps a service name. A receipt with no service and no code has no such keys.
  const third = request();
  assert.deepEqual(await queue.perform(third, element()), { id: third.id, key: third.key, ok: true, message: '', reference: 'R-1',
    service: 'Tool library' });
  const fourth = request();
  assert.deepEqual(await queue.perform(fourth, element()), { id: fourth.id, key: fourth.key, ok: false, message: 'The tool is on loan',
    reference: '' });
  assert.ok(Object.isFrozen(await outcome));
  queue.close();
});

test('a receipt with a service or a code that is not valid is no receipt (#243)', async () => {
  for (const bad of [{ service: 'S'.repeat(81) }, { code: 'C'.repeat(81) }, { service: 1 }, { code: { reason: 'on-loan' } }]) {
    const net = device({ answer: () => ({ ok: false, message: 'The tool is on loan', ...bad }) });
    const queue = await net.open();
    void queue.perform(request(), element());
    await until(() => queue.entries[0]?.state === 'stalled', 'the stalled action');
    assert.equal(queue.entries[0].message, 'No receipt came back.');
    queue.close();
  }
});

// #242: the queue checks each edit against the typed edit rules of catalog/README.md, "Typed edits".
const typedEdit = (change = {}) => ({ field: 'note', type: 'correction', old_value: 'An old note.', new_value: 'A new note.',
  actor: { type: 'human', id: 'editor' }, time: '2026-11-25T12:00:00.000Z', ...change });
const editWithout = (key) => {
  const value = typedEdit();
  delete value[key];
  return value;
};
const TYPED_ARGUMENTS = { tool_id: 'T-01', note: 'A new note.' };
// One character of two UTF-16 code units. The id limit counts characters, as the binding check does.
const WIDE = '\u{1F331}';
const BAD_EDITS = [
  ...['field', 'type', 'old_value', 'new_value', 'actor', 'time'].map((key) => [`an edit with no ${key}`, [editWithout(key)]]),
  ['an unknown edit type', [typedEdit({ type: 'guess' })]],
  ['an edit type that is not a text', [typedEdit({ type: 1 })]],
  ['an editor that is an agent', [typedEdit({ actor: { type: 'agent', id: 'agent-plan' } })]],
  ['an editor with no id', [typedEdit({ actor: { type: 'human' } })]],
  ['an editor with an empty id', [typedEdit({ actor: { type: 'human', id: '' } })]],
  ['an editor with a long id', [typedEdit({ actor: { type: 'human', id: 'x'.repeat(129) } })]],
  ['an editor with a long id of characters of two code units', [typedEdit({ actor: { type: 'human', id: WIDE.repeat(129) } })]],
  ['an editor with an extra key', [typedEdit({ actor: { type: 'human', id: 'editor', name: 'Editor' } })]],
  ['an editor that is a text', [typedEdit({ actor: 'editor' })]],
  ['two edits of one field', [typedEdit(), typedEdit({ type: 'judgment' })]],
  ['a field that the request does not send', [typedEdit({ field: 'title' })]],
  ['a field name that is not a text', [typedEdit({ field: 1 })]],
  ['a new value that is not the value of the request', [typedEdit({ new_value: 'A different note.' })]],
  ['an edit with no change', [typedEdit({ old_value: 'A new note.' })]],
  ['an edit with an extra key', [typedEdit({ reason: 'A reason.' })]],
  ['a time that is not an ISO time', [typedEdit({ time: 'today' })]],
  ['a time that is not a date', [typedEdit({ time: '2026-13-25T12:00:00.000Z' })]],
  ['an edit that is not an object', ['note']],
  ['edits that are not a list', { note: typedEdit() }],
];

test('the queue refuses a request with a typed edit that breaks the rules (#242)', async () => {
  const net = device();
  const queue = await net.open();
  for (const [name, edits] of BAD_EDITS) {
    assert.deepEqual(await queue.perform(request('T-01', { arguments: { ...TYPED_ARGUMENTS }, edits }), element()),
      { ok: false, message: 'The edits are not valid.' }, name);
  }
  assert.equal(net.sent.length, 0);
  assert.deepEqual(await net.store.all(), []);
  // The edit of the form passes, and an empty list passes. Each of the three edit types passes. An editor id of
  // 128 characters passes, also when each character has two code units.
  for (const edits of [[], ...['judgment', 'correction', 'override'].map((type) => [typedEdit({ type })]),
    ...['x'.repeat(128), WIDE.repeat(65), WIDE.repeat(128)].map((id) => [typedEdit({ actor: { type: 'human', id } })])]) {
    const receipt = await queue.perform(request('T-01', { arguments: { ...TYPED_ARGUMENTS }, edits }), element());
    assert.equal(receipt.ok, true);
    assert.deepEqual(net.sent.at(-1).edits, edits);
  }
  assert.equal(net.sent.length, 7);
  queue.close();
});

test('a stored record with a typed edit that breaks the rules shows as unreadable (#242)', async (t) => {
  const net = device();
  net.online = false;
  const before = await net.open();
  const first = request('T-01', { arguments: { ...TYPED_ARGUMENTS }, edits: [typedEdit()] });
  before.perform(first, element());
  await until(() => before.entries.length === 1, 'the stored action');
  before.close();
  const [record] = await net.store.all();
  for (const [name, edits] of BAD_EDITS) {
    await t.test(name, async () => {
      const invalid = { ...record, edits };
      await net.store.put(invalid);
      const queue = await net.open({ online: () => true });
      await queue.flush();
      assert.deepEqual(net.sent.splice(0), []);
      assert.deepEqual(queue.entries, [recovery(first.key)]);
      assert.deepEqual(await net.store.all(), [invalid]);
      queue.close();
    });
  }
  // The record of the form goes out with its edit.
  await net.store.put(record);
  const after = await net.open({ online: () => true });
  await after.flush();
  assert.deepEqual(net.sent.map((sent) => [sent.key, sent.edits]), [[first.key, [typedEdit()]]]);
  after.close();
});

test('the queue refuses invalid rich text and a rich text record over the size limit', async () => {
  const net = device();
  const queue = await net.open();
  const safe = note(paragraph(span('A note.')));
  const refusedLink = note(paragraph(link('javascript:ignored')));
  const malformed = { component: 'rich-text', version: '1.0.0' };
  const large = note(...Array.from({ length: 100 }, () => paragraph(span('x'.repeat(2000)))));
  const refusedMail = note(paragraph(link('mailto:reader@example.org,other@example.org')));
  for (const value of [refusedLink, refusedMail, malformed]) {
    assert.deepEqual(await queue.perform(request('T-01', { arguments: { note: value } })),
      { ok: false, message: 'The arguments are not valid.' });
    // The new value of an edit is the argument of the request, so the argument check refuses it first.
    assert.deepEqual(await queue.perform(request('T-01', { arguments: { note: value }, edits: [edit(safe, value)] })),
      { ok: false, message: 'The arguments are not valid.' });
    assert.deepEqual(await queue.perform(request('T-01', { arguments: { note: safe }, edits: [edit(safe, value)] })),
      { ok: false, message: 'The edits are not valid.' });
    assert.deepEqual(await queue.perform(request('T-01', { arguments: { note: safe }, edits: [edit(value, safe)] })),
      { ok: false, message: 'The edits are not valid.' });
  }
  assert.deepEqual(await queue.perform(request('T-01', { arguments: { note: large } })),
    { ok: false, message: 'The action is too large for the queue.' });
  assert.deepEqual(net.sent, []);
  assert.deepEqual(await net.store.all(), []);
  queue.close();
});

test('the queue holds 100 actions at the maximum', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  for (let i = 0; i < 100; i += 1) queue.perform(request('T-' + i));
  const receipt = await queue.perform(request('T-100'));
  assert.deepEqual(receipt, { ok: false, message: 'The device holds 100 pending actions. Wait until the device sends them.' });
  assert.equal(queue.entries.length, 100);
  queue.close();
});

test('if the store cannot keep an action, the action is not done and the queue does not send it', async () => {
  const store = { all: async () => [], put: async () => { throw new Error('The disk is full.'); }, remove: async () => {} };
  const net = device({ store });
  const queue = await net.open();
  assert.deepEqual(await queue.perform(request(), element()), { ok: false, message: 'The device cannot keep the action.' });
  assert.equal(net.sent.length, 0);
  assert.deepEqual(queue.entries, []);
  queue.close();
});

test('if the store cannot give its records, the queue does not open', async () => {
  const store = { all: async () => { throw new Error('The database is blocked.'); }, put: async () => {}, remove: async () => {} };
  await assert.rejects(openQueue({ send: async () => ({ ok: true }), principal: 'member-1', store, locks: null, events: null }), /blocked/);
  assert.throws(() => new ActionQueue({ store, principal: 'member-1' }), /send/);
  assert.throws(() => new ActionQueue({ send: async () => null, principal: 'member-1', store: {} }), /store/);
  assert.throws(() => new ActionQueue({ send: async () => null, principal: 'member-1', store, name: 'Not Valid' }), /name/);
  // The application must name the principal. The queue has no default.
  for (const principal of [undefined, '', 7, 'p'.repeat(129)]) {
    assert.throws(() => new ActionQueue({ send: async () => null, store, principal }), /principal/);
  }
  assert.throws(() => indexedDbStore('actions', null), /IndexedDB/);
});

test('a queue takes and sends only the records of its principal', async () => {
  const net = device();
  net.online = false;
  const first = await net.open({ principal: 'member-1' });
  const mine = request('T-01');
  first.perform(mine, element());
  await until(() => first.entries.length === 1, 'the entry');
  assert.equal((await net.store.all())[0].principal, 'member-1');
  first.close();
  // A different person signs in on the same device. The send function now adds the credentials of that person.
  const second = await net.open({ principal: 'member-2' });
  assert.deepEqual(second.entries, []);
  const other = request('T-03');
  const receipt = second.perform(other, element());
  net.go(true);
  assert.equal((await receipt).ok, true);
  await second.flush();
  assert.deepEqual(net.sent.map((item) => item.key), [other.key]);
  // The record of the first person stays in the store, and no queue of a different person sends it.
  assert.deepEqual((await net.store.all()).map((record) => [record.key, record.principal]), [[mine.key, 'member-1']]);
  second.close();
  // The first person signs in again. Then the queue sends the action of that person.
  const again = await net.open({ principal: 'member-1' });
  await until(() => net.sent.length === 2, 'the try of the first person');
  await again.flush();
  assert.deepEqual(net.sent.map((item) => item.key), [other.key, mine.key]);
  assert.deepEqual(await net.store.all(), []);
  again.close();
});

test('a record with no principal, or with a principal that is not valid, is not sent', async () => {
  const net = device();
  net.online = false;
  const before = await net.open();
  const first = request('T-01');
  before.perform(first, element());
  await until(() => before.entries.length === 1, 'the entry');
  before.close();
  const [record] = await net.store.all();
  for (const principal of [undefined, '', 7]) {
    const changed = { ...record, principal };
    if (principal === undefined) delete changed.principal;
    await net.store.put(changed);
    net.online = true;
    const queue = await net.open();
    await queue.flush();
    assert.deepEqual(queue.entries, []);
    assert.equal(net.sent.length, 0);
    queue.close();
  }
});

test('after a cancel of the stalled first action, the queue sends the next action', async () => {
  const net = device({ answer: (value) => {
    if (value.arguments.tool_id === 'T-01') throw new Error('The connection closed.');
    return { ok: true };
  } });
  const queue = await net.open();
  const first = request('T-01');
  const second = request('T-02');
  const stalled = queue.perform(first, element());
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled state');
  const button = element('Reserve Drill');
  const waiting = queue.perform(second, button);
  await until(() => queue.entries.length === 2 && net.sent.length >= 2, 'the second entry and the second try');
  await queue.flush();
  // The first action stopped the queue again. The second action waits behind it and shows no try in flight.
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state, entry.message]),
    [[first.key, 'stalled', 'No receipt came back.'], [second.key, 'queued', 'Waiting for an earlier action.']]);
  assert.equal(queue.cancel(first.key), true);
  assert.equal(await stalled, null);
  assert.equal((await waiting).ok, true);
  assert.deepEqual(net.sent.at(-1).key, second.key);
  assert.deepEqual(queue.entries, []);
  queue.close();
});

test('the first action shows a try in flight only while a flush runs', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open();
  const first = request('T-01');
  queue.perform(first, element());
  await until(() => queue.entries.length === 1, 'the entry');
  // The device is online again, but the queue got no online event. No try is in flight, so the action still waits.
  net.online = true;
  assert.deepEqual(queue.entries.map((entry) => [entry.state, entry.message]), [['queued', 'Waiting for a connection.']]);
  assert.equal(queue.retry(first.key), true);
  await queue.flush();
  assert.equal(net.sent.length, 1);
  queue.close();
});

// A store with changed methods. Each other method goes to the base store.
const storeWith = (base, over) => ({ all: () => base.all(), put: (record) => base.put(record), remove: (key) => base.remove(key), ...over });

test('a cancel is complete only after the store removed the record, and the queue sends nothing in that time', async () => {
  const base = memoryStore();
  let removal;
  const store = storeWith(base, { remove: (key) => new Promise((done) => { removal = () => done(base.remove(key)); }) });
  const net = device({ store });
  net.online = false;
  const queue = await net.open();
  const buttons = [element(), element('Reserve Drill')];
  const requests = [request('T-01'), request('T-02')];
  const receipts = requests.map((item, index) => queue.perform(item, buttons[index]));
  let first = 'none';
  receipts[0].then((value) => { first = value; });
  await until(() => queue.entries.length === 2, 'two entries');
  assert.equal(queue.cancel(requests[0].key), true);
  // A second cancel of the same action starts nothing.
  assert.equal(queue.cancel(requests[0].key), false);
  net.go(true);
  await queue.flush();
  await sleep(20);
  // The store still has the record. The action is pending, not canceled, and no request left the device.
  assert.equal(first, 'none');
  assert.deepEqual(buttons[0].canceled, []);
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state]), requests.map((item) => [item.key, 'queued']));
  assert.equal(net.sent.length, 0);
  removal();
  assert.equal(await receipts[0], null);
  assert.deepEqual(buttons[0].canceled, [requests[0].key]);
  // After the cancel, the queue continues with the next action.
  assert.equal((await receipts[1]).ok, true);
  assert.deepEqual(net.sent.map((item) => item.key), [requests[1].key]);
  queue.close();
});

test('if the store cannot remove a canceled action, the action stays pending and shows no cancel', async () => {
  const base = memoryStore();
  let broken = true;
  const store = storeWith(base, { remove: async (key) => {
    if (broken) throw new Error('The store is read-only.');
    return base.remove(key);
  } });
  const net = device({ store });
  net.online = false;
  const queue = await net.open();
  const button = element();
  const first = request();
  let receipt = 'none';
  const promise = queue.perform(first, button);
  promise.then((value) => { receipt = value; });
  await until(() => queue.entries.length === 1, 'the entry');
  queue.cancel(first.key);
  await until(() => queue.entries[0].message === 'The device cannot remove the action. Try again.', 'the message');
  // No cancel shows: the store still has the record, so a reload sends the action.
  assert.equal(receipt, 'none');
  assert.deepEqual(button.canceled, []);
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state]), [[first.key, 'queued']]);
  assert.deepEqual(button.holds.at(-1), { key: first.key, wait: 'queued', tries: 0, message: 'The device cannot remove the action. Try again.' });
  assert.deepEqual((await base.all()).map((record) => record.key), [first.key]);
  assert.equal(await queue.clear(), 0);
  assert.equal(queue.entries.length, 1);
  // The store works again. The second cancel removes the record, and then the cancel shows.
  broken = false;
  assert.equal(queue.cancel(first.key), true);
  assert.equal(await promise, null);
  assert.deepEqual(button.canceled, [first.key]);
  assert.deepEqual(await base.all(), []);
  net.go(true);
  await queue.flush();
  assert.equal(net.sent.length, 0);
  queue.close();
});

test('a queue that closes during the store write of a try sends nothing', async () => {
  // Expected: after a sign-out, the send function can have the credentials of a different person. The queue
  // reads its closed state again after the store write, so the request does not leave the device.
  const base = memoryStore();
  let write;
  const waits = [];
  const store = storeWith(base, { put: (record) => (record.state === 'sent'
    ? new Promise((done) => { waits.push(record.key); write = () => done(base.put(record)); }) : base.put(record)) });
  const net = device({ store });
  const queue = await net.open();
  const first = request();
  queue.perform(first, element());
  await until(() => waits.length === 1, 'the store write of the try');
  queue.close();
  write();
  await queue.flush();
  await sleep(20);
  assert.equal(net.sent.length, 0);
  // The record stays for its principal as it was before the try.
  assert.deepEqual((await base.all()).map((record) => [record.key, record.state, record.tries]), [[first.key, 'queued', 0]]);
  const other = await openQueue({ send: net.send, principal: 'member-2', store: base, online: () => true, events: net.events, locks: null });
  await other.flush();
  assert.equal(net.sent.length, 0);
  other.close();
  const again = await openQueue({ send: net.send, principal: 'member-1', store: base, online: () => true, events: net.events, locks: null });
  await until(() => net.sent.length === 1, 'the try of the same person');
  assert.equal(net.sent[0].key, first.key);
  await again.flush();
  again.close();
});

test('the send function gets the principal of the queue', async () => {
  const seen = [];
  const net = device({ answer: (value, context) => {
    seen.push([context.principal, context.signal instanceof AbortSignal]);
    return { ok: true };
  } });
  const queue = await net.open();
  assert.equal((await queue.perform(request(), element())).ok, true);
  assert.deepEqual(seen, [['member-1', true]]);
  queue.close();
});

// #235: docs/contracts/offline-queue.md, "The age limit". The times are synthetic.
const DAY = 24 * 60 * 60 * 1000;
const TOO_OLD = 'The action waited too long. The device did not send it.';
const TOO_OLD_AFTER_TRY = 'The action waited too long. The device does not send it again.';
// A device with a clock that the test moves.
function clockDevice(options = {}) {
  const net = device(options);
  net.time = Date.parse('2026-11-01T10:00:00.000Z');
  const open = net.open;
  net.open = (more = {}) => open({ now: () => net.time, ...more });
  return net;
}

test('the send function gets the queue time of each try (#235)', async () => {
  const seen = [];
  const net = clockDevice({ answer: (value, context, count) => {
    seen.push(context.queued);
    return count === 1 ? null : { ok: true };
  } });
  net.online = false;
  const queue = await net.open();
  const promise = queue.perform(request(), element());
  await until(() => queue.entries.length === 1, 'the entry');
  // The device connects 2 hours later. The first try gets no receipt, and a person tries again 1 hour later.
  net.time += 2 * 60 * 60 * 1000;
  net.go(true);
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled action');
  net.time += 60 * 60 * 1000;
  assert.equal(queue.retry(queue.entries[0].key), true);
  assert.equal((await promise).ok, true);
  assert.deepEqual(seen, ['2026-11-01T10:00:00.000Z', '2026-11-01T10:00:00.000Z']);
  queue.close();
});

test('a queue with an age limit does not send an action that is older (#235)', async () => {
  const net = clockDevice({ maxAge: DAY });
  net.online = false;
  const queue = await net.open();
  const button = { ...element('Reserve Drill'), isConnected: true };
  const [first, second, third] = [request('T-01'), request('T-02'), request('T-03')];
  const noElement = queue.perform(first);
  const shown = queue.perform(second, button);
  await until(() => queue.entries.length === 2, 'the two entries');
  // The third action is exactly 1 day old when the device connects. The first two are older.
  net.time += 1;
  const atLimit = queue.perform(third, element());
  await until(() => queue.entries.length === 3, 'the third entry');
  net.time += DAY;
  net.go(true);
  assert.deepEqual([(await noElement).ok, (await noElement).message], [false, TOO_OLD]);
  assert.deepEqual([(await shown).ok, (await shown).message], [false, TOO_OLD]);
  assert.equal((await atLimit).ok, true);
  assert.deepEqual(net.sent.map((value) => value.key), [third.key]);
  // An element shows the refusal of its action. The action with no element stays until a person dismisses it.
  await until(() => queue.entries.length === 1, 'one entry');
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state, entry.message, entry.tries]), [[first.key, 'rejected', TOO_OLD, 0]]);
  assert.deepEqual((await net.store.all()).map((record) => [record.key, record.state, record.message]), [[first.key, 'rejected', TOO_OLD]]);
  // The queue view gives the message and only the dismiss exit of a rejected action.
  assert.deepEqual(queueFill('Waiting actions', queue.entries).data.actions.map((row) => [row.data.state, row.data.message]), [['rejected', TOO_OLD]]);
  assert.equal(queue.cancel(first.key), false);
  assert.equal(queue.retry(first.key), false);
  assert.equal(queue.dismiss(first.key), true);
  assert.deepEqual(queue.entries, []);
  assert.deepEqual(await net.store.all(), []);
  queue.close();
});

test('after a long time, a queue with an age limit sends no old stored record, also offline (#235)', async () => {
  // Synthetic example: a person queues an approval offline on a shared device and comes back after 30 days.
  const net = clockDevice();
  net.online = false;
  const before = await net.open();
  const old = request('T-01', { tool: 'ticket.approve' });
  before.perform(old);
  await until(() => before.entries.length === 1, 'the entry');
  before.close();
  net.time += 30 * DAY;
  const queue = await net.open({ maxAge: 7 * DAY });
  // The device is offline, and the old action already shows that it does not go out.
  await until(() => queue.entries[0]?.state === 'rejected', 'the old action');
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state, entry.message]), [[old.key, 'rejected', TOO_OLD]]);
  const fresh = request('T-02');
  const promise = queue.perform(fresh, element());
  net.go(true);
  assert.equal((await promise).ok, true);
  assert.deepEqual(net.sent.map((value) => value.key), [fresh.key]);
  // A later queue of the same person does not send the action either.
  queue.close();
  const later = await net.open({ maxAge: 7 * DAY });
  await later.flush();
  assert.deepEqual(net.sent.map((value) => value.key), [fresh.key]);
  assert.deepEqual(later.entries.map((entry) => [entry.key, entry.state, entry.message]), [[old.key, 'rejected', TOO_OLD]]);
  assert.equal(later.dismiss(old.key), true);
  later.close();
});

test('a stalled action that gets older than the age limit does not go out again (#235)', async () => {
  const net = clockDevice({ maxAge: DAY, answer: () => null });
  const queue = await net.open();
  const first = request('T-01');
  const promise = queue.perform(first, element());
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled action');
  assert.equal(net.sent.length, 1);
  net.time += DAY + 1;
  assert.equal(queue.retry(first.key), true);
  // The service possibly got the first try. The message says that the device does not try again.
  assert.deepEqual([(await promise).ok, (await promise).message], [false, TOO_OLD_AFTER_TRY]);
  assert.equal(net.sent.length, 1);
  assert.deepEqual(queue.entries, []);
  queue.close();
});

test('with no age limit, the queue sends an old record, and a queue time after the clock is not old (#235)', async () => {
  const net = clockDevice();
  net.online = false;
  const queue = await net.open();
  const first = request('T-01');
  const promise = queue.perform(first, element());
  await until(() => queue.entries.length === 1, 'the entry');
  net.time += 400 * DAY;
  net.go(true);
  assert.equal((await promise).ok, true);
  queue.close();
  // The clock of the device went back 2 days after the action came in. The queue cannot know the age.
  const back = clockDevice({ maxAge: DAY });
  back.online = false;
  const other = await back.open();
  const second = other.perform(request('T-02'), element());
  await until(() => other.entries.length === 1, 'the entry');
  back.time -= 2 * DAY;
  back.go(true);
  assert.equal((await second).ok, true);
  other.close();
});

test('openQueue refuses an age limit that is not a number of milliseconds above 0 (#235)', async () => {
  const net = device();
  for (const maxAge of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '86400000', null, true, {}]) {
    await assert.rejects(net.open({ maxAge }), { name: 'TypeError', message: 'maxAge: a number of milliseconds above 0' });
  }
  const queue = await net.open({ maxAge: undefined });
  assert.equal((await queue.perform(request(), element())).ok, true);
  queue.close();
});

test('an action that gets too old during the store write of its try does not go out (#235)', async () => {
  const net = clockDevice({ maxAge: DAY });
  const put = net.store.put;
  // The store write of the try takes more than 1 day, for example because the page sleeps.
  net.store.put = async (record) => {
    if (record.state === 'sent') net.time += DAY + 1;
    return put(record);
  };
  const queue = await net.open();
  const first = request('T-01');
  const receipt = await queue.perform(first);
  assert.deepEqual([receipt.ok, receipt.message], [false, TOO_OLD]);
  assert.deepEqual(net.sent, []);
  // The action did not leave the device, so the try does not count.
  await until(() => queue.entries[0]?.state === 'rejected', 'the old action');
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.message, entry.tries]), [[first.key, TOO_OLD, 0]]);
  assert.deepEqual((await net.store.all()).map((record) => [record.state, record.tries]), [['rejected', 0]]);
  queue.close();
});

test('a clear during the refusal of old actions removes them, and the refusal does not bring them back (#235)', async () => {
  const net = clockDevice({ maxAge: DAY });
  net.online = false;
  const queue = await net.open();
  queue.perform(request('T-01'));
  queue.perform(request('T-02'));
  await until(() => queue.entries.length === 2, 'the two entries');
  net.time += DAY + 1;
  // The store write of the first refusal waits.
  const put = net.store.put;
  let waits = false;
  let release;
  const gate = new Promise((done) => { release = done; });
  net.store.put = async (record) => {
    if (record.state === 'rejected' && !waits) {
      waits = true;
      await gate;
    }
    return put(record);
  };
  const pass = queue.flush();
  await until(() => waits, 'the write of the first refusal');
  // A person signs out in that time. Clear removes the two actions.
  assert.equal(await queue.clear(), 2);
  assert.deepEqual([queue.entries, await net.store.all()], [[], []]);
  release();
  await pass;
  await queue.flush();
  assert.deepEqual([queue.entries, await net.store.all()], [[], []]);
  queue.close();
});

// #265: docs/contracts/offline-queue.md, "The retention time", and docs/decisions/0012-queue-retention.md.
const storedKeys = async (net) => (await net.store.all()).map((record) => record.key).sort();

test('a queue with a retention time removes the old records of a different person and sends nothing (#265)', async () => {
  // Synthetic example: member A queues a reservation on the tablet at the front desk and does not come back.
  const net = clockDevice();
  net.online = false;
  const first = await net.open({ principal: 'member-a' });
  const old = request('T-01');
  first.perform(old);
  await until(() => first.entries.length === 1, 'the entry');
  first.close();
  // After 10 days the record is not old. A queue of member B with a retention time of 30 days leaves it.
  net.time += 10 * DAY;
  const early = await net.open({ principal: 'member-b', retention: 30 * DAY });
  await early.flush();
  assert.deepEqual(await storedKeys(net), [old.key]);
  early.close();
  // After 31 days, a queue with no retention time removes nothing. This is the default.
  net.time += 21 * DAY;
  const plain = await net.open({ principal: 'member-b' });
  await plain.flush();
  assert.deepEqual(await storedKeys(net), [old.key]);
  plain.close();
  // A queue with the retention time removes the record when it loads, also offline. It shows nothing of it.
  const seen = [];
  const queue = new ActionQueue({ send: net.send, principal: 'member-b', store: net.store, online: () => net.online, events: net.events,
    locks: null, timeout: 200, now: () => net.time, retention: 30 * DAY });
  queue.watch((entries) => seen.push(...entries));
  await queue.load();
  await queue.flush();
  assert.deepEqual(await storedKeys(net), []);
  assert.deepEqual([queue.entries, seen], [[], []]);
  net.go(true);
  await queue.flush();
  assert.deepEqual(net.sent, []);
  queue.close();
  // Member A signs in again. The action is not in the queue, and nothing goes out.
  const again = await net.open({ principal: 'member-a' });
  await again.flush();
  assert.deepEqual([again.entries, net.sent], [[], []]);
  again.close();
});

test('a queue with a retention time does not remove the record of a live queue (#265)', async () => {
  const locks = fakeLocks();
  const net = clockDevice();
  net.online = false;
  const one = await net.open({ principal: 'member-a', locks });
  const first = request('T-01');
  one.perform(first, element());
  await until(() => one.entries.length === 1, 'the entry');
  net.time += 31 * DAY;
  // A second page of a different person is open at the same time. The owner of the record holds its lock.
  const two = await net.open({ principal: 'member-b', locks, retention: 30 * DAY });
  await two.flush();
  assert.deepEqual(await storedKeys(net), [first.key]);
  assert.equal(one.entries.length, 1);
  // The first page closes. Then no live queue has the record, and the second page removes it.
  one.close();
  await sleep(5);
  await two.flush();
  assert.deepEqual(await storedKeys(net), []);
  assert.deepEqual([two.entries, net.sent], [[], []]);
  two.close();
});

test('a queue keeps a pending action of its principal and removes its old rejected and unreadable records (#265)', async () => {
  const net = clockDevice({ answer: (value) => (value.arguments.tool_id === 'T-02'
    ? { ok: false, message: 'The tool T-02 is already reserved.' } : { ok: true }) });
  const before = await net.open();
  const refused = request('T-02');
  assert.equal((await before.perform(refused)).ok, false);
  await until(() => before.entries[0]?.state === 'rejected', 'the rejection');
  net.go(false);
  const pending = request('T-01');
  before.perform(pending);
  await until(() => before.entries.length === 2, 'the pending action');
  before.close();
  const queued = new Date(net.time).toISOString();
  // An unreadable record of the same person, with a queue time.
  await net.store.put({ key: 'bad-1', principal: 'member-1', queued, tool: 'not a tool name' });
  // Three records with no known age: no queue time, a queue time that is not valid, and a queue time after the clock.
  await net.store.put({ key: 'bad-2', principal: 'member-1' });
  await net.store.put({ key: 'bad-3', principal: 'member-9', queued: 'yesterday' });
  await net.store.put({ key: 'bad-4', principal: 'member-9', queued: new Date(net.time + 40 * DAY).toISOString() });
  net.time += 31 * DAY;
  const queue = await net.open({ retention: 30 * DAY });
  await queue.flush();
  assert.deepEqual(await storedKeys(net), ['bad-2', 'bad-3', 'bad-4', pending.key].sort());
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state]), [[pending.key, 'queued'], ['bad-2', 'unreadable']]);
  // The pending action is 31 days old. The queue has no age limit, so the action goes out.
  net.go(true);
  await until(() => net.sent.length === 2, 'the try of the pending action');
  await queue.flush();
  assert.deepEqual(net.sent.map((value) => value.key), [refused.key, pending.key]);
  queue.close();
});

test('a live queue removes its own old rejected record at the next flush (#265)', async () => {
  const net = clockDevice({ retention: 30 * DAY, answer: () => ({ ok: false, message: 'The tool T-02 is already reserved.' }) });
  const queue = await net.open();
  const refused = request('T-02');
  assert.equal((await queue.perform(refused)).ok, false);
  await until(() => queue.entries[0]?.state === 'rejected', 'the rejection');
  net.time += 30 * DAY;
  await queue.flush();
  // A record that is exactly as old as the retention time stays.
  assert.deepEqual(queue.entries.map((entry) => entry.state), ['rejected']);
  net.time += 1;
  const changes = [];
  queue.watch((entries) => changes.push(entries.length));
  await queue.flush();
  assert.deepEqual([queue.entries, await storedKeys(net)], [[], []]);
  assert.ok(changes.includes(0));
  assert.equal(net.sent.length, 1);
  queue.close();
});

test('with an age limit and a retention time, an old action first shows as rejected, and the queue removes it later (#265)', async () => {
  const net = clockDevice({ maxAge: 7 * DAY, retention: 30 * DAY });
  net.online = false;
  const before = await net.open();
  const old = request('T-01');
  before.perform(old);
  await until(() => before.entries.length === 1, 'the entry');
  before.close();
  net.time += 8 * DAY;
  const shown = await net.open();
  await until(() => shown.entries[0]?.state === 'rejected', 'the old action');
  assert.deepEqual(shown.entries.map((entry) => [entry.key, entry.message]), [[old.key, TOO_OLD]]);
  shown.close();
  net.time += 23 * DAY;
  const later = await net.open();
  await later.flush();
  assert.deepEqual([later.entries, await storedKeys(net), net.sent], [[], [], []]);
  later.close();
});

test('if the store cannot remove an old record, the queue opens, and a later flush removes the record (#265)', async () => {
  const net = clockDevice();
  net.online = false;
  const first = await net.open({ principal: 'member-a' });
  const old = request('T-01');
  first.perform(old);
  await until(() => first.entries.length === 1, 'the entry');
  first.close();
  net.time += 31 * DAY;
  const remove = net.store.remove;
  let fails = 1;
  net.store.remove = async (key) => {
    if (fails > 0) {
      fails -= 1;
      throw new Error('The store is busy.');
    }
    return remove(key);
  };
  const queue = await net.open({ principal: 'member-b', retention: 30 * DAY });
  assert.deepEqual(queue.entries, []);
  await queue.flush();
  await queue.flush();
  assert.deepEqual([await storedKeys(net), fails], [[], 0]);
  queue.close();
});

test('if the store cannot remove an old rejected record of the queue, the entry stays, and a later flush removes the record (#265)', async () => {
  const net = clockDevice({ retention: 30 * DAY, answer: () => ({ ok: false, message: 'The tool T-02 is already reserved.' }) });
  const queue = await net.open();
  const refused = request('T-02');
  assert.equal((await queue.perform(refused)).ok, false);
  await until(() => queue.entries[0]?.state === 'rejected', 'the rejection');
  net.time += 31 * DAY;
  const remove = net.store.remove;
  let fails = 1;
  net.store.remove = async (key) => {
    if (fails > 0) {
      fails -= 1;
      throw new Error('The store is busy.');
    }
    return remove(key);
  };
  await queue.flush();
  // The store still has the record. Thus the person still sees the entry and can dismiss it.
  assert.deepEqual([queue.entries.map((entry) => entry.state), await storedKeys(net), fails], [['rejected'], [refused.key], 0]);
  await queue.flush();
  assert.deepEqual([queue.entries, await storedKeys(net)], [[], []]);
  queue.close();
});

test('openQueue refuses a retention time that is not valid (#265)', async () => {
  const net = device();
  for (const retention of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '86400000', null, true, {}]) {
    await assert.rejects(net.open({ retention }), { name: 'TypeError', message: 'retention: a number of milliseconds above 0' });
  }
  // With an age limit, the retention time must be longer. Then a person can see an action that was too old.
  for (const retention of [DAY, DAY - 1]) {
    await assert.rejects(net.open({ maxAge: DAY, retention }), { name: 'TypeError', message: 'retention: a number of milliseconds above maxAge' });
  }
  const queue = await net.open({ maxAge: DAY, retention: DAY + 1 });
  assert.equal((await queue.perform(request(), element())).ok, true);
  queue.close();
  const other = await net.open({ retention: undefined });
  other.close();
});

test('a send function that throws in its call gives no receipt', async () => {
  const net = device();
  const queue = await openQueue({ send: () => { throw new Error('No session.'); }, principal: 'member-1', store: net.store,
    online: () => true, events: net.events, locks: null });
  queue.perform(request(), element());
  await until(() => queue.entries[0]?.state === 'stalled', 'the stalled action');
  assert.equal(queue.entries[0].message, 'No receipt came back.');
  queue.close();
});

test('a stored record that breaks a limit of the contract is not taken', async () => {
  // Expected: the queue view accepts each entry of the queue. A record with a label, a message or a time that the
  // contract of the view refuses stays in the store.
  const net = device();
  net.online = false;
  const before = await net.open();
  const first = request('T-01');
  before.perform(first, element());
  await until(() => before.entries.length === 1, 'the entry');
  before.close();
  const [record] = await net.store.all();
  for (const change of [{ label: '' }, { label: 'x'.repeat(121) }, { message: 'x'.repeat(201) }, { queued: 'yesterday' }, { queued: '2026-11-25' }]) {
    await net.store.put({ ...record, ...change });
    const queue = await net.open();
    assert.deepEqual(queue.entries, [recovery(first.key)], JSON.stringify(Object.keys(change)));
    queue.close();
  }
  await net.store.put(record);
  const queue = await net.open();
  assert.deepEqual(queue.entries.map((entry) => entry.key), [first.key]);
  queueFill('Pending actions', queue.entries);
  queue.close();
});

test('only valid stored records of a known version are sent', async (t) => {
  const net = device();
  net.online = false;
  const before = await net.open();
  const first = request();
  before.perform(first, element());
  await until(() => before.entries.length === 1, 'the stored action');
  before.close();
  const [record] = await net.store.all();
  const { version, ...legacy } = record;
  const safe = note(paragraph(span('A note.')));
  const refusedLink = note(paragraph(link('javascript:ignored')));
  for (const [name, change] of [
    ['unknown version', { version: 2 }],
    ['invalid tool name', { tool: 'Tool.Reserve' }],
    ['long tool name', { tool: 'x'.repeat(81) }],
    ['large record', { arguments: { note: 'x'.repeat(200000) } }],
    ['extra key', { extra: true }],
    ['invalid arguments', { arguments: { tool: { id: 'T-01' } } }],
    ['unsupported link scheme in an argument', { arguments: { note: refusedLink } }],
    ['unsupported link scheme in an old value', { arguments: { note: safe }, edits: [edit(refusedLink, safe)] }],
    ['unsupported link scheme in a new value', { arguments: { note: refusedLink }, edits: [edit(safe, refusedLink)] }],
    ['credential name', { arguments: { token: 'synthetic' } }],
    ['invalid order', { order: NaN }],
    ['invalid principal', { principal: '' }],
  ]) {
    await t.test(name, async () => {
      const invalid = { ...legacy, ...change };
      await net.store.put(invalid);
      const queue = await net.open({ online: () => true });
      await queue.flush();
      assert.deepEqual(net.sent.splice(0), []);
      assert.deepEqual(queue.entries, invalid.principal ? [recovery(first.key)] : []);
      assert.deepEqual(await net.store.all(), [invalid]);
      queue.close();
    });
  }
  assert.equal(version, 1);
  await net.store.put(legacy);
  const after = await net.open({ online: () => true });
  await after.flush();
  assert.deepEqual(net.sent.map((sent) => sent.key), [first.key]);
  assert.deepEqual(await net.store.all(), []);
  after.close();
});

test('dismiss removes an unreadable record by its store key after removal succeeds', async () => {
  const records = new Map([
    [17, { principal: 'member-1', version: 2, tool: 'tool.reserve', arguments: { note: 'Saved note.' }, message: 'Saved message.' }],
    ['bad key', { key: 'bad key', principal: 'member-1' }],
    ['foreign', { key: 'foreign', principal: 'member-2', version: 2 }],
    ['no-principal', { key: 'no-principal' }],
  ]);
  const removed = [];
  let finish;
  const store = {
    all: async () => [...records.values()],
    allEntries: async () => [...records].map(([key, record]) => ({ key, record })),
    put: async () => assert.fail('an unreadable record cannot be written'),
    remove: async (key) => {
      removed.push(key);
      if (key === 17 && !await new Promise((done) => { finish = done; })) throw new Error('The store cannot remove the record.');
      records.delete(key);
    },
  };
  const net = device({ store });
  const queue = await net.open();
  await queue.flush();
  const [missing, invalid] = queue.entries;
  assert.notEqual(missing.key, invalid.key);
  assert.deepEqual(queue.entries, [recovery(missing.key), recovery(invalid.key)]);
  assert.deepEqual(queueFill('Pending actions', queue.entries).data, { label: 'Pending actions', actions: [],
    recovery: [missing, invalid].map((entry) => fill('queued-action', entry)) });
  assert.ok(Object.isFrozen(missing));
  assert.equal(queue.retry(missing.key), false);
  assert.equal(queue.cancel(missing.key), false);
  assert.equal(await queue.clear(), 0);
  assert.deepEqual(net.sent, []);
  assert.equal(queue.dismiss(missing.key), true);
  assert.equal(queue.dismiss(missing.key), false);
  await until(() => finish, 'the store removal');
  assert.deepEqual(queue.entries, [missing, invalid]);
  finish(false);
  finish = null;
  await until(() => queue.dismiss(missing.key), 'dismiss can start again');
  await until(() => finish, 'the second store removal');
  finish(true);
  assert.equal(queue.dismiss(invalid.key), true);
  await until(() => queue.entries.length === 0, 'both removals');
  assert.deepEqual(removed, [17, 17, 'bad key']);
  assert.deepEqual([...records.keys()], ['foreign', 'no-principal']);
  queue.close();
});

test('dismiss leaves a record that now belongs to a different principal', async () => {
  const net = device();
  const old = { key: 'saved', version: 2, principal: 'member-1' };
  await net.store.put(old);
  const queue = await net.open();
  await queue.flush();
  assert.deepEqual(queue.entries, [recovery(old.key)]);
  const other = { ...old, principal: 'member-2' };
  await net.store.put(other);
  assert.equal(queue.dismiss(old.key), true);
  await until(() => queue.entries.length === 0, 'the entry leaves the view');
  assert.deepEqual(await net.store.all(), [other]);
  queue.close();
});

test('unreadable records do not use the space for valid actions', async () => {
  const net = device();
  net.online = false;
  for (let index = 0; index < 101; index += 1) {
    await net.store.put({ key: 'saved-' + index, principal: 'member-1', version: 2 });
  }
  const queue = await net.open();
  const pending = request();
  queue.perform(pending, element());
  await until(() => queue.entries.length === 102, 'all unreadable entries and one pending action');
  assert.equal(queue.entries[0].key, pending.key);
  const view = queueFill('Pending actions', queue.entries);
  assert.equal(view.data.actions.length, 1);
  assert.equal(view.data.recovery.length, 100);
  queue.dismiss('saved-0');
  await until(() => queue.entries.length === 101, 'dismissal');
  assert.equal(queueFill('Pending actions', queue.entries).data.recovery.at(-1).data.key, 'saved-100');
  queue.close();
});

test('the queue takes 100 stored actions at the maximum, the oldest first', async () => {
  const net = device();
  net.online = false;
  const before = await net.open();
  before.perform(request('T-01'), element());
  await until(() => before.entries.length === 1, 'the entry');
  before.close();
  const [record] = await net.store.all();
  await net.store.remove(record.key);
  // The store gives the newest record first.
  for (let order = 105; order >= 1; order -= 1) await net.store.put({ ...record, key: 'key-' + order, order, owner: 'gone' });
  const queue = await net.open();
  assert.equal(queue.entries.length, 100);
  assert.deepEqual([queue.entries[0].key, queue.entries[99].key], ['key-1', 'key-100']);
  assert.equal((await queue.perform(request('T-02'), element())).message, 'The device holds 100 pending actions. Wait until the device sends them.');
  // The other records stay in the store. The queue takes them when it has room.
  net.go(true);
  await until(() => net.sent.length === 105, 'each stored action');
  assert.deepEqual(net.sent.map((item) => item.key), Array.from({ length: 105 }, (unused, index) => 'key-' + (index + 1)));
  queue.close();
});

test('a rejection for an element that is not in the page stays in the queue until a person dismisses it', async () => {
  const net = device({ answer: () => ({ ok: false, message: 'The tool T-02 is already reserved.' }) });
  net.online = false;
  const queue = await net.open();
  const button = { ...element('Reserve Drill'), isConnected: true };
  const first = request('T-02');
  const promise = queue.perform(first, button);
  await until(() => queue.entries.length === 1, 'the entry');
  // The page removed the element while the action waited.
  button.isConnected = false;
  net.go(true);
  assert.equal((await promise).ok, false);
  await until(() => queue.entries[0]?.state === 'rejected', 'the rejection');
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state, entry.message]), [[first.key, 'rejected', 'The tool T-02 is already reserved.']]);
  assert.equal(queue.dismiss(first.key), true);
  assert.deepEqual(queue.entries, []);
  queue.close();
});

test('a rejection of an action that perform got with no element stays in the queue', async () => {
  // Expected: no element shows the rejection, so the queue view keeps it until a person dismisses it.
  const net = device({ answer: () => ({ ok: false, message: 'The tool T-02 is already reserved.' }) });
  const queue = await net.open();
  const first = request('T-02');
  const receipt = await queue.perform(first);
  assert.deepEqual([receipt.ok, receipt.message], [false, 'The tool T-02 is already reserved.']);
  await until(() => queue.entries[0]?.state === 'rejected', 'the rejection');
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state, entry.message]), [[first.key, 'rejected', 'The tool T-02 is already reserved.']]);
  assert.deepEqual((await net.store.all()).map((record) => [record.key, record.state]), [[first.key, 'rejected']]);
  // A receipt with ok: true needs no element. The action leaves the queue.
  const done = device();
  const other = await done.open();
  assert.equal((await other.perform(request('T-01'))).ok, true);
  assert.deepEqual(other.entries, []);
  assert.equal(queue.dismiss(first.key), true);
  queue.close();
  other.close();
});

test('clear removes each action with no try in flight, for a sign-out', async () => {
  let release;
  const net = device({ answer: () => new Promise((done) => { release = () => done({ ok: true }); }) });
  const queue = await net.open();
  const buttons = [element(), element('Reserve Drill'), element('Reserve Garden fork')];
  const requests = [request('T-01'), request('T-02'), request('T-03')];
  const receipts = requests.map((item, index) => queue.perform(item, buttons[index]));
  await until(() => queue.entries.length === 3 && net.sent.length === 1, 'three entries and the first try');
  // The fourth action is in the middle of perform. clear removes it too.
  const late = request('T-04');
  const last = queue.perform(late, element('Reserve Hand saw'));
  assert.equal(await queue.clear(), 3);
  assert.equal(await last, null);
  assert.deepEqual((await net.store.all()).map((record) => record.key), [requests[0].key]);
  assert.deepEqual(queue.entries.map((entry) => [entry.key, entry.state]), [[requests[0].key, 'sent']]);
  assert.deepEqual([await receipts[1], await receipts[2]], [null, null]);
  assert.deepEqual([buttons[1].canceled, buttons[2].canceled], [[requests[1].key], [requests[2].key]]);
  release();
  assert.equal((await receipts[0]).ok, true);
  await queue.flush();
  assert.equal(net.sent.length, 1);
  await until(async () => (await net.store.all()).length === 0, 'the empty store');
  queue.close();
});

// A small model of the Web Locks API: request holds a name until its callback settles, and query lists the held names.
function fakeLocks() {
  const held = new Map();
  const waiting = [];
  const grant = () => {
    for (const item of [...waiting]) {
      if (held.has(item.name)) continue;
      waiting.splice(waiting.indexOf(item), 1);
      held.set(item.name, true);
      Promise.resolve().then(item.work).then(item.done, item.fail).finally(() => {
        held.delete(item.name);
        grant();
      });
    }
  };
  return {
    request: (name, work) => new Promise((done, fail) => {
      waiting.push({ name, work, done, fail });
      grant();
    }),
    query: async () => ({ held: [...held.keys()].map((name) => ({ name })) }),
  };
}

test('with locks, a queue takes only the records of an owner that is not live', async () => {
  const locks = fakeLocks();
  const net = device();
  net.online = false;
  const one = await net.open({ locks });
  const first = request('T-01');
  one.perform(first, element());
  await until(() => one.entries.length === 1, 'the entry');
  // A second page is open at the same time. It does not take the record of the first page.
  const two = await net.open({ locks });
  assert.deepEqual(two.entries, []);
  net.go(true);
  await until(() => net.sent.length === 1, 'the try of the first page');
  await Promise.all([one.flush(), two.flush()]);
  assert.equal(net.sent.length, 1);
  // The first page closes with a waiting record. Then the second page takes it.
  net.online = false;
  const second = request('T-02');
  one.perform(second, element());
  await until(() => one.entries.length === 1, 'the second entry');
  one.close();
  await sleep(5);
  net.go(true);
  await until(() => net.sent.length === 2, 'the try of the second page');
  await two.flush();
  assert.deepEqual(net.sent.map((item) => item.key), [first.key, second.key]);
  two.close();
});

test('close holds the owner lock until the last storage operation of the try', async (t) => {
  for (const ok of [true, false, null]) {
    await t.test(String(ok), async () => {
      const locks = fakeLocks();
      const base = memoryStore();
      let finishSend, finishStore;
      let holdWrite = true;
      const waitForStore = () => {
        holdWrite = false;
        return new Promise((done) => { finishStore = done; });
      };
      const net = device({
        timeout: 2000,
        answer: () => new Promise((done) => { finishSend = done; }),
        store: {
          ...base,
          put: async (record) => {
            if (holdWrite && (record.state === 'rejected' || record.state === 'stalled')) await waitForStore();
            await base.put(record);
          },
          remove: async (key) => { await waitForStore(); await base.remove(key); },
        },
      });
      const first = await net.open({ locks });
      const saved = request();
      first.perform(saved);
      await until(() => finishSend, 'the first send');
      const [record] = await base.all();
      const lock = `mugham-queue:actions:${record.owner}`;
      first.close();
      const second = await net.open({ locks, online: () => false });
      assert.deepEqual(second.entries, []);
      finishSend(ok === null ? null : { ok });
      await until(() => finishStore, 'the last storage operation');
      await second.flush();
      assert.deepEqual(second.entries, []);
      finishStore();
      await first.flush();
      await until(async () => !(await locks.query()).held.some(({ name }) => name === lock), 'the owner lock releases');
      await second.flush();
      assert.deepEqual(second.entries.map(({ key, state }) => [key, state]),
        ok === true ? [] : [[saved.key, ok === false ? 'rejected' : 'queued']]);
      assert.equal(net.sent.length, 1);
      second.close();
    });
  }
});

test('listen connects the cancel event and the steps of the queue component', async () => {
  let release;
  const net = device({ answer: () => new Promise((done) => { release = () => done({ ok: true }); }) });
  net.online = false;
  const queue = await net.open();
  const root = new EventTarget();
  const stop = queue.listen(root);
  const cancel = (key) => {
    const event = new Event('mu-action-cancel', { cancelable: true });
    event.detail = { key };
    return root.dispatchEvent(event);
  };
  const step = (key, name) => {
    const event = new Event('mu-queue-step');
    event.detail = { key, step: name };
    root.dispatchEvent(event);
  };
  const first = request('T-01');
  const waiting = queue.perform(first, element());
  await until(() => queue.entries.length === 1, 'the entry');
  // The queue has the action, so the element does not cancel by itself. The queue cancels it after the store
  // removed the record.
  assert.equal(cancel(first.key), false);
  assert.equal(await waiting, null);
  assert.deepEqual(await net.store.all(), []);
  // The queue does not know this key. The element decides.
  assert.equal(cancel('unknown'), true);
  const second = request('T-02');
  const third = request('T-03');
  const flying = queue.perform(second, element());
  queue.perform(third, element());
  net.go(true);
  await until(() => net.sent.length === 1, 'the try');
  // A try is in flight. The queue prevents the cancel, so the element stays pending.
  assert.equal(cancel(second.key), false);
  step(third.key, 'cancel');
  await until(() => queue.entries.length === 1, 'the cancel');
  assert.deepEqual(queue.entries.map((entry) => entry.key), [second.key]);
  release();
  assert.equal((await flying).ok, true);
  stop();
  queue.close();
});

test('queueFill gives a fill of the action-queue component', async () => {
  const net = device();
  net.online = false;
  const queue = await net.open({ now: () => Date.parse('2026-11-24T10:00:00.000Z') });
  const first = request();
  queue.perform(first, element());
  await until(() => queue.entries.length === 1, 'the entry');
  assert.deepEqual(queueFill('Pending actions', queue.entries), { component: 'action-queue', version: '1.0.0', data: { label: 'Pending actions',
    actions: [{ component: 'queued-action', version: '1.0.0', data: { key: first.key, label: 'Reserve Ladder', state: 'queued', tries: 0,
      queued: '2026-11-24T10:00:00.000Z', message: 'Waiting for a connection.' } }] } });
  assert.deepEqual(queueFill('Pending actions', []), { component: 'action-queue', version: '1.0.0', data: { label: 'Pending actions', actions: [] } });
  queue.close();
});

// #392: a version 2 record holds typed values. The check before the send uses the version of the record.
const TYPED_SENDS = [
  ['no answer', { state: 'unanswered' }, true],
  ['an unknown answer', { state: 'unknown' }, { state: 'unanswered' }],
  ['an amount', { kind: 'money', currency: 'EUR', amount: '1.50' }, { state: 'unanswered' }],
  ['a removed amount', '', { kind: 'money', currency: 'EUR', amount: '1.50' }],
  ['a group', { kind: 'group', items: [{ id: 'm-1', fields: { active: true } }] }, null],
];
for (const [name, value, old] of TYPED_SENDS) {
  const args = { answer: value };
  const edits = old === null ? [{ field: 'answer', item: 'm-1', member: 'active', op: 'set', type: 'correction', old_value: false,
    new_value: true, actor: { type: 'human', id: 'editor' }, time: '2026-12-29T12:00:00.000Z' }] : [{ ...edit(old, value), field: 'answer' }];

  test(`the queue sends ${name} of a typed form one time (#392)`, async () => {
    const net = device();
    const queue = await net.open();
    assert.equal((await queue.perform(request('T-01', { arguments: args, edits }), element())).ok, true);
    assert.deepEqual(net.sent.map((sent) => [sent.arguments, sent.edits]), [[args, edits]]);
    assert.deepEqual(queue.entries, []);
    queue.close();
  });

  test(`the queue sends ${name} from a stored record after a restart (#392)`, async () => {
    const net = device();
    net.online = false;
    const before = await net.open();
    const first = request('T-01', { arguments: args, edits });
    before.perform(first, element());
    await until(() => before.entries.length === 1, 'the stored action');
    before.close();
    assert.equal((await net.store.all())[0].version, 2);
    const after = await net.open({ online: () => true });
    await after.flush();
    assert.deepEqual(net.sent.map((sent) => [sent.key, sent.arguments, sent.edits]), [[first.key, args, edits]]);
    assert.deepEqual(await net.store.all(), []);
    after.close();
  });
}

// A result that changed (#354, part 2). The cases are the table of "A result that changed" in
// docs/contracts/offline-queue.md: a library sends a saved cost plan to a club. The service keeps the outcome of each
// key, and it can close a key that had no effect.
function library({ revision = 3 } = {}) {
  const service = { revision, outcomes: new Map(), done: [], asked: [], down: false };
  service.receive = (value, { lose = false } = {}) => {
    service.done.push(value.key);
    service.outcomes.set(value.key, { ok: true, reference: 'S-1' });
    if (lose) throw new Error('the connection is lost');
    return service.outcomes.get(value.key);
  };
  // The send function of the page, with the four steps of the contract.
  service.answer = async (value) => {
    service.asked.push(value.key);
    if (service.down) return { outcome: 'unknown', reason: 'The library does not answer.' };
    const outcome = service.outcomes.get(value.key);
    if (outcome === 'work') return { outcome: 'unknown', reason: 'The library still works on this action.' };
    if (outcome) return outcome;
    if (value.arguments.revision !== service.revision) return { outcome: 'stopped', reason: 'The fee schedule changed on 2 May.' };
    return service.receive(value, { lose: service.lose });
  };
  return service;
}
const sendPlan = () => request('T-01', { tool: 'plan.send', arguments: { plan: 'P-7', revision: 3 } });
const states = (queue) => queue.entries.map((entry) => [entry.state, entry.message]);
const stored = async (net) => (await net.store.all()).map((record) => [record.state, record.message]);

test('an action that succeeded before the change, with a lost receipt, is done and runs one time (#354)', async () => {
  const service = library();
  service.lose = true;
  const net = device({ answer: service.answer });
  const queue = await net.open();
  const plan = sendPlan();
  const promise = queue.perform(plan, element());
  await until(() => queue.entries[0]?.state === 'stalled', 'the lost receipt');
  service.revision = 4;
  queue.retry(plan.key);
  const receipt = await promise;
  assert.deepEqual([receipt.ok, receipt.reference, receipt.key], [true, 'S-1', plan.key]);
  assert.deepEqual(service.done, [plan.key]);
  assert.deepEqual(queue.entries, []);
  queue.close();
});

test('a refusal of an earlier try shows as that refusal after the change (#354)', async () => {
  const service = library({ revision: 4 });
  const net = device({ answer: service.answer });
  const queue = await net.open();
  const plan = sendPlan();
  service.outcomes.set(plan.key, { ok: false, message: 'The club has no address.' });
  const receipt = await queue.perform(plan, element());
  assert.deepEqual([receipt.ok, receipt.message, Object.hasOwn(receipt, 'stopped')], [false, 'The club has no address.', false]);
  queue.close();
});

test('an unknown outcome stays pending with its reason, and no cancel permits a new key (#354)', async () => {
  const service = library({ revision: 4 });
  const net = device({ answer: service.answer });
  const queue = await net.open();
  const plan = sendPlan();
  const button = element('Send to the club');
  const reason = 'The library still works on this action.';
  service.outcomes.set(plan.key, 'work');
  let receipt = 'none';
  const promise = queue.perform(plan, button).then((value) => { receipt = value; });
  await until(() => queue.entries[0]?.state === 'unresolved', 'the unknown outcome');
  assert.deepEqual(states(queue), [['unresolved', reason]]);
  assert.deepEqual(await stored(net), [['unresolved', reason]]);
  assert.deepEqual(button.holds.at(-1), { key: plan.key, wait: 'unresolved', tries: 1, message: reason });
  assert.equal(queue.cancel(plan.key), false);
  assert.equal(queue.dismiss(plan.key), false);
  net.go(false);
  assert.deepEqual(states(queue), [['unresolved', reason]]);
  assert.equal(queue.cancel(plan.key), false);
  net.go(true);
  await until(() => net.sent.length === 2, 'the next question');
  assert.equal(receipt, 'none');
  assert.deepEqual(button.canceled, []);
  service.outcomes.set(plan.key, { ok: true, reference: 'S-2' });
  await until(() => queue.entries[0]?.state === 'unresolved', 'the second answer');
  assert.equal(queue.retry(plan.key), true);
  await promise;
  assert.deepEqual([receipt.ok, receipt.reference], [true, 'S-2']);
  assert.deepEqual(new Set(service.asked), new Set([plan.key]));
  assert.deepEqual(service.done, []);
  queue.close();
});

test('an unresolved action keeps its reason after a try with no receipt and after a reload (#354)', async () => {
  const service = library();
  let fail = false;
  const net = device({ answer: (value) => {
    if (fail) throw new Error('no connection');
    return service.answer(value);
  } });
  const queue = await net.open();
  const plan = sendPlan();
  service.down = true;
  queue.perform(plan, element());
  await until(() => queue.entries[0]?.state === 'unresolved', 'the unknown outcome');
  fail = true;
  queue.retry(plan.key);
  await until(() => net.sent.length === 2, 'the try with no receipt');
  await queue.flush();
  assert.deepEqual(states(queue), [['unresolved', 'The library does not answer.']]);
  queue.close();
  net.online = false;
  const next = await net.open();
  assert.deepEqual(states(next), [['unresolved', 'The library does not answer.']]);
  assert.equal(next.cancel(plan.key), false);
  next.close();
});

test('a reload in the middle of a new try of an unresolved action does not lose its state (#354)', async () => {
  let answer = () => ({ outcome: 'unknown', reason: 'Not known yet.' });
  const net = device({ answer: () => answer() });
  const queue = await net.open();
  const plan = sendPlan();
  queue.perform(plan, element());
  await until(() => queue.entries[0]?.state === 'unresolved', 'the unknown outcome');
  answer = () => new Promise(() => {});
  queue.retry(plan.key);
  await until(() => net.sent.length === 2, 'the second try');
  assert.equal(queue.entries[0].state, 'sent');
  assert.deepEqual(await stored(net), [['unresolved', 'Not known yet.']]);
  queue.close();
});

test('a stopped action goes out no more, shows its reason and lets the next action go (#354)', async () => {
  const service = library();
  const net = device({ answer: service.answer });
  net.online = false;
  const queue = await net.open();
  const old = sendPlan();
  const fresh = request('T-01', { tool: 'plan.send', arguments: { plan: 'P-7', revision: 4 } });
  const promises = [queue.perform(old, element()), queue.perform(fresh, element())];
  await until(() => queue.entries.length === 2, 'two entries');
  service.revision = 4;
  net.go(true);
  const [stopped, done] = await Promise.all(promises);
  assert.deepEqual(stopped, { id: old.id, key: old.key, ok: false, stopped: true, message: 'The fee schedule changed on 2 May.' });
  assert.equal(done.ok, true);
  assert.deepEqual(service.done, [fresh.key]);
  assert.deepEqual(queue.entries, []);
  assert.deepEqual(await net.store.all(), []);
  queue.close();
});

test('the same result goes out with its first key (#354)', async () => {
  const service = library();
  service.down = true;
  const net = device({ answer: service.answer });
  const queue = await net.open();
  const plan = sendPlan();
  const promise = queue.perform(plan, element());
  await until(() => queue.entries[0]?.state === 'unresolved', 'the unknown outcome');
  service.down = false;
  queue.retry(plan.key);
  assert.equal((await promise).ok, true);
  assert.deepEqual(service.done, [plan.key]);
  queue.close();
});

test('a stopped action with no element stays as stopped after a reload until a person dismisses it (#354)', async () => {
  const service = library({ revision: 4 });
  const net = device({ answer: service.answer });
  const queue = await net.open();
  const plan = sendPlan();
  const receipt = await queue.perform(plan);
  assert.deepEqual([receipt.ok, receipt.stopped], [false, true]);
  await until(() => queue.entries.length === 1, 'the entry');
  assert.deepEqual(states(queue), [['stopped', 'The fee schedule changed on 2 May.']]);
  queue.close();
  const next = await net.open();
  await next.flush();
  assert.deepEqual(states(next), [['stopped', 'The fee schedule changed on 2 May.']]);
  assert.equal(net.sent.length, 1);
  assert.equal(next.retry(plan.key), false);
  assert.equal(next.cancel(plan.key), false);
  const [row] = queueFill('Waiting actions', next.entries).data.actions;
  assert.deepEqual([row.version, row.data.state, row.data.message], ['1.1.0', 'stopped', 'The fee schedule changed on 2 May.']);
  assert.equal(next.dismiss(plan.key), true);
  assert.deepEqual(next.entries, []);
  await until(async () => (await net.store.all()).length === 0, 'the removal');
  next.close();
});

test('the age limit does not refuse an unresolved action, and a clear removes it (#354)', async () => {
  let time = Date.parse('2028-05-02T08:00:00.000Z');
  const net = device({ now: () => time, maxAge: 1000, answer: () => ({ outcome: 'unknown', reason: 'Not known yet.' }) });
  const queue = await net.open();
  const plan = sendPlan();
  const button = element();
  const promise = queue.perform(plan, button);
  await until(() => queue.entries[0]?.state === 'unresolved', 'the unknown outcome');
  time += 5000;
  await queue.flush();
  assert.equal(net.sent.length, 2);
  assert.deepEqual(states(queue), [['unresolved', 'Not known yet.']]);
  assert.equal(await queue.clear(), 1);
  assert.equal(await promise, null);
  assert.deepEqual(button.canceled, [plan.key]);
  assert.deepEqual(await net.store.all(), []);
  queue.close();
});

test('an outcome object that breaks a rule is no receipt (#354)', async () => {
  const wrong = [{ outcome: 'stopped' }, { outcome: 'stopped', reason: '' }, { outcome: 'stopped', reason: 'x'.repeat(201) },
    { outcome: 'stopped', reason: 4 }, { outcome: 'sent', reason: 'A reason.' }, { outcome: 'stopped', reason: 'A reason.', key: 'k' },
    { outcome: 'stopped', reason: 'A reason.', ok: 'no' }, [['outcome', 'stopped']]];
  for (const value of wrong) {
    const net = device({ answer: () => value });
    const queue = await net.open();
    queue.perform(sendPlan(), element());
    await until(() => queue.entries[0]?.state === 'stalled', JSON.stringify(value));
    queue.close();
  }
  const net = device({ answer: () => ({ ok: true, outcome: 'stopped', reason: 'A reason.' }) });
  const queue = await net.open();
  assert.equal((await queue.perform(sendPlan(), element())).ok, true);
  queue.close();
});

test('a retention time removes an old stopped action and keeps an unresolved one (#354)', async () => {
  let time = Date.parse('2028-05-02T08:00:00.000Z');
  const answers = { one: { outcome: 'stopped', reason: 'It changed.' }, two: { outcome: 'unknown', reason: 'Not known yet.' } };
  const net = device({ now: () => time, retention: 1000, answer: (value) => answers[value.arguments.tool_id] });
  const queue = await net.open();
  await queue.perform(request('one'));
  queue.perform(request('two'), element());
  await until(() => queue.entries.at(-1)?.state === 'unresolved', 'the two states');
  assert.deepEqual(queue.entries.map((entry) => entry.state), ['stopped', 'unresolved']);
  time += 5000;
  await queue.flush();
  assert.deepEqual(queue.entries.map((entry) => entry.state), ['unresolved']);
  queue.close();
});

test('the element of a stopped action asks for a confirmation before a new key (#354)', async () => {
  const service = library({ revision: 4 });
  const net = device({ answer: service.answer });
  const queue = await net.open();
  const action = new ActionState();
  assert.deepEqual(action.bind({ tool: 'plan.send', arguments: { plan: 'P-7', revision: 3 }, label: 'Send to the club' }), []);
  const first = action.start();
  const button = { action, hold: (update) => action.hold(update), cancel: () => action.cancel() };
  assert.equal(action.receipt(await queue.perform(first, button)), true);
  assert.deepEqual([action.state, action.stopped, action.message], ['error', true, 'The fee schedule changed on 2 May.']);
  assert.equal(action.confirm.label, 'Send to the club');
  assert.equal(action.start(), null);
  // An edit of a form opens the action again. The confirm step and its reason stay.
  const step = action.confirm;
  assert.equal(action.reopen(), true);
  assert.deepEqual([action.state, action.message, action.confirm], ['default', '', step]);
  assert.match(step.message, /The fee schedule changed on 2 May\./);
  assert.equal(action.start(), null);
  const second = action.start({}, true);
  assert.notEqual(second.key, first.key);
  assert.equal(action.stopped, false);
  assert.equal(action.confirm, null);
  queue.close();
});

test('a new binding of the same tool keeps the confirm step of a stopped action (#354)', async () => {
  const queue = await device({ answer: library({ revision: 4 }).answer }).open();
  const plan = (revision) => ({ tool: 'plan.send', arguments: { plan: 'P-7', revision }, label: 'Send to the club' });
  const stopped = async () => {
    const action = new ActionState();
    action.bind(plan(3));
    action.receipt(await queue.perform(action.start()));
    assert.equal(action.stopped, true);
    return action;
  };
  const action = await stopped();
  const { message } = action.confirm;
  assert.match(message, /The fee schedule changed on 2 May\./);
  // A binding that is not valid changes nothing.
  assert.notDeepEqual(action.bind({ tool: 4 }), []);
  assert.deepEqual(action.bind(plan(4)), []);
  assert.deepEqual([action.state, action.start(), action.confirm.message], ['default', null, message]);
  // A new element at the same place.
  const next = new ActionState();
  next.keepStop(action);
  assert.equal(next.stopped, false);
  next.bind(plan(4));
  next.keepStop(undefined);
  next.keepStop(action);
  assert.deepEqual([next.start(), next.confirm.message], [null, message]);
  assert.equal(next.start({}, true).arguments.revision, 4);
  assert.equal(next.stopped, false);
  // A different tool is a different action, and no binding is no action.
  const other = new ActionState();
  other.bind({ tool: 'plan.print', label: 'Print' });
  other.keepStop(action);
  assert.equal(other.stopped, false);
  action.bind({ tool: 'plan.print', label: 'Print' });
  assert.equal(action.confirm, null);
  const cleared = await stopped();
  cleared.bind(null);
  cleared.bind(plan(4));
  assert.equal(cleared.confirm, null);
  queue.close();
});

test('an unresolved element offers a retry with the same key and no cancel (#354)', () => {
  const action = new ActionState();
  action.bind({ tool: 'plan.send', label: 'Send to the club' });
  const first = action.start();
  assert.equal(action.hold({ key: first.key, wait: 'unresolved', tries: 1, message: 'Not known yet.' }), true);
  assert.deepEqual([action.state, action.wait, action.message], ['pending', 'unresolved', 'Not known yet.']);
  const again = action.retry();
  assert.deepEqual([again.key, again.id === first.id, action.wait], [first.key, false, 'sent']);
});
