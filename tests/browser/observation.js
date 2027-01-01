// The observer of docs/contracts/observation.md on each connected path: the fixed workload with and without an observer,
// the editable form, the form card, the data grid, the upload, the approval queue and the offline queue.
// tools/browser_check.mjs loads this page in each media mode. tests/browser/observation.mjs runs the paired comparison.
import { bindSession, mount, observeUI, onAction, queueActions } from '../../src/kit.js';
import { ActionQueue, memoryStore } from '../../src/offline/queue.js';
import { measureWorkload, runWorkload, workloadErrors } from './observation-workload.js';

const mode = new URLSearchParams(location.search).get('mode') || 'light';
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: String(detail) });
const stage = document.getElementById('stage');
const AUTHOR = { type: 'agent', id: 'agent-shelf', name: 'Shelf helper' };
const node = (component, data) => ({ component, version: '1.0.0', data });
const tick = () => new Promise((done) => setTimeout(done, 0));
const until = async (ready) => { for (let i = 0; i < 200 && !ready(); i += 1) await new Promise((done) => setTimeout(done, 5)); };

// The first run also defines the elements.
for (const observe of [false, true]) {
  const errors = workloadErrors(await runWorkload(stage, observe), observe);
  check('workload: each case agrees ' + (observe ? 'with' : 'with no') + ' observer', errors.length === 0, errors.join('; '));
}

// Gives a host with an observer. take() gives the codes since the last call, in order.
function observed() {
  const host = document.createElement('div');
  stage.append(host);
  let records = [];
  const stop = observeUI(host, (batch) => { records.push(...batch); });
  return { host, take: async () => {
    await tick();
    const codes = records.map(({ phase, code }) => phase + '/' + code);
    records = [];
    return codes;
  }, end() { stop(); host.remove(); } };
}
const same = (found, ...expected) => found.join() === expected.join();
const listen = (element, type = 'mu-action') => {
  const requests = [];
  element.addEventListener(type, (event) => requests.push(event.detail));
  return requests;
};
const press = (target, key) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
const typeIn = (input, value) => {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
};

// The data grid: pending, done, refused, no receipt, cancel, a local check, a read-only cell and the page marks.
{
  const { host, take, end } = observed();
  const column = (key, label, type, more = {}) => node('data-grid-column', { key, label, type, ...more });
  const row = (key, label, count, total) => node('data-grid-row', { key, label, cells: [node('number-cell', { value: count }), node('number-cell', { value: total })] });
  const grid = mount('data-grid', { label: 'Shelf counts', columns: [column('count', 'Count', 'number'), column('total', 'Total', 'number', { read_only: true })],
    rows: [row('moss', 'Moss', 14, 20), row('fern', 'Fern', 3, 9)] }, { parent: host, actor: AUTHOR,
    action: { tool: 'shelf.set_count', arguments: {}, title: 'Shelf counts', rows: { moss: 'Moss', fern: 'Fern' }, columns: { count: { label: 'Count', type: 'number' } } } });
  const requests = listen(grid);
  const cell = (line, index) => grid.shadowRoot.querySelectorAll('tbody tr')[line].querySelectorAll('td')[index];
  const edit = (line, value) => {
    cell(line, 0).focus();
    press(cell(line, 0), 'Enter');
    const input = cell(line, 0).querySelector('input');
    typeIn(input, value);
    return input;
  };
  let found = await take();
  check('grid: a mount gives no field record', same(found, 'validation/valid', 'render/rendered'), found);
  press(edit(0, '12'), 'Enter');
  found = await take();
  check('grid: a saved edit is changed, then pending', same(found, 'interaction/changed', 'validation/valid', 'interaction/pending', 'action/pending')
    && grid.dataset.state === 'pending', found);
  grid.receipt({ id: 'marker-wrong-id', ok: true });
  grid.receipt({ id: requests[0].id, ok: true });
  found = await take();
  check('grid: a wrong receipt is ignored and the matching receipt is done', same(found, 'receipt/ignored', 'interaction/base', 'receipt/done'), found);
  press(edit(0, '11'), 'Enter');
  await take();
  grid.receipt({ id: requests[1].id, ok: false, message: 'marker-reason' });
  found = await take();
  check('grid: a refusal shows refused and never done', same(found, 'interaction/refused', 'receipt/refused')
    && cell(0, 0).textContent === '11Not done', found);
  press(edit(1, '4'), 'Enter');
  await take();
  const { key } = requests[2];
  grid.hold({ key, wait: 'sent' });
  grid.hold({ key, wait: 'sent' });
  check('grid: an unchanged wait gives no record', same(await take()), '');
  grid.hold({ key, wait: 'stalled' });
  found = await take();
  check('grid: a try with no receipt is stalled and absent', same(found, 'interaction/stalled', 'action/stalled', 'receipt/absent'), found);
  const canceled = grid.cancel(key);
  const late = grid.receipt({ id: requests[2].id, ok: true });
  found = await take();
  check('grid: a cancel keeps the draft and ignores the late receipt', canceled && late === false
    && same(found, 'interaction/changed', 'action/canceled', 'receipt/ignored') && cell(1, 0).textContent === '4Changed', found);
  press(edit(1, 'marker-input'), 'Enter');
  found = await take();
  check('grid: a local check gives invalid and sends nothing', same(found, 'interaction/invalid', 'validation/invalid') && requests.length === 3, found);
  press(cell(1, 0).querySelector('input'), 'Escape');
  found = await take();
  check('grid: Escape cancels the edit', same(found, 'interaction/changed', 'interaction/canceled'), found);
  cell(0, 1).focus();
  press(cell(0, 1), 'Enter');
  found = await take();
  check('grid: a read-only cell is blocked', same(found, 'interaction/blocked'), found);
  grid.mark({ row: 'fern', column: 'count' }, 'base-changed', 7);
  found = await take();
  check('grid: a new base gives base-changed', same(found, 'interaction/base-changed'), found);
  end();
}

// A newer edit of a cell stays open after the receipt of the earlier value.
{
  const { host, take, end } = observed();
  const grid = mount('data-grid', { label: 'Shelf counts', columns: [node('data-grid-column', { key: 'count', label: 'Count', type: 'number' })],
    rows: [node('data-grid-row', { key: 'moss', label: 'Moss', cells: [node('number-cell', { value: 14 })] })] }, { parent: host, actor: AUTHOR,
    action: { tool: 'shelf.set_count', arguments: {}, title: 'Shelf counts', rows: { moss: 'Moss' }, columns: { count: { label: 'Count', type: 'number' } } } });
  const requests = listen(grid);
  const cell = () => grid.shadowRoot.querySelector('tbody td');
  for (const value of ['12', '11']) {
    cell().focus();
    press(cell(), 'Enter');
    typeIn(cell().querySelector('input'), value);
    press(cell().querySelector('input'), 'Enter');
  }
  await take();
  grid.receipt({ id: requests[0].id, ok: true });
  const found = await take();
  check('grid: a receipt of an earlier value is stale and the newer value goes out', found.includes('receipt/stale') && !found.includes('receipt/done')
    && found.at(-1) === 'action/pending' && requests.length === 2, found);
  end();
}

// The form card: the editor, a local check, a send, a refusal of one field, a cancel and a blocked edit.
{
  const { host, take, end } = observed();
  const card = mount('form-card', { title: 'Shelf count', submit_label: 'Save', sections: [node('form-section', { title: 'Shelf', lines: [
    node('form-line', { field: node('number-field', { name: 'count', label: 'Count', value: 14 }) }),
    node('form-line', { field: node('field', { name: 'shelf', label: 'Shelf', value: 'B-14' }) })] })] },
  { parent: host, actor: AUTHOR, action: { tool: 'shelf.count', label: 'Save', title: 'Shelf count', editable: { count: 'Count', shelf: 'Shelf' } } });
  const requests = listen(card);
  const part = (name) => card.shadowRoot.querySelector(`[part="${name}"]`);
  const input = () => part('editor').querySelector('mu-number-field').shadowRoot.querySelector('input');
  let found = await take();
  check('form card: a mount gives no field record', same(found, 'validation/valid', 'render/rendered'), card.shadowRoot.textContent + found);
  part('value').click();
  typeIn(input(), 'marker-input');
  part('save').click();
  found = await take();
  check('form card: a wrong value is invalid', same(found.filter((item) => !item.startsWith('render') && item !== 'validation/valid'), 'interaction/invalid', 'validation/invalid'), found);
  press(part('editor'), 'Escape');
  found = await take();
  check('form card: Escape cancels the edit', same(found, 'interaction/base', 'interaction/canceled'), found);
  part('value').click();
  typeIn(input(), '12');
  part('save').click();
  found = await take();
  check('form card: a saved value is changed', found.includes('interaction/changed') && found.at(-1) === 'validation/valid', found);
  [...card.shadowRoot.querySelectorAll('button')].at(-1).click();
  part('value').click();
  found = await take();
  check('form card: a pending card blocks a new edit', requests.length === 1 && same(found.sort(), 'action/pending', 'interaction/blocked', 'interaction/pending'), found);
  card.receipt({ id: requests[0]?.id, ok: false, message: 'marker-reason' });
  found = await take();
  check('form card: a refusal shows refused and never done', found.includes('receipt/refused') && found.includes('interaction/refused')
    && !found.includes('receipt/done'), found);
  end();
}

// The updates of the page.
{
  const { host, take, end } = observed();
  const element = mount('editable-form', { title: 'Shelf', submit_label: 'Save', fields: [node('field', { name: 'shelf', label: 'Shelf', value: 'B-14' })] },
    { parent: host, actor: AUTHOR, action: { tool: 'shelf.move', label: 'Save', title: 'Shelf', editable: { shelf: 'Shelf' } } });
  const updates = async () => (await take()).filter((each) => each.startsWith('update/')).join();
  let request = null;
  element.addEventListener('mu-action', (event) => { request = event.detail; });
  await take();
  element.update({ shelf: { value: 'B-15' } }, 2);
  let found = await updates();
  check('update: an accepted update is applied', found === 'update/applied', found);
  element.update({ shelf: { value: 'B-16' } }, 1);
  element.update({ shelf: { value: 16 } }, 3);
  found = await updates();
  check('update: a late and a bad update', found === 'update/stale,update/refused', found);
  typeIn(element.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input'), 'C-2');
  element.shadowRoot.querySelector('form').requestSubmit();
  element.update({ shelf: { value: 'C-3' } }, 3);
  found = await updates();
  check('update: a pending field defers the update', found === 'update/deferred', found);
  element.receipt({ id: request.id, ok: true });
  found = await updates();
  check('update: the deferred update is applied after the receipt', found === 'update/applied', found);
  end();
}

// The editable form: the page marks.
{
  const { host, take, end } = observed();
  const form = mount('editable-form', { title: 'Shelf', submit_label: 'Save', fields: [node('field', { name: 'shelf', label: 'Shelf', value: 'B-14' })] },
    { parent: host, actor: AUTHOR, action: { tool: 'shelf.move', label: 'Save', title: 'Shelf', editable: { shelf: 'Shelf' } } });
  await take();
  form.mark('shelf', 'proposed');
  form.mark('shelf', 'proposed');
  form.mark('shelf', 'stale');
  let found = await take();
  check('form: each new page state gives one record', same(found, 'interaction/proposed', 'interaction/stale'), found);
  typeIn(form.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input'), 'C-2');
  form.mark('shelf', 'base-changed', 'D-3');
  found = await take();
  check('form: a new base gives base-changed', same(found, 'interaction/changed', 'interaction/base-changed'), found);
  end();
}

// The upload: the local check, two files, one receipt for each file, no receipt and a cancel.
{
  const { host, take, end } = observed();
  const limits = { label: 'Attach receipts', accept: ['application/pdf', '.pdf'], max_size: 1000, max_files: 4 };
  const upload = mount('upload', limits, { parent: host, actor: AUTHOR, action: { tool: 'ticket.attach', arguments: {}, ...limits } });
  const requests = listen(upload, 'mu-upload');
  const choose = (...names) => {
    const data = new DataTransfer();
    for (const name of names) data.items.add(new File(['x'], name, { type: name.endsWith('.pdf') ? 'application/pdf' : 'text/plain' }));
    const input = upload.shadowRoot.querySelector('input[type="file"]');
    input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const send = () => upload.shadowRoot.querySelector('[part="send"]').click();
  await take();
  choose('marker-name.txt');
  let found = await take();
  check('upload: a file of a wrong type is invalid', same(found, 'validation/invalid'), found);
  choose('marker-a.pdf', 'marker-b.pdf');
  send();
  found = await take();
  check('upload: each file waits for its own receipt', same(found, 'validation/valid', 'action/pending', 'action/pending') && requests.length === 2, found);
  upload.receipt({ id: 'marker-wrong', ok: true });
  upload.receipt({ id: requests[1].id, ok: true });
  upload.receipt({ id: requests[0].id, ok: false, message: 'marker-reason' });
  found = await take();
  check('upload: one receipt gives one record', same(found, 'receipt/ignored', 'receipt/done', 'receipt/refused'), found);
  upload.patience = 10;
  send();
  await until(() => !upload.shadowRoot.querySelector('[part="cancel"]').hidden);
  upload.shadowRoot.querySelector('[part="cancel"]').click();
  found = await take();
  check('upload: no receipt is absent, and a cancel is canceled', same(found, 'action/pending', 'action/stalled', 'receipt/absent', 'action/canceled'), found);
  end();
}

const button = (parent, label = 'Save sample') => mount('action-button', { label }, { parent, action: { tool: 'library.save', label } });
const click = (element) => element.shadowRoot.querySelector('button').click();

// Approval queue: the receipt of the second item gives one record, and no record for the controls before it.
{
  const { host, take, end } = observed();
  const items = ['move', 'water'].map((id) => ({ id, title: 'Tray ' + id, summary: 'Do the step for the tray.' }));
  const queue = mount('approval-queue', { label: 'Tray approvals', items }, { parent: host, actor: AUTHOR });
  const decision = (tool) => ({ tool, arguments: {}, confirm: { message: 'Is the decision correct?', label: 'Confirm' } });
  for (const { id } of items) queue.bind(id, { approve: decision('garden.approve'), reject: decision('garden.reject') });
  const requests = listen(queue);
  const reject = queue.shadowRoot.querySelectorAll('mu-action-button')[3];
  click(reject);
  reject.shadowRoot.querySelector('[part="accept"]').click();
  await take();
  const wrong = queue.receipt({ id: 'marker-wrong', ok: true });
  let found = await take();
  check('approval queue: a wrong receipt gives one ignored record', wrong === false && same(found, 'receipt/ignored'), found);
  queue.receipt({ id: requests[0].id, ok: true });
  found = await take();
  check('approval queue: an accepted receipt gives done with no ignored record', same(found.filter((item) => item.startsWith('receipt')), 'receipt/done'), found);
  end();
}

// Several dispatches in one task. Nothing takes the first and the third action, so only the second waits.
{
  const { host, take, end } = observed();
  const parts = [0, 1, 2].map(() => document.createElement('div'));
  host.append(...parts);
  const queue = new ActionQueue({ send: async () => null, principal: 'p-1', store: memoryStore(), events: null, locks: null, online: () => true });
  const stops = [queueActions(parts[0], queue), onAction(parts[1], () => new Promise(() => {})), queueActions(parts[2], queue)];
  // The queue takes only an action of its own session, so the element shows that nothing was sent.
  const holders = parts.map((part, index) => {
    const holder = document.createElement('div');
    part.append(holder);
    if (index !== 1) bindSession(holder, { value: 'session-2' });
    return holder;
  });
  const buttons = holders.map((holder) => button(holder));
  await take();
  buttons.forEach((item) => click(item));
  const found = await take();
  check('dispatch: only the try that waits is pending', found.filter((item) => item === 'action/pending').length === 1
    && found.filter((item) => item === 'action/blocked').length === 2
    && buttons.map((item) => item.dataset.state).join() === 'error,pending,error', found + ' ' + buttons.map((item) => item.dataset.state));
  for (const stop of stops) stop();
  end();
}

// Offline queue: a refusal of the queue is blocked. The same refusal of the service is a receipt.
for (const [name, options, before, expected] of [
  ['a closed queue', {}, (queue) => queue.close(), 'action/blocked'],
  ['a failed store write', { store: { ...memoryStore(), put: async () => { throw new Error('marker-store'); } } }, () => {}, 'action/blocked'],
  ['an expiration before the first try', { online: () => globalThis.muOnline, maxAge: 1000, now: () => globalThis.muNow }, () => {}, 'action/blocked'],
  ['a service refusal', {}, () => {}, 'receipt/refused'],
]) {
  const { host, take, end } = observed();
  globalThis.muOnline = false;
  globalThis.muNow = 1000;
  let sends = 0;
  const queue = new ActionQueue({ principal: 'p-1', store: memoryStore(), events: null, locks: null, online: () => true,
    send: async (request) => { sends += 1; return { id: request.id, ok: false, message: 'marker-reason' }; }, ...options });
  await queue.load();
  const stop = onAction(host, (tool, args, id, request, element) => queue.perform(request, element));
  const element = button(host);
  await take();
  before(queue);
  click(element);
  await tick();
  globalThis.muOnline = true;
  globalThis.muNow = 9000;
  await queue.flush();
  await until(() => element.dataset.state === 'error');
  const found = await take();
  const service = expected === 'receipt/refused';
  check('offline queue: ' + name + ' gives ' + expected, element.dataset.state === 'error' && found.includes(expected) && sends === (service ? 1 : 0)
    && !found.includes(service ? 'action/blocked' : 'receipt/refused') && !found.includes('receipt/done'), found + ' sends ' + sends);
  stop();
  queue.close();
  end();
}

// A full queue refuses the next action. Each earlier action waits.
{
  const { host, take, end } = observed();
  const queue = new ActionQueue({ principal: 'p-1', store: memoryStore(), events: null, locks: null, online: () => false, send: async () => null });
  await queue.load();
  const request = () => ({ id: crypto.randomUUID(), key: crypto.randomUUID(), tool: 'library.save', arguments: {} });
  let count = 0;
  while (count < 1000) {
    const answer = await Promise.race([queue.perform(request()), new Promise((done) => setTimeout(done, 0))]);
    if (answer) break;
    count += 1;
  }
  const stop = onAction(host, (tool, args, id, sent, element) => queue.perform(sent, element));
  const element = button(host);
  click(element);
  await until(() => element.dataset.state === 'error');
  const found = await take();
  check('offline queue: a full queue gives action/blocked', found.includes('action/blocked') && !found.includes('receipt/refused'), count + ' ' + found);
  stop();
  queue.close();
  end();
}

// A late failure of the first try says nothing about the second try.
{
  const { host, take, end } = observed();
  const calls = [];
  const stop = onAction(host, () => new Promise((resolve, reject) => { calls.push({ resolve, reject }); }));
  const element = button(host);
  click(element);
  element.hold({ key: element.action.key, wait: 'stalled' });
  element.shadowRoot.querySelectorAll('.step button')[0].click();
  await take();
  calls[0].reject(new Error('marker-late'));
  let found = await take();
  check('retry: a late failure of the first try gives no record', same(found) && element.dataset.wait === 'sent', found);
  calls[1].reject(new Error('marker-current'));
  found = await take();
  check('retry: a failure of the current try is failed and absent', same(found.sort(), 'action/failed', 'action/stalled', 'receipt/absent'), found);
  stop();
  end();
}

// Calls that change nothing read no clock.
{
  const { host, take, end } = observed();
  const element = button(host);
  const requests = listen(element);
  click(element);
  await take();
  const { now } = performance;
  let reads = 0;
  performance.now = () => { reads += 1; return now.call(performance); };
  for (let i = 0; i < 100; i += 1) {
    element.hold({ key: requests[0].key, wait: 'sent' });
    element.noReceipt('marker-other');
    element.cancel(requests[0].key);
  }
  const idle = reads;
  element.noReceipt(requests[0].id);
  const used = reads;
  delete performance.now;
  const found = await take();
  check('unchanged: 300 calls with no change read no clock', idle === 0 && used > 0 && same(found, 'action/stalled', 'receipt/absent'), idle + ' ' + used + ' ' + found);
  end();
}

// The page of each check has one button with a counter.
let presses = 0;
const target = mount('button', { label: 'Keyboard target' }, { parent: document.getElementById('keyboard') });
target.addEventListener('click', () => { presses += 1; });
// The checks moved the focus. Put the Tab start point before the keyboard target.
const keyboardStart = document.createElement('span');
keyboardStart.tabIndex = -1;
target.before(keyboardStart);
keyboardStart.focus();
window.muPresses = () => presses;
window.muMeasure = (smoke) => measureWorkload(stage, smoke);
window.muChecks = { mode, results };
