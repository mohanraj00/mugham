// Tests of the bound sources and the view engine (mohanraj00/mugham#278). The records are synthetic.
// The view shape is the same as in the composition cases cases/compose-filter-view.json and
// cases/compose-orders-overview.json, so the cases and the engine agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getEventListeners } from 'node:events';
import { EXPRESSIONS, MARKUP, viewFields } from './source-literals.mjs';
import { validateFill } from '../src/kit.js';
import { CATALOG } from '../src/render/catalog.js';
import { citationErrors } from '../src/render/locator.js';
import {
  applyView, bindSource, CELL_CITATIONS, checkView, looksLikeCode, openView, resolveSource, rowErrors, sourceShapeDiagnostics,
} from '../src/render/source.js';

const LOAN_COLUMNS = [
  { name: 'id', type: 'text' },
  { name: 'title', type: 'text' },
  { name: 'due', type: 'date' },
  { name: 'status', type: 'enum', values: ['overdue', 'open', 'returned'] },
  { name: 'fee', type: 'number' },
];
const LOANS = [
  { id: 'L-1', title: 'River maps', due: '2026-12-10', status: 'open', fee: 0 },
  { id: 'L-2', title: 'Bread at home', due: '2026-11-28', status: 'overdue', fee: 1.5 },
  { id: 'L-3', title: 'Night birds', due: null, status: 'open', fee: 0 },
  { id: 'L-4', title: 'Clay pots', due: '2026-11-20', status: 'overdue', fee: 3 },
  { id: 'L-5', title: 'Old trains', due: '2026-12-01', status: 'returned', fee: 0 },
];
const ALL = ['sort', 'filter', 'group', 'expand', 'page'];

// A bind gives error texts and does not throw. This test helper throws, so that a test can expect a bad page.
function page(rows = LOANS) {
  const root = {};
  const { errors } = bindSource(root, 'loans', { columns: LOAN_COLUMNS, key: 'id', rows });
  if (errors.length) throw new TypeError(errors.join('; '));
  return root;
}

// The errors of a bind or of an apply, as one text.
const bindError = (...args) => bindSource(...args).errors.join('; ');
const applyError = (...args) => applyView(...args).errors.join('; ');

// The result of an apply that must have no errors.
function applied(...args) {
  const { errors, result } = applyView(...args);
  assert.deepEqual(errors, []);
  return result;
}

function caseOf(name) {
  return JSON.parse(readFileSync(new URL(`../cases/${name}.json`, import.meta.url), 'utf8'));
}

// The source value of the table in a case example, and the operations that the table contract declares.
function tableOf({ example }) {
  const { data } = example.root.children.find(({ component }) => component === 'table');
  return { value: data.source, operations: CATALOG.table.data.source.operations };
}

test('a page binds a source one time on each root', () => {
  const root = page();
  assert.match(bindError(root, 'loans', { columns: LOAN_COLUMNS, rows: [] }), /already bound/);
  const other = {};
  const handle = bindSource(other, 'loans', { columns: LOAN_COLUMNS, rows: [] }).source;
  assert.deepEqual(handle.columns.map((column) => column.name), ['id', 'title', 'due', 'status', 'fee']);
  assert.ok(Object.isFrozen(handle) && Object.isFrozen(handle.columns));
});

test('a bind checks the columns, the key and the source of the rows', () => {
  const root = {};
  assert.match(bindError(root, 'Loans', { columns: LOAN_COLUMNS, rows: [] }), /^name:/);
  assert.match(bindError(root, 'a', { columns: [{ name: 'x', type: 'money' }], rows: [] }), /columns\[0\]\.type/);
  assert.match(bindError(root, 'b', { columns: [{ name: 'x', type: 'text' }, { name: 'x', type: 'text' }], rows: [] }),
    /two columns/);
  assert.match(bindError(root, 'c', { columns: LOAN_COLUMNS, key: 'nothing', rows: [] }), /^key:/);
  assert.match(bindError(root, 'd', { columns: LOAN_COLUMNS }), /rows or fetch/);
  assert.match(bindError(root, 'e', { columns: LOAN_COLUMNS, rows: [], fetch: async () => [] }), /rows or fetch/);
  assert.match(bindError(root, 'f', { columns: LOAN_COLUMNS, fetch: 'url' }), /^fetch:/);
  assert.match(bindError(root, 'g', { columns: LOAN_COLUMNS, rows: [], query: 'all' }), /unknown key/);
});

test('each bound row agrees with the columns', () => {
  const bad = [
    { id: 'L-1', title: 'River maps', due: '2026-02-30', status: 'open', fee: 0 },
    { id: 'L-2', title: 7, due: null, status: 'open', fee: 'free' },
    { id: 'L-3', title: 'Night birds', due: null, status: 'open' },
    { id: 'L-1', title: 'Clay pots', due: null, status: 'open', fee: 0, shelf: 'A' },
    { id: null, title: 'No key', due: null, status: 'open', fee: 0 },
  ];
  assert.throws(() => page(bad), (error) => {
    for (const part of ['rows[0].due', 'rows[1].title', 'rows[1].fee', 'rows[2].fee: the cell is missing',
      'rows[3]: the source has no column "shelf"', 'rows[3].id: two rows have the key', 'rows[4].id: the key cell cannot be null']) {
      assert.ok(error.message.includes(part), part);
    }
    return error instanceof TypeError;
  });
  assert.deepEqual(rowErrors({ types: new Map([['x', 'number']]), choices: new Map(), key: null }, [{ x: Infinity }]),
    ['rows[0].x: must be a finite number or null']);
});

test('a list with an empty place is refused, because forEach and every skip that place', () => {
  const root = page();
  // A filter list with only an empty place gave every row, with no filter and no error.
  const sparse = { source: 'loans', columns: ['title'], view: { filter: new Array(1) } };
  assert.deepEqual(checkView(root, sparse, ALL), ['value.view.filter[0]: a list cannot have an empty place']);
  assert.equal(applyError(root, LOANS, sparse, ALL), 'value.view.filter[0]: a list cannot have an empty place');
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title', , 'due'] }, ALL),
    ['value.columns[1]: a list cannot have an empty place']);
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title'], view: { filter: { column: 'status', in: ['open', , 'overdue'] } } }, ALL),
    ['value.view.filter.in[1]: a list cannot have an empty place']);
  assert.equal(bindError({}, 'loans', { columns: [LOAN_COLUMNS[0], , LOAN_COLUMNS[1]], rows: [] }),
    'columns[1]: a list cannot have an empty place');
  assert.match(bindError({}, 'loans', { columns: [{ name: 'status', type: 'enum', values: ['open', , 'overdue'] }], rows: [] }),
    /columns\[0\]\.values: must be a list of 1 to/);
  assert.equal(bindError({}, 'loans', { columns: LOAN_COLUMNS, key: 'id', rows: [LOANS[0], , LOANS[1]] }),
    'source loans: rows[1]: a list cannot have an empty place');
  // A long sparse list stops at the item limit, before the kit looks at each place.
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title'], view: { filter: new Array(1e9) } }, ALL),
    ['value.view.filter: the value has more than 500 items']);
});

test('a view value over the item limit is refused before the kit copies all of it', () => {
  const root = page();
  const view = (filter) => ({ source: 'loans', columns: ['title'], view: { filter } });
  // A list of 4,000,000 items gets its error with no full copy. Before the limit, the copy took seconds.
  const large = new Array(4e6).fill(0);
  const start = performance.now();
  assert.deepEqual(checkView(root, view(large), ALL), ['value.view.filter: the value has more than 500 items']);
  assert.ok(performance.now() - start < 250, 'the check of a large list must stop at the limit');
  // An object with more keys than the limit gets the same error.
  const keys = Object.fromEntries(Array.from({ length: 600 }, (_, index) => [`k${index}`, index]));
  assert.deepEqual(checkView(root, view(keys), ALL), ['value.view.filter: the value has more than 500 items']);
  // Two lists of 300 objects are over the limit together. Each object and its value count as items. The kit
  // reads no value after the limit.
  let reads = 0;
  const counted = () => Array.from({ length: 300 }, () => {
    const item = {};
    Object.defineProperty(item, 'x', { enumerable: true, get: () => { reads += 1; return 1; } });
    return item;
  });
  const errors = checkView(root, view([counted(), counted()]), ALL);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /^value\.view\.filter\[0\]\[\d+\]\.x: the value has more than 500 items$/);
  assert.ok(reads < 500, `the kit read ${reads} items`);
  // A value deeper than the limit gets the path of the first item that is too deep.
  let deep = 'x';
  for (let level = 0; level < 8; level += 1) deep = [deep];
  assert.deepEqual(checkView(root, view(deep), ALL), ['value.view.filter[0][0][0][0][0]: the value is deeper than 6 levels']);
});

test('a date in a year from 0000 to 0099 is a valid date', () => {
  const rows = LOANS.map((row, index) => ({ ...row, due: ['0099-12-31', '0000-02-29', '0001-01-01', null, '0050-06-15'][index] }));
  const root = page(rows);
  const view = { source: 'loans', columns: ['id'], view: { filter: { column: 'due', equals: '0099-12-31' } } };
  assert.deepEqual(applied(root, rows, view, ALL).rows, [{ id: 'L-1' }]);
  // The year 99 is not a leap year, and the year 0 is a leap year.
  assert.match(bindError({}, 'loans', { columns: LOAN_COLUMNS, key: 'id', rows: [{ ...LOANS[0], due: '0099-02-29' }] }),
    /rows\[0\]\.due: must be a date/);
});

test('a fetch result gets the same check as bound rows', async () => {
  const root = {};
  bindSource(root, 'good', { columns: LOAN_COLUMNS, key: 'id', fetch: async () => LOANS });
  bindSource(root, 'bad', { columns: LOAN_COLUMNS, fetch: async () => [{ id: 'L-9' }] });
  bindSource(root, 'down', { columns: LOAN_COLUMNS, fetch: async () => { throw new Error('offline'); } });
  const rows = await resolveSource(root, 'good');
  assert.deepEqual(rows, LOANS);
  assert.ok(Object.isFrozen(rows) && Object.isFrozen(rows[0]));
  await assert.rejects(resolveSource(root, 'bad'), /source bad: rows\[0\]\.title: the cell is missing/);
  await assert.rejects(resolveSource(root, 'down'), (error) => error.message === 'source down: the fetch failed'
    && error.cause.message === 'offline');
  await assert.rejects(resolveSource(root, 'other'), /no source with the name "other"/);
});

test('each open calls the fetch of the page with its own signal, and an aborted open gives no rows', async () => {
  const root = {};
  const signals = [];
  let release;
  bindSource(root, 'slow', { columns: LOAN_COLUMNS, key: 'id', fetch: ({ signal }) => {
    signals.push(signal);
    return new Promise((done) => { release = () => done(LOANS); });
  } });
  // A new session calls the fetch again, also while an earlier fetch is pending, so the page checks the principal.
  const first = new AbortController();
  const earlier = resolveSource(root, 'slow', { signal: first.signal });
  const again = resolveSource(root, 'slow');
  assert.equal(signals.length, 2);
  assert.equal(signals[0], first.signal);
  assert.ok(signals[1] instanceof AbortSignal && !signals[1].aborted);
  first.abort();
  release();
  await assert.rejects(earlier, /source slow: the open was cancelled/);
  assert.deepEqual(await again, LOANS);
  // An open with a signal that is already aborted calls no fetch.
  await assert.rejects(resolveSource(root, 'slow', { signal: AbortSignal.abort() }), /the open was cancelled/);
  assert.equal(signals.length, 2);
  const view = openView(root, { source: 'slow', columns: ['title'] }, ALL, { signal: AbortSignal.abort() });
  await assert.rejects(view, /the open was cancelled/);
  // A fetch that throws, also before it gives a promise, fails only its own open.
  let throws = 0;
  bindSource(root, 'sudden', { columns: LOAN_COLUMNS, fetch: () => {
    throws += 1;
    if (throws === 1) throw new Error('offline');
    return Promise.resolve(LOANS);
  } });
  await assert.rejects(resolveSource(root, 'sudden'), /the fetch failed/);
  assert.deepEqual(await resolveSource(root, 'sudden'), LOANS);
  assert.equal(throws, 2);
});

test('a bound source makes at most 4 fetch calls at the same time, and an open that waits can be aborted', async () => {
  const root = {};
  const calls = [];
  bindSource(root, 'busy', { columns: LOAN_COLUMNS, key: 'id', fetch: ({ signal }) => new Promise((done) => {
    calls.push({ signal, done: () => done(LOANS) });
  }) });
  const tick = () => new Promise((done) => setTimeout(done, 0));
  const controllers = Array.from({ length: 10 }, () => new AbortController());
  const opens = controllers.map(({ signal }) => resolveSource(root, 'busy', { signal }));
  opens.forEach((open) => open.catch(() => {}));
  await tick();
  assert.equal(calls.length, 4);
  // An open that waits and is aborted leaves the queue and calls no fetch.
  controllers[5].abort();
  await assert.rejects(opens[5], /source busy: the open was cancelled/);
  // An open that ends gives its place to the next open in the queue.
  calls[0].done();
  assert.deepEqual(await opens[0], LOANS);
  await tick();
  assert.equal(calls.length, 5);
  assert.equal(calls[4].signal, controllers[4].signal);
  // An aborted open with a pending call stops at once, and its call keeps the place until it settles.
  controllers[1].abort();
  await assert.rejects(opens[1], /the open was cancelled/);
  await tick();
  assert.equal(calls.length, 5);
  calls[1].done();
  await tick();
  assert.equal(calls.length, 6);
  assert.equal(calls[5].signal, controllers[6].signal);
  for (let index = 2; index < 10; index += 1) {
    calls.forEach((call) => call.done());
    await tick();
  }
  assert.equal(calls.length, 9);
  for (const index of [2, 3, 4, 6, 7, 8, 9]) assert.deepEqual(await opens[index], LOANS);
  // Aborted opens leave no entry in the queue and hold no place: when the calls end, 4 new opens start at once,
  // and only live opens get a later place.
  const held = Array.from({ length: 4 }, () => new AbortController());
  held.forEach(({ signal }) => resolveSource(root, 'busy', { signal }).catch(() => {}));
  const queued = Array.from({ length: 50 }, () => new AbortController());
  const waiting = queued.map(({ signal }) => resolveSource(root, 'busy', { signal }));
  waiting.forEach((open) => open.catch(() => {}));
  queued.forEach((controller) => controller.abort());
  await Promise.allSettled(waiting);
  const last = resolveSource(root, 'busy');
  await tick();
  assert.equal(calls.length, 13);
  held.forEach((controller) => controller.abort());
  await tick();
  assert.equal(calls.length, 13);
  calls.slice(9, 13).forEach((call) => call.done());
  await tick();
  assert.equal(calls.length, 14);
  calls[13].done();
  assert.deepEqual(await last, LOANS);
  const fresh = Array.from({ length: 4 }, () => resolveSource(root, 'busy'));
  await tick();
  assert.equal(calls.length, 18);
  calls.slice(14).forEach((call) => call.done());
  for (const open of fresh) assert.deepEqual(await open, LOANS);
});

test('a fetch that ignores the abort keeps its place until it settles', async () => {
  const root = {};
  const pending = [];
  // This fetch does not read the signal, as a page fetch that was written with no signal.
  bindSource(root, 'deaf', { columns: LOAN_COLUMNS, key: 'id', fetch: () => new Promise((done) => { pending.push(() => done(LOANS)); }) });
  const tick = () => new Promise((done) => setTimeout(done, 0));
  for (let round = 0; round < 20; round += 1) {
    const controller = new AbortController();
    const open = resolveSource(root, 'deaf', { signal: controller.signal });
    controller.abort();
    await assert.rejects(open, /the open was cancelled/);
  }
  await tick();
  assert.equal(pending.length, 4);
  // A live open waits until a call settles.
  const live = resolveSource(root, 'deaf');
  await tick();
  assert.equal(pending.length, 4);
  pending[0]();
  await tick();
  assert.equal(pending.length, 5);
  pending[4]();
  assert.deepEqual(await live, LOANS);
  pending.slice(1, 4).forEach((done) => done());
});

test('a sync throw and a reject after the abort free the place, and the next queued open starts', async () => {
  const root = {};
  const modes = [];
  const calls = [];
  bindSource(root, 'mixed', { columns: LOAN_COLUMNS, key: 'id', fetch: ({ signal }) => {
    if (modes.shift() === 'throw') throw new Error('offline');
    return new Promise((done, fail) => {
      calls.push({ signal, done: () => done(LOANS), fail: () => fail(new Error('aborted')) });
    });
  } });
  const tick = () => new Promise((done) => setTimeout(done, 0));
  const controllers = Array.from({ length: 4 }, () => new AbortController());
  const active = controllers.map(({ signal }) => resolveSource(root, 'mixed', { signal }));
  active.forEach((open) => open.catch(() => {}));
  await tick();
  assert.equal(calls.length, 4);
  // The next open throws at once when it starts. The open after it waits for a place.
  modes.push('throw', 'pending');
  const thrower = resolveSource(root, 'mixed');
  const next = resolveSource(root, 'mixed');
  await tick();
  assert.equal(calls.length, 4);
  // A call that rejects after its abort gives its place to the thrower. The sync throw gives its place to next.
  controllers[0].abort();
  await assert.rejects(active[0], /the open was cancelled/);
  await tick();
  assert.equal(calls.length, 4);
  calls[0].fail();
  await assert.rejects(thrower, /the fetch failed/);
  await tick();
  assert.equal(calls.length, 5);
  calls[4].done();
  assert.deepEqual(await next, LOANS);
  calls.slice(1, 4).forEach((call) => call.done());
});

test('an open leaves no abort listener on the signal when its fetch ends', async () => {
  const root = {};
  let fail = false;
  bindSource(root, 'reused', { columns: LOAN_COLUMNS, key: 'id', fetch: async () => {
    if (fail) throw new Error('offline');
    return LOANS;
  } });
  const shared = new AbortController();
  for (let index = 0; index < 12; index += 1) assert.deepEqual(await resolveSource(root, 'reused', { signal: shared.signal }), LOANS);
  fail = true;
  await assert.rejects(resolveSource(root, 'reused', { signal: shared.signal }), /the fetch failed/);
  assert.equal(getEventListeners(shared.signal, 'abort').length, 0);
  shared.abort();
});

test('a view of an unknown source is refused', () => {
  const errors = checkView(page(), { source: 'members', columns: ['name'] }, ALL);
  assert.deepEqual(errors, ['value.source: no source with the name "members" is bound on this page']);
  assert.deepEqual(checkView({}, { source: 'loans', columns: ['title'] }, ALL).length, 1);
});

test('a view with an unknown column is refused', () => {
  const root = page();
  const errors = checkView(root, {
    source: 'loans',
    columns: ['title', 'shelf'],
    view: { sort: { column: 'author', order: 'ascending' }, filter: { column: 'branch', equals: 'north' }, group: { column: 'kind' } },
  }, ALL);
  assert.deepEqual(errors, [
    'value.columns[1]: the source loans has no column "shelf"',
    'value.view.sort.column: the source loans has no column "author"',
    'value.view.filter.column: the source loans has no column "branch"',
    'value.view.group.column: the source loans has no column "kind"',
  ]);
});

test('an object in a name field gives an error text and does not stop the check', async () => {
  const root = page();
  const bad = { toString: null };
  assert.deepEqual(checkView(root, { source: bad, columns: ['title'] }, ALL),
    ['value.source: no source with the name a value of type object is bound on this page']);
  assert.deepEqual(checkView(root, {
    source: 'loans',
    columns: ['title', bad],
    view: { sort: { column: bad, order: 'ascending' }, group: { column: [bad] } },
  }, ALL), [
    'value.columns[1]: the source loans has no column a value of type object',
    'value.view.sort.column: the source loans has no column a value of type object',
    'value.view.group.column: the source loans has no column a value of type object',
  ]);
  const view = await openView(root, { source: 'loans', columns: ['title'] }, ALL);
  assert.deepEqual(view.change({ sort: { column: bad, order: 'ascending' } }),
    ['value.view.sort.column: the source loans has no column a value of type object']);
  await assert.rejects(resolveSource(root, bad), /no source with the name a value of type object/);
});

// Values that are not plain data. Some of them cannot be copied: a function, a symbol, a getter that
// throws and a revoked proxy. The test has no DOM, so a revoked proxy stands for a value of the platform.
function badInputs() {
  const cycle = { a: 1 };
  cycle.self = cycle;
  const throwing = {};
  Object.defineProperty(throwing, 'x', { enumerable: true, get: () => { throw new Error('getter'); } });
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  return [
    ['null', null], ['an array', [1, 'two']], ['a nested object', { a: { b: { c: [1, { d: 'x' }] } } }],
    ['an object with no toString', { toString: null }], ['a function', () => 'x'], ['a symbol', Symbol('x')],
    ['a getter that throws', throwing], ['a cycle', cycle], ['a revoked proxy', proxy],
  ];
}

// Call a function. Give the result, the rejection or the throw.
async function outcome(call) {
  let value;
  try {
    value = call();
  } catch (error) {
    return { threw: error };
  }
  if (!(value instanceof Promise)) return { value };
  try {
    return { resolved: await value };
  } catch (error) {
    return { rejected: error };
  }
}

test('each public function gives error texts or a rejected promise for each bad input, and never throws', async () => {
  const source = { name: 'loans', types: new Map([['id', 'text']]), choices: new Map(), key: 'id' };
  const value = { source: 'loans', columns: ['id'], view: { sort: { column: 'id', order: 'ascending' } } };
  const opened = await openView(page(), value, ALL);
  // Each call gives a bad input in one place. Each object, also a function, is a valid root for a bind.
  const calls = [
    ['looksLikeCode', (bad) => looksLikeCode(bad)],
    ['rowErrors source', (bad) => rowErrors(bad, [{ id: 'L-1' }])],
    ['rowErrors rows', (bad) => rowErrors(source, bad)],
    ['bindSource root', (bad) => bindSource(bad, 'probe', { columns: LOAN_COLUMNS, rows: [] }),
      (label) => !['null', 'a symbol'].includes(label)],
    ['bindSource name', (bad) => bindSource({}, bad, { columns: LOAN_COLUMNS, rows: [] })],
    ['bindSource spec', (bad) => bindSource({}, 'probe', bad)],
    ['bindSource columns', (bad) => bindSource({}, 'probe', { columns: bad, rows: [] })],
    ['bindSource rows', (bad) => bindSource({}, 'probe', { columns: LOAN_COLUMNS, rows: bad })],
    ['resolveSource root', (bad) => resolveSource(bad, 'loans')],
    ['resolveSource name', (bad) => resolveSource(page(), bad)],
    ['checkView root', (bad) => checkView(bad, value, ALL)],
    ['checkView value', (bad) => checkView(page(), bad, ALL)],
    ['checkView operations', (bad) => checkView(page(), value, bad)],
    ['applyView root', (bad) => applyView(bad, LOANS, value, ALL)],
    ['applyView rows', (bad) => applyView(page(), bad, value, ALL)],
    ['applyView value', (bad) => applyView(page(), LOANS, bad, ALL)],
    ['applyView operations', (bad) => applyView(page(), LOANS, value, bad)],
    ['openView root', (bad) => openView(bad, value, ALL)],
    ['openView value', (bad) => openView(page(), bad, ALL)],
    ['openView operations', (bad) => openView(page(), value, bad)],
    ['change', (bad) => opened.change(bad)],
  ];
  for (const [name, call, valid = () => false] of calls) {
    for (const [label, bad] of badInputs()) {
      const where = `${name} with ${label}`;
      const result = await outcome(() => call(bad));
      assert.ok(!('threw' in result), `${where} threw ${result.threw}`);
      assert.ok(!('resolved' in result), `${where} did not reject`);
      if ('rejected' in result) {
        assert.ok(result.rejected instanceof Error && typeof result.rejected.message === 'string'
          && result.rejected.message.length > 0, where);
        continue;
      }
      if (name === 'looksLikeCode') {
        assert.equal(result.value, false, where);
        continue;
      }
      const errors = Array.isArray(result.value) ? result.value : result.value.errors;
      assert.ok(Array.isArray(errors) && errors.every((error) => typeof error === 'string'), where);
      if (!valid(label)) assert.ok(errors.length > 0, `${where} gave no error`);
    }
  }
  // The bad inputs did not change the open view.
  assert.deepEqual(opened.result().keys, ['L-1', 'L-2', 'L-3', 'L-4', 'L-5']);
});

test('a view operation that the component does not declare is refused', () => {
  const root = page();
  const value = { source: 'loans', columns: ['title'], view: { filter: { column: 'status', equals: 'overdue' }, tab: { index: 1 } } };
  assert.deepEqual(checkView(root, value, ['sort', 'page']), [
    'value.view.filter: the component does not declare the operation filter',
    'value.view: unknown view operation "tab"',
  ]);
  assert.match(checkView(root, value, ['sort', 'formula']).join('; '), /^operations:/);
  assert.match(checkView(root, value, ['sort', 'sort']).join('; '), /^operations:/);
});

test('a view value is checked against the column type and the operator', () => {
  const root = page();
  const view = {
    filter: [
      { column: 'fee', equals: '3' },
      { column: 'fee', contains: 3 },
      { column: 'status', 'at-least': 'open' },
      { column: 'due', 'at-most': '2026-13-01' },
      { column: 'status', 'one-of': [] },
      { column: 'status', equals: 'open', 'not-equals': 'returned' },
      { column: 'status', like: 'open' },
    ],
    sort: { column: 'due', order: 'up' },
    page: { size: 0, index: -1 },
  };
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title', 'title'], view }, ALL), [
    'value.columns[1]: the column title is in the list two times',
    'value.view.filter[0].equals: must be a finite number, as the column type is number',
    'value.view.filter[1].contains: works only on a text column, and fee is number',
    'value.view.filter[2].at-least: works only on a number or date column, and status is enum',
    'value.view.filter[3].at-most: must be a date in the form YYYY-MM-DD, as the column type is date',
    'value.view.filter[4].one-of: must be a list of 1 to 20 values',
    'value.view.filter[5]: give exactly one operator from equals, not-equals, one-of, at-least, at-most, contains',
    'value.view.filter[6]: unknown operator "like"',
    'value.view.filter[6]: give exactly one operator from equals, not-equals, one-of, at-least, at-most, contains',
    'value.view.sort.order: must be ascending or descending',
    'value.view.page.size: must be an integer from 1 to 100',
    'value.view.page.index: must be an integer from 0 to 10000',
  ]);
});

test('an enum column permits only its declared values', () => {
  const root = page();
  const status = (value) => checkView(root, { source: 'loans', columns: ['title'], view: { filter: { column: 'status', ...value } } }, ALL);
  assert.deepEqual(status({ equals: 'lost' }),
    ['value.view.filter.equals: must be one of the values that the column declares, as the column type is enum']);
  assert.deepEqual(status({ 'one-of': ['open', 'Open'] }),
    ['value.view.filter.one-of[1]: must be one of the values that the column declares, as the column type is enum']);
  assert.deepEqual(status({ contains: 'open' }), ['value.view.filter.contains: works only on a text column, and status is enum']);
  assert.deepEqual(status({ 'not-equals': 'returned' }), []);
  assert.throws(() => page([{ ...LOANS[0], status: 'lost' }]), /rows\[0\]\.status: must be one of the values that the column declares or null/);
  const other = {};
  assert.match(bindError(other, 'a', { columns: [{ name: 'x', type: 'enum' }], rows: [] }), /columns\[0\]\.values/);
  assert.match(bindError(other, 'b', { columns: [{ name: 'x', type: 'enum', values: ['a', 'a'] }], rows: [] }),
    /columns\[0\]\.values/);
  assert.match(bindError(other, 'c', { columns: [{ name: 'x', type: 'text', values: ['a'] }], rows: [] }), /unknown key/);
  assert.match(bindError(other, 'd', { columns: LOAN_COLUMNS, key: 'status', rows: [] }), /^key:/);
  const handle = bindSource(other, 'e', { columns: LOAN_COLUMNS, rows: [] }).source;
  assert.deepEqual(handle.columns[3], { name: 'status', type: 'enum', values: ['overdue', 'open', 'returned'] });
  const sorted = applied(root, LOANS, { source: 'loans', columns: ['id'], view: { sort: { column: 'status', order: 'ascending' } } }, ALL);
  assert.deepEqual(sorted.rows.map((row) => row.id), ['L-2', 'L-4', 'L-1', 'L-3', 'L-5']);
});

test('the code check of a long text is linear in the length of the text', () => {
  // A quadratic check took about 0.5 s for 32K characters and 7 s for 64K characters, and blocked the page.
  const root = page();
  const long = ['a'.repeat(65536), `${'a1_'.repeat(30000)} x`, `${'a '.repeat(40000)}(`, `function${' '.repeat(65536)}x`,
    `new A${' '.repeat(65536)}x`, `${'a.'.repeat(30000)}!`, `${' '.repeat(65536)}x`];
  for (const text of long) {
    const start = performance.now();
    assert.equal(looksLikeCode(text), false);
    const errors = checkView(root, { source: 'loans', columns: ['title'], view: { filter: { column: 'status', equals: text } } }, ALL);
    assert.ok(performance.now() - start < 250, `${text.length} characters`);
    assert.ok(errors.length > 0);
  }
  assert.ok(looksLikeCode(`${'a'.repeat(65536)}(`));
});

test('a fill refuses expression text in names, filters and sort settings, and accepts it as a row key or a closed group value', async () => {
  const root = page();
  const source = { source: 'loans', columns: ['title'] };
  for (const text of [...EXPRESSIONS, MARKUP]) {
    assert.ok(looksLikeCode(text), text);
    for (const value of viewFields(text)) {
      const errors = checkView(root, value, ALL);
      assert.equal(errors.length, 1, `${text}: ${errors}`);
      assert.match(errors[0], /looks like an expression, a formula or a function name/);
      const issues = sourceShapeDiagnostics(value, ALL, 'data.source');
      assert.deepEqual(issues.map(({ code }) => code), ['invalid-data']);
    }
    // A row key and a closed group value are literal data. They only select rows or groups with the same value.
    const expand = { expand: { key: text } };
    const group = { group: { column: 'title', collapsed: [text] } };
    for (const view of [expand, group]) {
      const value = { ...source, view };
      assert.deepEqual(sourceShapeDiagnostics(value, ALL, 'data.source'), []);
      const result = applied(root, LOANS, value, ALL);
      assert.equal(result.expanded, null);
      assert.equal(result.rows.length, LOANS.length);
      assert.ok(result.groups === null || result.groups.every(({ collapsed }) => !collapsed));
    }

    const rows = [{ ...LOANS[0], id: text }, { ...LOANS[1], title: text }];
    const value = { ...source, view: { ...expand, ...group } };
    const matching = page(rows);
    const opened = await openView(matching, value, ALL);
    assert.deepEqual(opened.result().keys, [text]);
    assert.deepEqual(opened.result().expanded, { title: LOANS[0].title });
    assert.deepEqual(opened.result().groups.map(({ value, collapsed }) => [value, collapsed]), [[LOANS[0].title, false], [text, true]]);
    const saved = JSON.parse(JSON.stringify(opened.value()));
    assert.deepEqual(saved, value);
    assert.deepEqual((await openView(matching, saved, ALL)).result(), opened.result());
  }
  for (const text of ['overdue', 'Smith (Jr)', 'new arrivals', 'return desk', 'Q&A', 'A-1', '2026-12-01']) {
    assert.equal(looksLikeCode(text), false, text);
  }
  // A name before "(" can start with a digit, if it has a letter, "_" or "$". A number before "(" is not a name.
  for (const text of ['a1(', '1a(', '_(', '$x(2)', 'id: x9(']) assert.ok(looksLikeCode(text), text);
  for (const text of ['12(', '3 (x)', 'x (y)', '(a)']) assert.equal(looksLikeCode(text), false, text);
  // A function cannot be copied. The kit does not read the input again to find the path.
  const call = () => 'overdue';
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title'], view: { filter: { column: 'status', equals: call } } }, ALL),
    ['value: must be plain data: text, a finite number, true, false, null, a list or an object']);
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title'], view: { page: new Date(0) } }, ALL),
    ['value.view.page: must be plain data: text, a finite number, true, false, null, a list or an object']);
});

test('the filter view of the composition case shows only overdue loans', () => {
  const { value, operations } = tableOf(caseOf('compose-filter-view'));
  assert.deepEqual(value.view, { filter: { column: 'status', equals: 'overdue' } });
  const root = page();
  assert.deepEqual(checkView(root, value, operations), []);
  const result = applied(root, LOANS, value, operations);
  assert.deepEqual(result.rows, [
    { title: 'Bread at home', due: '2026-11-28', status: 'overdue' },
    { title: 'Clay pots', due: '2026-11-20', status: 'overdue' },
  ]);
  assert.deepEqual(result.keys, ['L-2', 'L-4']);
});

test('the sort view of the composition case orders by pickup', () => {
  const { value, operations } = tableOf(caseOf('compose-orders-overview'));
  assert.deepEqual(value.view, { sort: { column: 'pickup', order: 'ascending' } });
  const root = {};
  const columns = [{ name: 'customer', type: 'text' }, { name: 'item', type: 'text' }, { name: 'pickup', type: 'text' }];
  const rows = [
    { customer: 'Ana', item: 'Rye', pickup: '16:00' },
    { customer: 'Ben', item: 'Spelt', pickup: '09:30' },
    { customer: 'Cy', item: 'Oat', pickup: '12:15' },
  ];
  bindSource(root, 'orders', { columns, rows });
  assert.deepEqual(applied(root, rows, value, operations).rows.map((row) => row.customer), ['Ben', 'Cy', 'Ana']);
  assert.deepEqual(checkView(root, { ...value, view: { filter: { column: 'item', equals: 'Rye' } } }, ['sort', 'page']),
    ['value.view.filter: the component does not declare the operation filter']);
});

test('a sort keeps a null cell last in each order, and keeps the order of equal rows', () => {
  const root = page();
  const sorted = (order) => applied(root, LOANS, { source: 'loans', columns: ['id'], view: { sort: { column: 'due', order } } }, ALL)
    .rows.map((row) => row.id);
  assert.deepEqual(sorted('ascending'), ['L-4', 'L-2', 'L-5', 'L-1', 'L-3']);
  assert.deepEqual(sorted('descending'), ['L-1', 'L-5', 'L-2', 'L-4', 'L-3']);
  const byFee = applied(root, LOANS, { source: 'loans', columns: ['id'], view: { sort: { column: 'fee', order: 'ascending' } } }, ALL);
  assert.deepEqual(byFee.rows.map((row) => row.id), ['L-1', 'L-3', 'L-5', 'L-2', 'L-4']);
});

test('the filter operators narrow the rows', () => {
  const root = page();
  const ids = (filter) => applied(root, LOANS, { source: 'loans', columns: ['id'], view: { filter } }, ALL).rows.map((row) => row.id);
  assert.deepEqual(ids({ column: 'status', 'not-equals': 'open' }), ['L-2', 'L-4', 'L-5']);
  assert.deepEqual(ids({ column: 'status', 'one-of': ['returned', 'overdue'] }), ['L-2', 'L-4', 'L-5']);
  assert.deepEqual(ids({ column: 'fee', 'at-least': 1.5 }), ['L-2', 'L-4']);
  assert.deepEqual(ids({ column: 'due', 'at-most': '2026-11-30' }), ['L-2', 'L-4']);
  assert.deepEqual(ids({ column: 'title', contains: 'BIRD' }), ['L-3']);
  assert.deepEqual(ids([{ column: 'status', equals: 'open' }, { column: 'due', 'at-least': '2026-12-01' }]), ['L-1']);
});

const viewCases = JSON.parse(readFileSync(new URL('../conformance/v1/view/operations.json', import.meta.url), 'utf8'));
const viewValue = (view) => ({ source: 'loans', columns: ['title', 'status'], view });

for (const component of ['table', 'data-grid']) {
  const operations = CATALOG[component].data.source.operations;
  test(`${component} accepts the grouped start view and gives one code for each shape refusal`, () => {
    assert.equal(CATALOG[component].version, component === 'table' ? '1.3.0' : '1.2.0');
    assert.deepEqual(new Set(operations), new Set(ALL));
    const columns = component === 'table' ? ['Title', 'Status'] : ['title', 'status'].map((key) => ({
      component: 'data-grid-column', version: '1.0.0', data: { key, label: key, type: 'text' },
    }));
    assert.deepEqual(validateFill({ component, version: '1.2.0', data: {
      label: 'Loans', columns, source: viewValue(viewCases.cases[0].view),
    }, slots: { authorship: { type: 'agent', id: 'reader' } } }), []);
    for (const { name, view, code, path } of viewCases.refusals) {
      const issues = sourceShapeDiagnostics(viewValue(view), operations, 'data.source');
      assert.deepEqual(issues.map((issue) => [issue.code, issue.path]), [[code, path]], name);
    }
  });
}

test('a chart and a card grid still refuse group and expand', () => {
  for (const component of ['chart', 'card-grid']) {
    const operations = CATALOG[component].data.source.operations;
    const { group, expand } = viewCases.cases[0].view;
    const issues = sourceShapeDiagnostics(viewValue({ group, expand }), operations, 'data.source');
    assert.deepEqual(issues.map(({ code, path }) => [code, path]), [
      ['not-allowed-value', 'data.source.view.group'], ['not-allowed-value', 'data.source.view.expand'],
    ]);
  }
});

for (const { name, view, groups, keys, page: expectedPage, expanded } of viewCases.cases) {
  test(name, () => {
    const root = {};
    assert.deepEqual(bindSource(root, 'loans', viewCases.source).errors, []);
    const result = applied(root, viewCases.source.rows, viewValue(view), ALL);
    assert.deepEqual(result.groups.map((group) =>
      [group.value, group.count, group.collapsed, group.rows.map((row) => row.title)]), groups);
    assert.deepEqual(result.keys, keys);
    assert.deepEqual(result.page, expectedPage);
    assert.deepEqual(result.expanded, expanded);
  });
}

for (const { name, keyless, view, error } of viewCases.boundRefusals) {
  test(name, () => {
    const root = {};
    const { key, ...spec } = viewCases.source;
    assert.deepEqual(bindSource(root, 'loans', keyless ? spec : viewCases.source).errors, []);
    assert.deepEqual(checkView(root, viewValue(view), ALL), [error]);
  });
}

test('collapse and expansion are replayable state, and hiding a row keeps its key', async () => {
  const root = {};
  const { columns, key, rows } = viewCases.source;
  let fetches = 0;
  bindSource(root, 'loans', { columns, key, fetch: async () => { fetches += 1; return rows; } });
  const state = { group: { column: 'status', collapsed: ['late'] }, expand: { key: 'L-1' }, page: { size: 1, index: 0 } };
  const opened = await openView(root, viewValue(state), ALL);
  assert.equal(opened.result().expanded?.title, 'River maps');
  assert.deepEqual(opened.change({ ...state, page: { size: 1, index: 99 } }), []);
  assert.equal(opened.value().view.page.index, 3);
  assert.equal(opened.result().expanded, null);
  assert.deepEqual(opened.change({ ...state, filter: { column: 'status', equals: 'late' } }), []);
  assert.deepEqual(opened.result().groups.map(({ value, collapsed }) => [value, collapsed]), [['late', true]]);
  assert.equal(opened.result().expanded, null);
  assert.equal(opened.value().view.expand.key, 'L-1');
  assert.deepEqual(opened.change(state), []);
  assert.equal(opened.result().expanded?.title, 'River maps');
  assert.equal(fetches, 1);
  const replayed = await openView(root, JSON.parse(JSON.stringify(opened.value())), ALL);
  assert.deepEqual(replayed.result(), opened.result());
  const extra = [{ ...rows[0], extra: 'Undeclared' }];
  assert.match(applyError(root, extra, viewValue(state), ALL), /the source has no column "extra"/);
});

test('group values and row keys are literal data, including long text', async () => {
  const literal = '<script>' + 'a'.repeat(501);
  const root = {};
  const rows = [{ ...viewCases.source.rows[0], id: literal, status: literal }];
  bindSource(root, 'loans', { ...viewCases.source, rows });
  const state = { group: { column: 'status' }, expand: { key: literal } };
  const opened = await openView(root, viewValue(state), ALL);
  assert.equal(opened.result().groups[0].value, literal);
  assert.equal(opened.result().expanded?.title, 'River maps');
  assert.deepEqual(opened.change({ ...state, group: { column: 'status', collapsed: [literal] } }), []);
  assert.equal(opened.result().groups[0].collapsed, true);
  assert.equal(opened.result().expanded, null);
});

test('collapse state can hold more groups than the ordinary view item limit', () => {
  const rows = Array.from({ length: 501 }, (_, index) => ({ ...viewCases.source.rows[0], id: `L-${index}` }));
  const root = {};
  bindSource(root, 'loans', { ...viewCases.source, rows });
  const result = applied(root, rows, viewValue({ group: { column: 'id', collapsed: rows.map(({ id }) => id) } }), ALL);
  assert.equal(result.rows.length, 0);
  assert.equal(result.groups.length, 501);
  assert.equal(result.page.total, 0);
});

test('a view result never adds a row or a column to the resolved rows', () => {
  const root = page();
  const result = applied(root, LOANS, { source: 'loans', columns: ['title', 'due'] }, ALL);
  assert.equal(result.rows.length, LOANS.length);
  result.rows.forEach((row, index) => assert.deepEqual(row, { title: LOANS[index].title, due: LOANS[index].due }));
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.rows) && Object.isFrozen(result.rows[0]));
  assert.match(applyError(root, [{ id: 'L-9' }], { source: 'loans', columns: ['title'] }, ALL), /source loans: rows\[0\]/);
  assert.match(applyError(root, LOANS, { source: 'loans', columns: ['title'], view: { sort: 'due' } }, ALL),
    /value\.view\.sort: must be an object/);
});

test('a person changes the view state with no model call and no new fetch', async () => {
  const root = {};
  let fetches = 0;
  bindSource(root, 'loans', { columns: LOAN_COLUMNS, key: 'id', fetch: async () => { fetches += 1; return LOANS; } });
  // A model call goes over the network. Count each network call after the open.
  let networkCalls = 0;
  const saved = globalThis.fetch;
  const start = { source: 'loans', columns: ['title', 'status'], view: { sort: { column: 'due', order: 'ascending' } } };
  const view = await openView(root, start, ['sort', 'filter', 'page']);
  globalThis.fetch = async () => { networkCalls += 1; throw new Error('no network in this test'); };
  try {
    assert.deepEqual(view.result().rows.map((row) => row.title).slice(0, 2), ['Clay pots', 'Bread at home']);

    assert.deepEqual(view.change({ sort: { column: 'title', order: 'descending' }, filter: { column: 'status', equals: 'open' } }), []);
    assert.deepEqual(view.result().rows.map((row) => row.title), ['River maps', 'Night birds']);
    assert.deepEqual(view.value().view.filter, { column: 'status', equals: 'open' });

    const before = view.result();
    assert.deepEqual(view.change({ group: { column: 'status' } }), ['value.view.group: the component does not declare the operation group']);
    assert.deepEqual(view.change({ filter: { column: 'status', equals: 'title()' } }).length, 1);
    assert.equal(view.result(), before);

    const state = { page: { size: 1, index: 0 } };
    assert.deepEqual(view.change(state), []);
    state.page.index = 3;
    assert.equal(view.result().page.index, 0);
  } finally {
    globalThis.fetch = saved;
  }
  assert.equal(fetches, 1);
  assert.equal(networkCalls, 0);
});

test('a change of the input during the fetch does not change the checked view', async () => {
  const root = {};
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  bindSource(root, 'loans', { columns: LOAN_COLUMNS, key: 'id', fetch: async () => { await gate; return LOANS; } });
  const value = { source: 'loans', columns: ['title'], view: { filter: { column: 'status', equals: 'overdue' } } };
  const opening = openView(root, value, ['filter']);
  value.columns.push('shelf');
  value.view.filter.equals = 'open';
  value.view.group = { column: 'status' };
  release();
  const view = await opening;
  assert.deepEqual(view.value(), { source: 'loans', columns: ['title'], view: { filter: { column: 'status', equals: 'overdue' } } });
  assert.deepEqual(view.result().rows, [{ title: 'Bread at home' }, { title: 'Clay pots' }]);
});

test('the kit reads each input one time, so a getter cannot change a checked value', () => {
  const root = page();
  let reads = 0;
  const filter = { column: 'status' };
  Object.defineProperty(filter, 'equals', { enumerable: true, get: () => (reads++ === 0 ? 'overdue' : 'open') });
  const result = applied(root, LOANS, { source: 'loans', columns: ['id'], view: { filter } }, ALL);
  assert.equal(reads, 1);
  assert.deepEqual(result.keys, ['L-2', 'L-4']);
  // An object that occurs two times in the value is read one time. Both places get the same copy.
  reads = 0;
  const twice = applied(root, LOANS, { source: 'loans', columns: ['id'], view: { filter: [filter, filter] } }, ALL);
  assert.equal(reads, 1);
  assert.deepEqual(twice.keys, ['L-2', 'L-4']);
  // A shared object counts at each place where it occurs, so repeated references cannot pass the item limit.
  const shared = Array.from({ length: 300 }, () => 'open');
  assert.deepEqual(checkView(root, { source: 'loans', columns: ['title'], view: { filter: [shared, shared] } }, ALL),
    ['value.view.filter[1][192]: the value has more than 500 items']);
  const many = Array.from({ length: 400 }, () => shared);
  const errors = checkView(root, { source: 'loans', columns: ['title'], view: { filter: many } }, ALL);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /: the value has more than 500 items$/);

  let cellReads = 0;
  const row = { ...LOANS[0] };
  Object.defineProperty(row, 'status', { enumerable: true, get: () => (cellReads++ === 0 ? 'open' : 'lost') });
  const other = {};
  bindSource(other, 'loans', { columns: LOAN_COLUMNS, key: 'id', rows: [row] });
  assert.equal(cellReads, 1);
  assert.deepEqual(applied(other, [{ ...LOANS[0] }], { source: 'loans', columns: ['status'] }, ALL).rows, [{ status: 'open' }]);
  // A new read gives the value lost. The kit checks that copy, and refuses it.
  assert.match(applyError(other, [row], { source: 'loans', columns: ['status'] }, ALL), /rows\[0\]\.status: must be one of the values/);
  assert.equal(cellReads, 2);
});

test('the open view keeps a frozen copy of the operations and the checked state', async () => {
  const root = page();
  const operations = ['sort'];
  const view = await openView(root, { source: 'loans', columns: ['id'], view: { sort: { column: 'id', order: 'descending' } } }, operations);
  operations.push('filter', 'group');
  assert.deepEqual(view.change({ filter: { column: 'status', equals: 'open' } }),
    ['value.view.filter: the component does not declare the operation filter']);
  const copy = view.value();
  copy.view.sort.order = 'ascending';
  assert.deepEqual(view.result().keys, ['L-5', 'L-4', 'L-3', 'L-2', 'L-1']);
});

test('a bind reads each field of the spec one time', () => {
  let reads = 0;
  const column = { type: 'text' };
  Object.defineProperty(column, 'name', { enumerable: true, get: () => (reads++ === 0 ? 'title' : 'Title()') });
  const handle = bindSource({}, 'books', { columns: [column], rows: [{ title: 'River maps' }] }).source;
  assert.equal(reads, 1);
  assert.deepEqual(handle.columns, [{ name: 'title', type: 'text' }]);
});

// The format of a column (mohanraj00/mugham#316). It changes only the text that a component shows.
const FORMATTED = LOAN_COLUMNS.map((column) => ({ ...column,
  ...({ fee: { format: 'currency', currency: 'EUR' }, due: { format: 'date' } })[column.name] }));

test('a column of a source has a format for its type', () => {
  const handle = bindSource({}, 'loans', { columns: [...FORMATTED, { name: 'share', type: 'number', format: 'percent' },
    { name: 'sent', type: 'text', format: 'date-time' }], rows: [] }).source;
  assert.deepEqual(handle.columns.slice(2), [{ name: 'due', type: 'date', format: 'date' },
    { name: 'status', type: 'enum', values: ['overdue', 'open', 'returned'] }, { name: 'fee', type: 'number', format: 'currency', currency: 'EUR' },
    { name: 'share', type: 'number', format: 'percent' }, { name: 'sent', type: 'text', format: 'date-time' }]);
  assert.ok(Object.isFrozen(handle.columns[4]));
});

test('a source refuses a format of a different type, an unknown format and a wrong currency', () => {
  for (const [column, error] of [
    [{ type: 'number', format: 'date' }, 'columns[0].format: must be one of number, percent, currency'],
    [{ type: 'number', format: 'money' }, 'columns[0].format: must be one of number, percent, currency'],
    [{ type: 'date', format: 'date-time' }, 'columns[0].format: must be one of date'],
    [{ type: 'text', format: 'name' }, 'columns[0].format: must be one of date-time'],
    [{ type: 'number', format: 'currency' }, 'columns[0].currency: must be a currency code of 3 capital letters'],
    [{ type: 'number', format: 'currency', currency: 'eur' }, 'columns[0].currency: must be a currency code of 3 capital letters'],
    [{ type: 'number', format: 'percent', currency: 'EUR' }, 'columns[0].currency: only the format currency has a currency code'],
    [{ type: 'number', currency: 'EUR' }, 'columns[0].currency: only the format currency has a currency code'],
  ]) assert.equal(bindError({}, 'loans', { columns: [{ name: 'x', ...column }], rows: [] }), error);
  for (const column of [{ type: 'boolean', format: 'number' }, { type: 'enum', values: ['a'], format: 'date' }, { type: 'boolean', currency: 'EUR' }]) {
    assert.match(bindError({}, 'loans', { columns: [{ name: 'x', ...column }], rows: [] }), /^columns\[0\]: unknown key/);
  }
});

test('a fill cannot set a format', () => {
  for (const key of ['format', 'currency', 'timeZone']) {
    assert.ok(sourceShapeDiagnostics({ source: 'loans', columns: ['fee'], [key]: 'EUR' }, ALL, 'value').length > 0, key);
  }
});

test('a format does not change a row of a view: sort, filter, group and page use the raw values', () => {
  for (const [view, ids] of [[{ sort: { column: 'fee', order: 'descending' } }, ['L-4', 'L-2', 'L-1', 'L-3', 'L-5']], [{ filter: { column: 'fee', equals: 1.5 } }, ['L-2']],
    [{ filter: { column: 'due', equals: '2026-12-10' } }, ['L-1']], [{ group: { column: 'fee' } }, ['L-1', 'L-3', 'L-5', 'L-2', 'L-4']],
    [{ sort: { column: 'due', order: 'ascending' }, page: { size: 2, index: 1 } }, ['L-5', 'L-1']]]) {
    const results = [LOAN_COLUMNS, FORMATTED].map((columns) => {
      const root = {};
      bindSource(root, 'loans', { columns, key: 'id', rows: LOANS });
      return applied(root, LOANS, { source: 'loans', columns: ['title', 'due', 'fee'], view }, ALL);
    });
    assert.deepEqual(results[1].rows.map(({ title }) => LOANS.find((loan) => loan.title === title).id), ids, JSON.stringify(view));
    assert.deepEqual(results[1], results[0], JSON.stringify(view));
  }
});

// A citation for each cell of a column (docs/guides/adaptive.md, "Cite a cell of a source", mohanraj00/mugham#353).
// Each expected result comes from the rules of the guide. The data is synthetic.
const SCHEDULE = { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' };
const NOTICE = { source: 'Synthetic fee notice', locator: 'https://example.org/fees/notice' };
const FEE_COLUMNS = [
  { name: 'id', type: 'text' },
  { name: 'item', type: 'text', citation: 'item_source' },
  { name: 'fee', type: 'number', citation: 'fee_source' },
  { name: 'fee_source', type: 'text' },
  { name: 'item_source', type: 'text' },
];
const FEES = [
  { id: 'F-1', item: 'Late book', fee: 0.5, fee_source: 'schedule', item_source: 'schedule' },
  { id: 'F-2', item: 'Lost card', fee: 3, fee_source: 'notice', item_source: 'schedule' },
  { id: 'F-3', item: 'Room hour', fee: 0, fee_source: null, item_source: null },
];
const FEE_SPEC = { columns: FEE_COLUMNS, key: 'id', citations: { schedule: SCHEDULE, notice: NOTICE }, rows: FEES };
const citesOf = (row) => row[CELL_CITATIONS] ?? null;

test('a source can give a citation for each cell of a column, from the entries of the page', () => {
  const root = {};
  assert.deepEqual(bindSource(root, 'fees', FEE_SPEC).errors, []);
  const { errors, result } = applyView(root, FEES, { source: 'fees', columns: ['item', 'fee'] }, ALL);
  assert.deepEqual(errors, []);
  // A row citation: both cited columns of F-1 name the schedule. A cell citation: the fee of F-2 names the notice.
  assert.deepEqual(result.rows.map(citesOf), [
    { item: SCHEDULE, fee: SCHEDULE },
    { item: SCHEDULE, fee: NOTICE },
    null,
  ]);
  // The citation is not a field of the row, so a copy of a row or a replay has no citation.
  assert.deepEqual(Object.keys(result.rows[0]), ['item', 'fee']);
  assert.deepEqual(structuredClone(result.rows[0]), { item: 'Late book', fee: 0.5 });
  // Two cells that name the same entry show the same citation.
  assert.equal(citesOf(result.rows[0]).fee, citesOf(result.rows[1]).item);
  // A view that shows only the item has only the citation of the item.
  const items = applyView(root, FEES, { source: 'fees', columns: ['item'] }, ALL).result;
  assert.deepEqual(citesOf(items.rows[1]), { item: SCHEDULE });
});

test('each view operation keeps the citation with its cell', () => {
  const root = {};
  bindSource(root, 'fees', FEE_SPEC);
  const view = (more) => applyView(root, FEES, { source: 'fees', columns: ['item', 'fee'], view: more }, ALL).result;
  const fees = (rows) => rows.map((row) => [row.item, citesOf(row)?.fee ?? null]);
  assert.deepEqual(fees(view({ sort: { column: 'fee', order: 'descending' } }).rows),
    [['Lost card', NOTICE], ['Late book', SCHEDULE], ['Room hour', null]]);
  assert.deepEqual(fees(view({ filter: { column: 'fee', 'at-least': 1 } }).rows), [['Lost card', NOTICE]]);
  assert.deepEqual(fees(view({ page: { size: 1, index: 1 } }).rows), [['Lost card', NOTICE]]);
  const grouped = view({ group: { column: 'fee_source' } });
  assert.deepEqual(grouped.groups.map((group) => [group.value, fees(group.rows)]),
    [['schedule', [['Late book', SCHEDULE]]], ['notice', [['Lost card', NOTICE]]], [null, [['Room hour', null]]]]);
  // A group header has no citation.
  assert.equal(citesOf(grouped.groups[0]), null);
  assert.deepEqual(citesOf(view({ expand: { key: 'F-2' } }).expanded), { item: SCHEDULE, fee: NOTICE });
});

test('a source refuses an unknown citation entry and a cited column with no entries', async () => {
  const bad = (change) => bindError({}, 'fees', { ...FEE_SPEC, ...change });
  assert.equal(bad({ rows: [FEES[0], { ...FEES[1], fee_source: 'notice-9' }] }),
    'source fees: rows[1].fee_source: the source has no citation "notice-9"');
  assert.equal(bad({ citations: undefined }), 'citations: must map 1 to 1000 entry IDs to their citations');
  const { citations, ...plain } = FEE_SPEC;
  assert.equal(bindError({}, 'fees', plain), 'columns[1].citation: the spec has no citations');
  // The key column can be a reference column, but then each key must be an entry ID.
  assert.equal(bad({ columns: FEE_COLUMNS.map((column) => (column.name === 'fee' ? { ...column, citation: 'id' } : column)) }),
    'source fees: rows[0].id: the source has no citation "F-1"; rows[1].id: the source has no citation "F-2"; rows[2].id: the source has no citation "F-3"');
  assert.equal(bad({ columns: FEE_COLUMNS.map((column) => (column.name === 'fee' ? { ...column, citation: 'fee' } : column)) }),
    'columns[2].citation: must name a different text column of the source');
  assert.equal(bad({ columns: FEE_COLUMNS.map((column) => (column.name === 'fee' ? { ...column, citation: 'nothing' } : column)) }),
    'columns[2].citation: must name a different text column of the source');
  assert.equal(bad({ columns: [...FEE_COLUMNS.slice(0, 4), { name: 'item_source', type: 'number' }] }),
    'columns[1].citation: must name a different text column of the source');
  // An entry has the rules of the citation slot, so an http: locator is refused at the path of the entry.
  assert.match(bad({ citations: { schedule: { source: 'Fees', locator: 'http://example.org/fees' } } }), /^citations\.schedule\.locator: /);
  assert.match(bad({ citations: { schedule: { source: 'Fees' } } }), /^citations\.schedule/);
  // The entries have the rules of the citation slot of a fill: each entry agrees with citationErrors.
  for (const citation of [SCHEDULE, { source: 'x'.repeat(120), locator: 'https://example.org' }, { source: 'x'.repeat(121), locator: 'https://example.org' },
    { source: '', locator: 'https://example.org' }, { source: 'Fees', locator: 'https://user@example.org' }, { source: 'Fees', locator: 'https://example.org/a b' },
    { source: 'Fees', locator: `https://example.org/${'a'.repeat(1990)}` }, { source: 'Fees', locator: 'https://example.org', quote: 'x' }, { source: 3, locator: 'https://example.org' }]) {
    assert.equal(bad({ citations: { schedule: citation, notice: NOTICE } }) === '', citationErrors(citation, 'c').length === 0, JSON.stringify(citation).slice(0, 80));
  }
  assert.equal(bad({ citations: { 'bad id': SCHEDULE } }), 'citations: must map 1 to 1000 entry IDs to their citations');
  assert.equal(bad({ citations: {} }), 'citations: must map 1 to 1000 entry IDs to their citations');
  const { key, ...unkeyed } = FEE_SPEC;
  assert.equal(bindError({}, 'fees', unkeyed), 'citations: a spec with citations has a key column');
  // A fetch result gets the same check of each reference.
  const root = {};
  const { rows, ...fetched } = FEE_SPEC;
  bindSource(root, 'fees', { ...fetched, fetch: async () => [{ ...FEES[0], item_source: 'notice-9' }] });
  await assert.rejects(resolveSource(root, 'fees'), /rows\[0\]\.item_source: the source has no citation "notice-9"/);
  // A source with no cited column shows no change.
  assert.equal(citesOf(applyView(page(), LOANS, { source: 'loans', columns: ['title'] }, ALL).result.rows[0]), null);
});
