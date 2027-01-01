// Tests of the action path. Each expected result comes from principle 4 of the constitution:
// the kit shows an action as done only after the receipt of the API comes back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ActionState, bindingErrors, deliverReceipt, isActionValue, isEditType, outcomeText } from '../src/actions/action.js';
import { isEditType as queueEditType, typedEditsError } from '../src/offline/queue.js';

test('a new rich text value needs the current contract version', () => {
  // Decision 0008, owner answer 2. Only a stored record of the offline queue can hold the version 0.1.0.
  const note = (version) => ({ component: 'rich-text', version, data: { blocks: [{ component: 'rich-paragraph', version,
    data: { content: [{ component: 'rich-span', version, data: { text: 'A note.' } }] } }] } });
  assert.equal(isActionValue(note('1.0.0')), true);
  assert.equal(isActionValue(note('0.1.0')), false);
  assert.equal(isActionValue(note('1.1.0')), false);
});

test('a binding needs a valid tool name and supported arguments', () => {
  assert.deepEqual(bindingErrors({ tool: 'library.renew', arguments: { loan_id: 'L-0001' } }), []);
  assert.deepEqual(bindingErrors({ tool: 'Run Anything' }), ['the tool name is not valid']);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', arguments: { loan: { id: 1 } } }),
    ['each bound argument must be text, a finite number, true or false, or a list of texts']);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', label: 'Renew' }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.save', saved: true }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.save', saved: 'yes' }), ['saved must be true or false']);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', label: '' }), ['the label must be a text of 1 to 80 characters']);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', label: 'R'.repeat(81) }), ['the label must be a text of 1 to 80 characters']);
  const TITLE = ['the title must be a text of 1 to 120 characters'];
  assert.deepEqual(bindingErrors({ tool: 'library.renew', title: 'Loan details' }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', title: '' }), TITLE);
  // The editable-form contract accepts a title of 120 characters, so the binding accepts the same limit.
  assert.deepEqual(bindingErrors({ tool: 'library.renew', title: 'T'.repeat(120) }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', title: 'T'.repeat(121) }), TITLE);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', title: 7 }), TITLE);
  const DESCRIPTION = ['the description must be a text of 1 to 200 characters'];
  assert.deepEqual(bindingErrors({ tool: 'library.renew', description: 'D'.repeat(200) }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', description: '' }), DESCRIPTION);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', description: 'D'.repeat(201) }), DESCRIPTION);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', description: 7 }), DESCRIPTION);
  const LIST = ['editable must map each field name to its label'];
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: { shelf: 'Shelf code', note_text: 'Note' } }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: 'shelf' }), LIST);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: ['shelf'] }), LIST);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: { 'Shelf Code': 'Shelf code' } }), LIST);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: { shelf: '' } }), LIST);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: { shelf: 'S'.repeat(201) } }), LIST);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: { shelf: 'S'.repeat(200) } }), []);
  // A form card has up to 10 sections of 40 fields, so the binding accepts 400 editable names and no more.
  const names = (count) => Object.fromEntries(Array.from({ length: count }, (_, index) => [`field_${index}`, `Field ${index}`]));
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: names(400) }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.renew', editable: names(401) }), LIST);
});

test('an extra value needs a name that the binding gives as editable', () => {
  const action = new ActionState();
  action.bind({ tool: 'library.update_loan', editable: { shelf: 'Shelf code' } });
  assert.deepEqual({ ...action.editable }, { shelf: 'Shelf code' });
  assert.equal(action.start({ constructor: 'C-2' }), null);
  assert.equal(action.start({ shelf: 'C-2', approved: true }), null);
  assert.equal(action.state, 'default');
  assert.deepEqual({ ...action.start({ shelf: 'C-2' }).arguments }, { shelf: 'C-2' });
  const plain = new ActionState();
  plain.bind({ tool: 'library.update_loan' });
  assert.deepEqual({ ...plain.editable }, {});
  assert.equal(plain.start({ shelf: 'C-2' }), null);
});

test('time_zones maps editable field names to IANA time zone names', () => {
  const binding = { tool: 'rooms.save', editable: { setup: 'Setup date and time' } };
  const error = ['time_zones must map editable field names to IANA time zone names'];
  for (const time_zones of [null, [], new Map(), { setup: 'Moon/Base' }, { setup: 1 }, { start: 'Europe/Oslo' }]) {
    assert.deepEqual(bindingErrors({ ...binding, time_zones }), error);
  }
  assert.deepEqual(bindingErrors({ ...binding, time_zones: { setup: 'UTC' } }), error);

  const action = new ActionState();
  assert.equal(action.timeZones, null);
  const zones = { setup: 'Europe/Oslo' };
  assert.deepEqual(action.bind({ ...binding, time_zones: zones }), []);
  zones.setup = 'America/New_York';
  assert.deepEqual({ ...action.timeZones }, { setup: 'Europe/Oslo' });
  assert.ok(Object.isFrozen(action.timeZones));
});

test('the label comes from the binding', () => {
  const action = new ActionState();
  assert.equal(action.label, null);
  action.bind({ tool: 'library.renew' });
  assert.equal(action.label, '');
  action.bind({ tool: 'library.renew', label: 'Renew' });
  assert.equal(action.label, 'Renew');
});

test('the state and the message can only be read', () => {
  const action = new ActionState();
  action.bind({ tool: 'library.renew' });
  assert.throws(() => { action.state = 'done'; }, TypeError);
  assert.throws(() => { action.message = 'Accepted'; }, TypeError);
  assert.equal(action.state, 'default');
  assert.equal(action.message, '');
});

test('a value from a fill cannot change a bound argument', () => {
  // A form would show the editable value, but the request would carry the bound value. Thus the binding is refused.
  assert.deepEqual(bindingErrors({ tool: 'library.update_loan', arguments: { loan_id: 'L-0001' },
    editable: { loan_id: 'Loan', shelf: 'Shelf code' } }), ['a bound argument cannot be editable: loan_id']);
  const action = new ActionState();
  action.bind({ tool: 'library.update_loan', arguments: { loan_id: 'L-0001' }, editable: { shelf: 'Shelf code' } });
  assert.equal(action.start({ loan_id: 'L-9999', shelf: 'C-2' }), null);
  assert.deepEqual({ ...action.start({ shelf: 'C-2' }).arguments }, { loan_id: 'L-0001', shelf: 'C-2' });
});

test('the action is done only after the receipt with the same id', () => {
  const action = new ActionState();
  assert.equal(action.start(), null);
  action.bind({ tool: 'library.renew' });
  const request = action.start();
  assert.equal(action.state, 'pending');
  assert.equal(action.start(), null);
  assert.equal(action.receipt({ id: 'other', ok: true }), false);
  assert.equal(action.receipt({ id: request.id, ok: 'yes' }), false);
  assert.equal(action.receipt({ id: request.id, ok: true, message: 'x'.repeat(201) }), false);
  assert.equal(action.state, 'pending');
  assert.equal(action.receipt({ id: request.id, ok: true, message: 'Renewed.' }), true);
  assert.equal(action.state, 'done');
  assert.equal(action.receipt({ id: request.id, ok: false }), false);
  assert.equal(action.state, 'done');
});

test('a binding of null disables the action', () => {
  const action = new ActionState();
  action.bind({ tool: 'library.renew' });
  action.start();
  action.bind(null);
  assert.equal(action.state, 'disabled');
  assert.equal(action.start(), null);
});

test('only a done or an error action can reopen', () => {
  const action = new ActionState();
  action.bind({ tool: 'library.renew' });
  assert.equal(action.reopen(), false);
  const request = action.start();
  assert.equal(action.reopen(), false);
  assert.equal(action.state, 'pending');
  action.receipt({ id: request.id, ok: true });
  assert.equal(action.reopen('Save again.'), true);
  assert.equal(action.state, 'default');
  assert.equal(action.message, 'Save again.');
  assert.notEqual(action.start(), null);
});

test('the title comes from the binding', () => {
  const action = new ActionState();
  assert.equal(action.title, null);
  action.bind({ tool: 'library.update_loan' });
  assert.equal(action.title, '');
  action.bind({ tool: 'library.update_loan', title: 'Loan details' });
  assert.equal(action.title, 'Loan details');
});

// An array of the code points of a text of 5,000,000 characters needs about 140 MB here. The heap limit is 64 MB.
// Thus each length check must count the characters with no copy of the text.
test('a very long text gets its error with no copy of the text', async () => {
  const { spawnSync } = await import('node:child_process');
  const code = `
    const { ActionState, bindingErrors } = await import(${JSON.stringify(new URL('../src/actions/action.js', import.meta.url).href)});
    const long = '\\u{1F600}'.repeat(5000000);
    const action = new ActionState();
    action.bind({ tool: 'library.renew' });
    const request = action.start();
    const results = [action.receipt({ id: request.id, ok: true, message: long }), action.state,
      bindingErrors({ tool: 'library.renew', label: long, title: long, description: long, editable: { shelf: long } })];
    action.receipt({ id: request.id, ok: false });
    action.reopen(long);
    results.push([...action.message].length);
    console.log(JSON.stringify(results));`;
  const run = spawnSync(process.execPath, ['--max-old-space-size=64', '--input-type=module', '-e', code], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr.slice(0, 400));
  assert.deepEqual(JSON.parse(run.stdout), [false, 'pending', ['the label must be a text of 1 to 80 characters',
    'the title must be a text of 1 to 120 characters', 'the description must be a text of 1 to 200 characters',
    'editable must map each field name to its label'], 200]);
});

test('the description comes from the binding', () => {
  const action = new ActionState();
  assert.equal(action.description, null);
  action.bind({ tool: 'library.renew' });
  assert.equal(action.description, '');
  action.bind({ tool: 'library.renew', description: 'Renews the loan of Rivers and deltas.' });
  assert.equal(action.description, 'Renews the loan of Rivers and deltas.');
});

// The confirm step and the receipt reference. The expected results come from catalog/README.md#actions.
const CONFIRM = ['confirm must have only a message of 1 to 200 characters and a label of 1 to 40 characters'];

test('a binding can give a confirm step with a message and a label', () => {
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: 'Cancel the loan L-0001?', label: 'Cancel the loan' } }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: 'M'.repeat(200), label: 'L'.repeat(40) } }), []);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: true }), CONFIRM);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: null }), CONFIRM);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: 'Cancel?' } }), CONFIRM);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: '', label: 'Yes' } }), CONFIRM);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: 'M'.repeat(201), label: 'Yes' } }), CONFIRM);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: 'Cancel?', label: 'L'.repeat(41) } }), CONFIRM);
  assert.deepEqual(bindingErrors({ tool: 'library.cancel', confirm: { message: 'Cancel?', label: 'Yes', tool: 'shell.run' } }), CONFIRM);
});

test('an action with a confirm step starts only after a person confirms', () => {
  const action = new ActionState();
  assert.equal(action.confirm, null);
  action.bind({ tool: 'library.renew' });
  assert.equal(action.confirm, null);
  action.bind({ tool: 'library.cancel', confirm: { message: 'Cancel the loan L-0001?', label: 'Cancel the loan' } });
  assert.deepEqual({ ...action.confirm }, { message: 'Cancel the loan L-0001?', label: 'Cancel the loan' });
  assert.throws(() => { action.confirm.label = 'Run'; }, TypeError);
  assert.equal(action.start(), null);
  assert.deepEqual([action.state, action.key, action.message],
    ['error', '', 'The request did not leave this device. Confirm the action and try again.']);
  const request = action.start({}, true);
  assert.equal(request.tool, 'library.cancel');
  assert.equal(action.state, 'pending');
});

test('a receipt can carry a reference as text with a length limit', () => {
  const action = new ActionState();
  assert.equal(action.reference, '');
  action.bind({ tool: 'library.renew' });
  let request = action.start();
  assert.equal(action.receipt({ id: request.id, ok: true, reference: 'R'.repeat(81) }), false);
  assert.equal(action.receipt({ id: request.id, ok: true, reference: 7 }), false);
  assert.equal(action.state, 'pending');
  assert.equal(action.reference, '');
  const markup = '<img src=x onerror=alert(1)>';
  assert.equal(action.receipt({ id: request.id, ok: true, reference: markup }), true);
  assert.equal(action.reference, markup);
  action.reopen();
  assert.equal(action.reference, '');
  request = action.start();
  assert.equal(action.receipt({ id: request.id, ok: true, reference: 'R'.repeat(80) }), true);
  assert.equal(action.reference, 'R'.repeat(80));
  action.reopen();
  request = action.start();
  assert.equal(action.receipt({ id: request.id, ok: false }), true);
  assert.equal(action.reference, '');
});

// Typed edits (catalog/README.md, "Typed edits"). Principle 4: each form edit records its type.
const TYPED = { tool: 'library.update_loan', editable: { due_date: 'Due date', note: 'Note' }, typed: ['due_date'],
  editor: { type: 'human', id: 'person-ana' } };
const TIME = '2026-11-15T09:30:00.000Z';

test('a typed range pair keeps a copy of each value and compares pairs by value', () => {
  const action = new ActionState();
  const old = [10, 30];
  const next = [15, 30];
  action.bind({ ...TYPED, editable: { price: 'Price range' }, typed: ['price'] });
  const edit = { field: 'price', type: 'judgment', old_value: old, time: TIME };
  assert.equal(action.start({ price: [...old] }, false, [edit]), null);
  assert.equal(action.start({ price: [30, 15] }, false, [edit]), null);
  const sent = action.start({ price: next }, false, [edit]);
  old[0] = 12;
  next[0] = 30;
  assert.deepEqual(sent.arguments.price, [15, 30]);
  assert.deepEqual(sent.edits[0].new_value, [15, 30]);
  assert.deepEqual(sent.edits[0].old_value, [10, 30]);
  assert.ok(Object.isFrozen(sent.arguments.price) && Object.isFrozen(sent.edits[0].old_value));
});

test('a typed binding names editable fields and a person as the editor', () => {
  assert.deepEqual(bindingErrors(TYPED), []);
  assert.deepEqual(bindingErrors({ tool: 'library.update_loan', editable: { note: 'Note' }, typed: [] }), []);
  const NAMES = ['typed must list names that editable gives, each one time'];
  assert.deepEqual(bindingErrors({ ...TYPED, typed: 'due_date' }), NAMES);
  assert.deepEqual(bindingErrors({ ...TYPED, typed: ['shelf'] }), NAMES);
  assert.deepEqual(bindingErrors({ ...TYPED, typed: ['due_date', 'due_date'] }), NAMES);
  const EDITOR = ['editor must be a person: { type: human, id } with an id of 1 to 128 characters'];
  assert.deepEqual(bindingErrors({ ...TYPED, editor: undefined }), EDITOR);
  assert.deepEqual(bindingErrors({ ...TYPED, editor: { type: 'agent', id: 'agent-check' } }), EDITOR);
  assert.deepEqual(bindingErrors({ ...TYPED, editor: { type: 'human', id: '' } }), EDITOR);
  assert.deepEqual(bindingErrors({ ...TYPED, editor: { type: 'human', id: 'p'.repeat(129) } }), EDITOR);
  assert.deepEqual(bindingErrors({ ...TYPED, editor: { type: 'human', id: 'person-ana', role: 'admin' } }), EDITOR);
  assert.deepEqual(bindingErrors({ ...TYPED, editor: { type: 'human', id: 'p'.repeat(128) } }), []);
});

test('the request of a typed binding has each edit with its type, the values, the actor and the time', () => {
  for (const type of ['judgment', 'correction', 'override']) {
    const action = new ActionState();
    action.bind(TYPED);
    const request = action.start({ due_date: '2026-12-08', note: 'x' }, false,
      [{ field: 'due_date', type, old_value: '2026-12-01', time: TIME }]);
    assert.deepEqual(JSON.parse(JSON.stringify(request.edits)), [{ field: 'due_date', type, old_value: '2026-12-01',
      new_value: '2026-12-08', actor: { type: 'human', id: 'person-ana' }, time: TIME }]);
    assert.ok(Object.isFrozen(request.edits) && Object.isFrozen(request.edits[0]) && Object.isFrozen(request.edits[0].actor));
  }
  const action = new ActionState();
  action.bind(TYPED);
  assert.deepEqual(action.start({ due_date: '2026-12-01' }, false, []).edits, []);
  const plain = new ActionState();
  plain.bind({ tool: 'library.update_loan', editable: { note: 'Note' } });
  assert.equal('edits' in plain.start({ note: 'x' }), false);
});

test('a request with a bad edit is refused', () => {
  const edit = { field: 'due_date', type: 'judgment', old_value: '2026-12-01', time: TIME };
  const bad = [
    [{ ...edit, type: undefined }],
    [{ ...edit, type: 'guess' }],
    [{ ...edit, field: 'note' }],
    [{ ...edit, old_value: '2026-12-08' }],
    [{ ...edit, old_value: { day: 1 } }],
    [{ ...edit, time: 'yesterday' }],
    [{ ...edit, actor: { type: 'agent', id: 'agent-check' } }],
    [edit, edit],
    'due_date',
  ];
  for (const edits of bad) {
    const action = new ActionState();
    action.bind(TYPED);
    assert.equal(action.start({ due_date: '2026-12-08' }, false, edits), null, JSON.stringify(edits));
    assert.equal(action.state, 'default');
  }
  // An edit needs a value in the request. A typed binding needs an edits list.
  const missing = new ActionState();
  missing.bind(TYPED);
  assert.equal(missing.start({ note: 'x' }, false, [edit]), null);
  assert.equal(missing.start({ due_date: '2026-12-08' }), null);
  const plain = new ActionState();
  plain.bind({ tool: 'library.update_loan', editable: { note: 'Note' } });
  assert.equal(plain.start({ note: 'x' }, false, [{ ...edit, field: 'note' }]), null);
});

test('the action path and the queue use one check of typed edits (#242)', () => {
  // The action path gives the edit types of the queue, and its request passes the check of the queue.
  assert.equal(isEditType, queueEditType);
  const action = new ActionState();
  action.bind(TYPED);
  const request = action.start({ due_date: '2026-12-08' }, false,
    [{ field: 'due_date', type: 'override', old_value: '2026-12-01', time: TIME }]);
  assert.equal(typedEditsError(request.edits, request.arguments), '');
  // The check names the first rule that an edit breaks.
  const [edit] = request.edits;
  assert.equal(typedEditsError([{ ...edit, type: 'guess' }], request.arguments), 'edits[0].type: must be one of judgment, correction, override');
  assert.equal(typedEditsError([edit, edit], request.arguments), 'edits[1].field: a field can have one edit only');
  assert.equal(typedEditsError([{ ...edit, new_value: '2026-12-09' }], request.arguments), 'edits[0].new_value: must be the value of the argument');
  assert.equal(typedEditsError([{ ...edit, actor: { type: 'agent', id: 'agent-check' } }], request.arguments),
    'edits[0].actor: must be a person: { type: human, id } with an id of 1 to 128 characters');
  // The binding check and the shared check count the characters of an editor id in the same way. An id that the
  // binding accepts gives a request, also when each character has two UTF-16 code units.
  for (const [id, valid] of [['\u{1F331}'.repeat(65), true], ['\u{1F331}'.repeat(128), true], ['\u{1F331}'.repeat(129), false],
    ['x'.repeat(128), true], ['x'.repeat(129), false]]) {
    const binding = { ...TYPED, editor: { type: 'human', id } };
    assert.equal(bindingErrors(binding).length === 0, valid, `${id.length} code units`);
    if (!valid) continue;
    const wide = new ActionState();
    wide.bind(binding);
    const sent = wide.start({ due_date: '2026-12-08' }, false, [{ field: 'due_date', type: 'override', old_value: '2026-12-01', time: TIME }]);
    assert.equal(sent?.edits[0].actor.id, id);
    assert.equal(typedEditsError(sent.edits, sent.arguments), '');
  }
});

test('the typed names and the editor come from the binding', () => {
  const action = new ActionState();
  assert.equal(action.typed, null);
  assert.equal(action.editor, null);
  action.bind(TYPED);
  assert.deepEqual([...action.typed], ['due_date']);
  assert.deepEqual({ ...action.editor }, { type: 'human', id: 'person-ana' });
  assert.ok(Object.isFrozen(action.typed) && Object.isFrozen(action.editor));
  action.bind({ tool: 'library.renew' });
  assert.deepEqual([...action.typed], []);
  assert.equal(action.editor, null);
});

// The expected results of the tests below come from "The request" and "The action elements" in
// docs/contracts/offline-queue.md.
const pendingAction = () => {
  const action = new ActionState();
  action.bind({ tool: 'tool.reserve', arguments: { tool_id: 'T-01' } });
  return { action, request: action.start() };
};

test('receipt delivery rejects a foreign id and a late receipt after a cancel', async () => {
  const { action, request } = pendingAction();
  const element = { action, receipt: (value) => action.receipt(value), noReceipt: (id) => action.noReceipt(id) };
  await deliverReceipt(element, request, () => ({ id: 'other', key: request.key, ok: true }));
  assert.deepEqual([action.state, action.wait], ['pending', 'stalled']);
  const retry = action.retry();
  assert.equal(retry.key, request.key);
  assert.notEqual(retry.id, request.id);
  let answer;
  const late = deliverReceipt(element, retry, () => new Promise((resolve) => { answer = resolve; }));
  assert.equal(action.noReceipt(retry.id), true);
  assert.equal(action.cancel(), true);
  const next = action.start();
  answer({ id: retry.id, key: retry.key, ok: true });
  await late;
  assert.deepEqual([action.state, action.wait, action.key], ['pending', 'sent', next.key]);
});

test('an action has one key for all its tries, and each try has a new id', () => {
  const { action, request } = pendingAction();
  assert.ok(typeof request.key === 'string' && request.key.length > 0 && request.key !== request.id);
  assert.deepEqual([action.state, action.wait, action.key], ['pending', 'sent', request.key]);
  // A try in flight has no retry and no cancel.
  assert.equal(action.retry(), null);
  assert.equal(action.cancel(), false);
  assert.equal(action.hold({ key: request.key, wait: 'stalled' }), true);
  assert.deepEqual([action.state, action.wait, action.message], ['pending', 'stalled', 'No receipt came back.']);
  const again = action.retry();
  assert.deepEqual([again.key, again.tool, again.arguments], [request.key, request.tool, request.arguments]);
  assert.notEqual(again.id, request.id);
  assert.ok(Object.isFrozen(again));
  assert.deepEqual([action.state, action.wait, action.message], ['pending', 'sent', '']);
  // A new action after the receipt has a new key.
  assert.equal(action.receipt({ id: again.id, ok: false }), true);
  assert.deepEqual([action.wait, action.key], ['', '']);
  assert.notEqual(action.start().key, request.key);
});

test('a detail of the pending state needs the key of the action and never changes the state to done', () => {
  const { action, request } = pendingAction();
  for (const update of [null, 'queued', { wait: 'queued' }, { key: 'other', wait: 'queued' }, { key: request.key, wait: 'done' },
    { key: request.key, wait: 'queued', tries: -1 }, { key: request.key, wait: 'queued', message: 7 }]) {
    assert.equal(action.hold(update), false, JSON.stringify(update));
  }
  assert.deepEqual([action.state, action.wait, action.message], ['pending', 'sent', '']);
  assert.equal(action.hold({ key: request.key, wait: 'queued', tries: 0 }), true);
  assert.deepEqual([action.state, action.wait, action.message], ['pending', 'queued', 'Waiting for a connection.']);
  assert.equal(action.hold({ key: request.key, wait: 'queued', message: 'Waiting for an earlier action.' }), true);
  assert.equal(action.message, 'Waiting for an earlier action.');
  assert.equal(action.hold({ key: request.key, wait: 'sent', tries: 1 }), true);
  assert.deepEqual([action.state, action.wait, action.message], ['pending', 'sent', '']);
  const idle = new ActionState();
  assert.equal(idle.hold({ key: request.key, wait: 'queued' }), false);
});

test('a cancel of a waiting action goes back to the start state and says if a try left the device', () => {
  const unsent = pendingAction();
  unsent.action.hold({ key: unsent.request.key, wait: 'queued', tries: 0 });
  assert.equal(unsent.action.cancel(), true);
  assert.deepEqual([unsent.action.state, unsent.action.message], ['default', 'Canceled. The request did not leave this device.']);
  const sent = pendingAction();
  sent.action.hold({ key: sent.request.key, wait: 'stalled' });
  assert.equal(sent.action.cancel(), true);
  assert.deepEqual([sent.action.state, sent.action.message],
    ['default', 'Canceled. No receipt came back, so it is possible that the service did the action.']);
  // A receipt after the cancel does nothing. The action never shows done without a pending request.
  assert.equal(sent.action.receipt({ id: sent.request.id, ok: true }), false);
  assert.equal(sent.action.receipt({ key: sent.request.key, ok: true }), false);
  assert.equal(sent.action.state, 'default');
  assert.equal(sent.action.cancel(), false);
});

test('a receipt needs a matching key or id, and both must match when present', () => {
  const first = pendingAction();
  first.action.hold({ key: first.request.key, wait: 'stalled' });
  const second = first.action.retry();
  // The receipt of the first try comes back after the retry.
  assert.equal(first.action.receipt({ id: 'other', ok: true }), false);
  assert.equal(first.action.receipt({ id: first.request.id, ok: true, reference: 'B-0001' }), true);
  assert.deepEqual([first.action.state, first.action.reference], ['done', 'B-0001']);
  assert.equal(first.action.receipt({ id: second.id, ok: false }), false);
  const keyed = pendingAction();
  assert.equal(keyed.action.receipt({ id: keyed.request.id, key: 'other', ok: true }), false);
  assert.equal(keyed.action.receipt({ id: 'other', key: keyed.request.key, ok: true }), false);
  assert.equal(keyed.action.receipt({ id: undefined, key: keyed.request.key, ok: true }), false);
  assert.equal(keyed.action.receipt({ id: keyed.request.id, key: undefined, ok: true }), false);
  assert.equal(keyed.action.receipt({ key: keyed.request.key, ok: false, message: 'The tool is reserved.' }), true);
  assert.deepEqual([keyed.action.state, keyed.action.message], ['error', 'The tool is reserved.']);
});

for (const field of ['message', 'reference', 'service', 'code']) {
  test(`an action refuses a receipt with a null ${field}`, () => {
    const { action, request } = pendingAction();
    assert.equal(action.receipt({ id: request.id, ok: true, [field]: null }), false);
    assert.equal(action.state, 'pending');
    assert.equal(action.receipt({ id: request.id, ok: true }), true);
  });
}

test('an action keeps copies of bounded text lists and their typed edits', () => {
  const fixed = ['North bed'];
  const action = new ActionState();
  assert.deepEqual(action.bind({ tool: 'garden.save', arguments: { beds: fixed }, editable: { plants: 'Plants' },
    typed: ['plants'], editor: { type: 'human', id: 'gardener' } }), []);
  fixed.push('South bed');
  for (const value of [[1, 'plant'], Array(1), Array(501).fill('Plant'), ['x'.repeat(161)]]) {
    assert.notDeepEqual(bindingErrors({ tool: 'garden.save', arguments: { plants: value } }), []);
    assert.equal(action.start({ plants: value }), null);
  }
  const before = [];
  const after = ['Mist fern', 'Dune bell'];
  const edit = { field: 'plants', type: 'judgment', old_value: before, time: '2026-11-25T12:00:00.000Z' };
  assert.equal(action.start({ plants: [] }, false, [edit]), null);
  const request = action.start({ plants: after }, false, [edit]);
  before.push('Other');
  after.reverse();
  assert.deepEqual(request.arguments, { beds: ['North bed'], plants: ['Mist fern', 'Dune bell'] });
  assert.deepEqual(request.edits[0].old_value, []);
  assert.equal(request.edits[0].new_value, request.arguments.plants);
  assert.ok([request.arguments.beds, request.arguments.plants, request.edits[0].old_value].every(Object.isFrozen));
});

// The service name and the reason code of a receipt (#190). Expected results from the issue: a refusal with a
// service and a code shows both, a receipt with no service shows as before, and a code with markup stays text.
test('a refusal shows the service name and the reason code after the message', () => {
  const { action, request } = pendingAction();
  assert.equal(action.receipt({ id: request.id, ok: false, message: 'The tray is full.', service: 'Seed orders',
    code: 'tray-full' }), true);
  assert.deepEqual([action.state, action.message, action.service, action.code],
    ['error', 'The tray is full.', 'Seed orders', 'tray-full']);
  assert.equal(action.outcome, 'The tray is full. Service: Seed orders. Code: tray-full.');
  action.reopen();
  assert.deepEqual([action.service, action.code, action.outcome], ['', '', '']);
});

test('a receipt with no service and no code shows only its message, as before', () => {
  const { action, request } = pendingAction();
  assert.equal(action.receipt({ id: request.id, ok: false, message: 'The tool is reserved' }), true);
  assert.deepEqual([action.service, action.code, action.outcome], ['', '', 'The tool is reserved']);
  assert.equal(outcomeText('', '', ''), '');
  assert.equal(outcomeText('The tray is full', 'Seed orders'), 'The tray is full. Service: Seed orders.');
  assert.equal(outcomeText('', '', 'dry-soil'), 'Code: dry-soil.');
});

test('a service name and a code with markup stay text, and each has a limit of 80 characters', () => {
  const markup = '<img src=x onerror=alert(1)>';
  const { action, request } = pendingAction();
  assert.equal(action.receipt({ id: request.id, ok: false, service: 'S'.repeat(81) }), false);
  assert.equal(action.receipt({ id: request.id, ok: false, code: 'C'.repeat(81) }), false);
  assert.equal(action.receipt({ id: request.id, ok: false, code: 7 }), false);
  assert.equal(action.state, 'pending');
  assert.equal(action.receipt({ id: request.id, ok: false, service: markup, code: markup }), true);
  assert.deepEqual([action.service, action.code], [markup, markup]);
  assert.equal(action.outcome, `Service: ${markup}. Code: ${markup}.`);
});

// A repeated group (catalog/README.md, "Repeated groups"). Each expected result comes from the rules of the contract.
const CLUB = { tool: 'club.save', label: 'Save', title: 'Club', arguments: { club_id: 'C-7' }, editable: { members: 'Club members' },
  typed: ['members'], editor: { type: 'human', id: 'person-desk' },
  groups: { members: { item_label: 'Member', minimum: 1, maximum: 2, fields: { name: 'Name', active: 'Active member?' },
    unknown: { active: 'I do not know' } } } };
const MEMBER = (id, name, active) => ({ id, fields: { name, active } });
const MEMBERS = (...items) => ({ kind: 'group', items });
const GROUP_TIME = '2028-04-09T07:59:00.000Z';

test('the page declares each group: the item label, the limits and the fields', () => {
  assert.deepEqual(bindingErrors(CLUB), []);
  const group = CLUB.groups.members;
  const errors = (change) => bindingErrors({ ...CLUB, groups: { members: { ...group, ...change } } });
  assert.deepEqual(errors({ maximum: 0 }), ['groups.members: maximum must be an integer from the minimum and 1 to 20']);
  assert.deepEqual(errors({ minimum: 3 }), ['groups.members: maximum must be an integer from the minimum and 1 to 20']);
  assert.deepEqual(errors({ maximum: 21 }), ['groups.members: maximum must be an integer from the minimum and 1 to 20']);
  assert.deepEqual(errors({ fields: {} }), ['groups.members: fields must map 1 to 8 field names to their labels']);
  assert.deepEqual(errors({ unknown: { other: 'I do not know' } }),
    ['groups.members: unknown must map field names of the group to a text of 1 to 80 characters']);
  assert.deepEqual(errors({ color: 'red' }), ['groups.members: must have only the keys item_label, minimum, maximum, fields, quantities, unknown, items']);
  assert.deepEqual(bindingErrors({ ...CLUB, groups: { other: group } }), ['groups.other: the name is not in editable']);
  // Three typed groups of 20 items with 8 fields can give 3 x 20 x (8 + 1) = 540 edits, more than the 400 of a request.
  const eight = Object.fromEntries([...'abcdefgh'].map((name) => [name, name.toUpperCase()]));
  const big = { item_label: 'Row', minimum: 0, maximum: 20, fields: eight };
  const many = { ...CLUB, editable: { one: 'One', two: 'Two', three: 'Three' }, typed: ['one', 'two', 'three'],
    groups: { one: big, two: big, three: big } };
  assert.deepEqual(bindingErrors(many), ['groups: the typed fields and groups can give 540 edits, and a request has at most 400']);
  // Two such groups give 360 edits, and two more typed names give 362.
  assert.deepEqual(bindingErrors({ ...many, editable: { one: 'One', two: 'Two', x: 'X', y: 'Y' }, typed: ['one', 'two', 'x', 'y'],
    groups: { one: big, two: big } }), []);
  // An untyped group gives no edit.
  assert.deepEqual(bindingErrors({ ...many, typed: [], editor: undefined }), []);
  assert.deepEqual(bindingErrors({ ...CLUB, unknown: { members: 'x' } }).at(-1),
    'groups.members: a group has no quantity, no "I do not know" and no time zone');
});

test('a group value agrees with its declaration before the action starts', () => {
  const state = () => {
    const action = new ActionState();
    assert.deepEqual(action.bind(CLUB), []);
    return action;
  };
  const one = MEMBERS(MEMBER('m-1', 'Ana', true));
  assert.notEqual(state().start({ members: one }, false, []), null);
  // More items than the maximum, fewer than the minimum, a missing field, an extra field and a refused unknown.
  assert.equal(state().start({ members: MEMBERS(MEMBER('m-1', 'A', true), MEMBER('m-2', 'B', true), MEMBER('m-3', 'C', true)) }, false, []), null);
  assert.equal(state().start({ members: MEMBERS() }, false, []), null);
  assert.equal(state().start({ members: MEMBERS({ id: 'm-1', fields: { name: 'Ana' } }) }, false, []), null);
  assert.equal(state().start({ members: MEMBERS({ id: 'm-1', fields: { name: 'Ana', active: true, age: '30' } }) }, false, []), null);
  assert.equal(state().start({ members: MEMBERS({ id: 'm-1', fields: { name: { state: 'unknown' }, active: true } }) }, false, []), null);
  assert.notEqual(state().start({ members: MEMBERS(MEMBER('m-1', 'Ana', { state: 'unknown' })) }, false, []), null);
});

// The page can bind the IDs of the saved items (catalog/README.md, "Repeated groups", rule 9).
test('the page can bind the IDs of the saved items of a group', () => {
  const group = CLUB.groups.members;
  const errors = (items) => bindingErrors({ ...CLUB, groups: { members: { ...group, items } } });
  assert.deepEqual(errors(['m-1', 'm-2']), []);
  assert.deepEqual(errors([]), []);
  const refusal = ['groups.members: items must list 0 to 2 item IDs, each one time'];
  assert.deepEqual(errors(['m-1', 'm-1']), refusal);
  assert.deepEqual(errors(['m-1', 'm-2', 'm-3']), refusal);
  assert.deepEqual(errors(['bad id']), refusal);
  assert.deepEqual(errors([7]), refusal);
  assert.deepEqual(errors('m-1'), refusal);
  // A bound action keeps a copy, so a later change of the list of the page changes nothing.
  const items = ['m-1'];
  const action = new ActionState();
  assert.deepEqual(action.bind({ ...CLUB, groups: { members: { ...group, items } } }), []);
  items.push('m-9');
  assert.deepEqual([...action.groups.members.items], ['m-1']);
});

test('with bound items, an edit and a value name only a bound ID or a new ID of the kit', () => {
  const ADDED = 'item-0123456789abcdef0123456789abcdef';
  const bound = { ...CLUB, groups: { members: { ...CLUB.groups.members, items: ['m-1', 'm-2'] } } };
  const start = (value, edits, binding = bound) => {
    const action = new ActionState();
    assert.deepEqual(action.bind(binding), []);
    return action.start({ members: value }, false, edits);
  };
  const set = (item) => ({ field: 'members', item, member: 'active', op: 'set', type: 'correction', old_value: true, time: GROUP_TIME });
  const remove = (item) => ({ field: 'members', item, op: 'remove', type: 'judgment', old_value: { name: 'Bo', active: true }, time: GROUP_TIME });
  const add = (item) => ({ field: 'members', item, op: 'add', type: 'judgment', time: GROUP_TIME });
  // The positive cases: a bound item, a set and a remove of a bound ID, and an add with a new ID of the kit.
  assert.notEqual(start(MEMBERS(MEMBER('m-1', 'Ana', false)), [set('m-1'), remove('m-2')]), null);
  assert.notEqual(start(MEMBERS(MEMBER('m-1', 'Ana', true), MEMBER(ADDED, 'Cy', true)), [add(ADDED)]), null);
  // An item that the list does not bind, and that is not an ID of the kit, is refused.
  assert.equal(start(MEMBERS(MEMBER('m-zed', 'Zed', true)), []), null);
  // A set and a remove of an ID that the list does not bind are refused.
  assert.equal(start(MEMBERS(MEMBER(ADDED, 'Ana', false)), [set(ADDED)]), null);
  assert.equal(start(MEMBERS(MEMBER('m-1', 'Ana', true)), [remove('m-zed')]), null);
  // An add of a bound ID is refused.
  assert.equal(start(MEMBERS(MEMBER('m-1', 'Ana', true), MEMBER('m-2', 'Bo', true)), [add('m-2')]), null);
  // Without items, the binding of release 1.4.0 accepts the same requests.
  assert.notEqual(start(MEMBERS(MEMBER('m-zed', 'Zed', true)), [], CLUB), null);
  assert.notEqual(start(MEMBERS(MEMBER('m-1', 'Ana', true)), [remove('m-zed')], CLUB), null);
  // An untyped group with bound items keeps the rule of the value.
  const untyped = { ...bound, typed: [], editor: undefined };
  const action = new ActionState();
  assert.deepEqual(action.bind(untyped), []);
  assert.equal(action.start({ members: MEMBERS(MEMBER('m-zed', 'Zed', true)) }, false), null);
  const other = new ActionState();
  other.bind(untyped);
  assert.notEqual(other.start({ members: MEMBERS(MEMBER('m-2', 'Bo', true), MEMBER(ADDED, 'Cy', true)) }, false), null);
});

test('the edits of a group name the item, and the kit adds the new value and the actor', () => {
  const action = new ActionState();
  action.bind(CLUB);
  const value = MEMBERS(MEMBER('m-1', 'Ana', false), MEMBER('item-0123456789abcdef0123456789abcdef', 'Cy', true));
  const started = action.start({ members: value }, false, [
    { field: 'members', item: 'm-1', member: 'active', op: 'set', type: 'correction', old_value: true, time: GROUP_TIME },
    { field: 'members', item: 'item-0123456789abcdef0123456789abcdef', op: 'add', type: 'judgment', time: GROUP_TIME },
    { field: 'members', item: 'm-2', op: 'remove', type: 'judgment', old_value: { name: 'Bo', active: true }, time: GROUP_TIME },
  ]);
  const actor = { type: 'human', id: 'person-desk' };
  assert.deepEqual(started.edits, [
    { field: 'members', item: 'm-1', member: 'active', op: 'set', type: 'correction', old_value: true, new_value: false, actor, time: GROUP_TIME },
    { field: 'members', item: 'item-0123456789abcdef0123456789abcdef', op: 'add', type: 'judgment', new_value: { name: 'Cy', active: true }, actor, time: GROUP_TIME },
    { field: 'members', item: 'm-2', op: 'remove', type: 'judgment', old_value: { name: 'Bo', active: true }, actor, time: GROUP_TIME },
  ]);
  // An edit after the removal of its item, an add of type correction and a set with the new value already in the old value.
  const refused = (edit) => {
    const other = new ActionState();
    other.bind(CLUB);
    return other.start({ members: value }, false, [edit]);
  };
  assert.equal(refused({ field: 'members', item: 'm-2', member: 'name', op: 'set', type: 'correction', old_value: 'Bo', time: GROUP_TIME }), null);
  assert.equal(refused({ field: 'members', item: 'item-0123456789abcdef0123456789abcdef', op: 'add', type: 'correction', time: GROUP_TIME }), null);
  assert.equal(refused({ field: 'members', item: 'm-1', member: 'active', op: 'set', type: 'judgment', old_value: false, time: GROUP_TIME }), null);
  assert.equal(refused({ field: 'members', item: 'm-1', op: 'move', type: 'judgment', time: GROUP_TIME }), null);
  // A removal with no map of fields is refused, and the check does not throw.
  assert.equal(refused({ field: 'members', item: 'm-2', op: 'remove', type: 'judgment', old_value: null, time: GROUP_TIME }), null);
  assert.equal(refused({ field: 'members', item: 'm-2', op: 'remove', type: 'judgment', old_value: 'Bo', time: GROUP_TIME }), null);
});

// The expected requests come from "Revision tokens" in catalog/README.md (#355).
const REVISED = { ...TYPED, revisions: { due_date: 'loan-L1-r4', note: 'note-L1-r2' } };

test('a binding gives a revision token only for an editable name, as a text of 1 to 128 characters', () => {
  const words = ['revisions must map editable field names to a text of 1 to 128 characters'];
  assert.deepEqual(bindingErrors(REVISED), []);
  assert.deepEqual(bindingErrors({ ...REVISED, revisions: { note: '\u{1F600}'.repeat(128) } }), []);
  for (const revisions of [{ shelf: 'r-1' }, { note: '' }, { note: 7 }, { note: null }, { note: 'r'.repeat(129) }, ['note'], 'r-1']) {
    assert.deepEqual(bindingErrors({ ...REVISED, revisions }), words, JSON.stringify(revisions));
  }
  const action = new ActionState();
  action.bind(REVISED);
  assert.deepEqual({ ...action.revisions }, REVISED.revisions);
  assert.ok(Object.isFrozen(action.revisions));
});

test('a request carries the token of a typed edit in the edit and the other tokens in a map, and a retry keeps them', () => {
  const action = new ActionState();
  action.bind(REVISED);
  const time = '2027-03-01T09:30:00.000Z';
  const edit = { field: 'due_date', type: 'judgment', old_value: '2027-03-01', time, base_revision: 'loan-L1-r4' };
  const values = { due_date: '2027-03-15', note: 'Call first' };
  const sent = action.start(values, false, [edit], 'form', { note: 'note-L1-r2' });
  assert.deepEqual(sent.edits, [{ field: 'due_date', type: 'judgment', old_value: '2027-03-01', new_value: '2027-03-15',
    actor: TYPED.editor, time, base_revision: 'loan-L1-r4' }]);
  assert.deepEqual(sent.base_revisions, { note: 'note-L1-r2' });
  assert.ok(Object.isFrozen(sent.base_revisions));
  action.hold({ key: sent.key, wait: 'stalled' });
  const again = action.retry();
  assert.equal(again.key, sent.key);
  assert.notEqual(again.id, sent.id);
  assert.deepEqual(again.edits, sent.edits);
  assert.deepEqual(again.base_revisions, sent.base_revisions);
});

test('a token with a wrong form or a wrong place makes no request', () => {
  const time = '2027-03-01T09:30:00.000Z';
  const edit = { field: 'due_date', type: 'judgment', old_value: '2027-03-01', time };
  const values = { due_date: '2027-03-15', note: 'Call first' };
  const start = (edits, revisions) => {
    const action = new ActionState();
    action.bind(REVISED);
    return action.start(values, false, edits, 'form', revisions);
  };
  assert.ok(start([{ ...edit, base_revision: 'r'.repeat(128) }], { note: 'r-2' }));
  for (const token of ['', 7, null, undefined, 'r'.repeat(129)]) {
    assert.equal(start([{ ...edit, base_revision: token }]), null);
    assert.equal(start([edit], { note: token }), null);
  }
  assert.equal(start([edit], { shelf: 'r-2' }), null);
  // The token of a typed edit has one place only.
  assert.equal(start([edit], { due_date: 'loan-L1-r4' }), null);
});

test('a request with no token has the keys of an earlier release', () => {
  const action = new ActionState();
  action.bind(TYPED);
  const sent = action.start({ due_date: '2027-03-15' }, false,
    [{ field: 'due_date', type: 'judgment', old_value: '2027-03-01', time: '2027-03-01T09:30:00.000Z' }], 'form');
  assert.deepEqual(Object.keys(sent), ['id', 'key', 'tool', 'arguments', 'edits']);
  assert.deepEqual(Object.keys(sent.edits[0]), ['field', 'type', 'old_value', 'new_value', 'actor', 'time']);
});

test('each edit of a repeated group can carry the token of the group', () => {
  const action = new ActionState();
  action.bind({ ...CLUB, revisions: { members: 'club-r3' } });
  const token = { base_revision: 'club-r3' };
  const added = 'item-0123456789abcdef0123456789abcdef';
  const edits = [
    { field: 'members', item: 'm-1', member: 'active', op: 'set', type: 'correction', old_value: true, time: GROUP_TIME, ...token },
    { field: 'members', item: added, op: 'add', type: 'judgment', time: GROUP_TIME, ...token },
    { field: 'members', item: 'm-2', op: 'remove', type: 'judgment', old_value: { name: 'Bo', active: true }, time: GROUP_TIME, ...token },
  ];
  const value = MEMBERS(MEMBER('m-1', 'Ana', false), MEMBER(added, 'Cy', true));
  const bad = [{ ...edits[0], base_revision: '' }, edits[1], edits[2]];
  assert.equal(action.start({ members: value }, false, bad), null);
  const sent = action.start({ members: value }, false, edits);
  assert.deepEqual(sent.edits.map((edit) => [edit.op, edit.base_revision]), [['set', 'club-r3'], ['add', 'club-r3'], ['remove', 'club-r3']]);
  assert.equal(typedEditsError(sent.edits, sent.arguments), '');
  assert.notEqual(typedEditsError(sent.edits, sent.arguments, { revisions: false }), '');
});
