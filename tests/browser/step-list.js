// The browser checks of the step list (mohanraj00/mugham#350): the texts of each step, the order of the page, the
// focus after a new fill, the polite status, an empty list, a pending action offline, a refused action, a step that the
// page did not declare, and forced colors. The expected values come from examples/tables/next-steps.json and from
// catalog/README.md, "Step list".
import { waitFor } from './wait.js';

const PAGE = 'examples/tables/next-steps.html';

function view() {
  const list = document.querySelector('mu-step-list');
  const root = list.shadowRoot;
  const color = (value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.append(probe);
    const result = getComputedStyle(probe).color;
    probe.remove();
    return result;
  };
  const rows = [...root.querySelectorAll('[part="step"]')];
  const part = (row, name) => row.querySelector(`[part="${name}"]`)?.textContent ?? null;
  const viewport = document.documentElement;
  return {
    name: root.querySelector('[part="list"]').getAttribute('aria-labelledby') === 'label' && part(root, 'label'),
    rows: rows.map((row) => ({
      title: part(row, 'title'), state: part(row, 'state'), reason: part(row, 'step-reason'), actor: part(row, 'actor'),
      due: part(row, 'due'), time: row.querySelector('time')?.getAttribute('datetime') ?? null,
      action: row.querySelector('mu-action-button')?.shadowRoot.querySelector('[part="button"]')?.textContent ?? null,
    })),
    author: part(root, 'authorship'),
    fits: viewport.scrollWidth <= viewport.clientWidth,
    forced: matchMedia('(forced-colors: active)').matches
      && rows.every((row) => getComputedStyle(row).borderTopColor === color('CanvasText')),
  };
}

// Each action of the example in its order, with the confirm step where the binding has one. After each receipt, the
// page sends a new list. The first receipt gives a new order, and the last one gives an empty list.
async function flow() {
  const list = document.querySelector('mu-step-list');
  const root = list.shadowRoot;
  const tick = () => new Promise((done) => setTimeout(done, 30));
  const until = async (ready) => {
    for (let i = 0; i < 100 && !ready(); i += 1) await tick();
    return ready();
  };
  const rowOf = (title) => [...root.querySelectorAll('[part="step"]')].find((row) => row.querySelector('[part="title"]').textContent === title);
  const buttonOf = (title) => rowOf(title)?.querySelector('mu-action-button');
  const order = () => [...root.querySelectorAll('[part="step"]')].map((row) => row.querySelector('[part="title"]').textContent);
  const result = {};
  const members = buttonOf('Give the number of members');
  members.shadowRoot.querySelector('[part="button"]').focus();
  members.shadowRoot.querySelector('[part="button"]').click();
  await until(() => order()[0] === 'Approve the house rules');
  result.order = order();
  result.done = [members.dataset.state, rowOf('Give the number of members').querySelector('[part="state"]').textContent];
  result.same = buttonOf('Give the number of members') === members;
  result.focus = root.activeElement === members && members.shadowRoot.activeElement?.getAttribute('part') === 'button';
  result.announcement = root.querySelector('[part="announcement"]').textContent;
  for (const title of ['Approve the house rules', 'Pay the deposit', 'Return the room key']) {
    const button = buttonOf(title);
    button.shadowRoot.querySelector('[part="button"]').focus();
    button.shadowRoot.querySelector('[part="button"]').click();
    const accept = button.shadowRoot.querySelector('[part="accept"]');
    if (accept) {
      result.confirm ??= button.dataset.state;
      accept.click();
    }
    await until(() => rowOf(title)?.querySelector('[part="state"]').textContent === 'Done' || list.dataset.state === 'empty');
  }
  await until(() => list.dataset.state === 'empty');
  result.empty = [list.dataset.state, root.querySelector('[part="list"]').hidden, root.querySelector('[part="empty"]').hidden,
    root.querySelector('[part="empty"]').textContent, root.querySelector('[part="announcement"]').textContent];
  await tick();
  result.emptyFocus = root.activeElement?.getAttribute('part');
  return result;
}

// A list of the test that is not the example: a pending action offline, a refused action, the done state of the page
// before the receipt, a step that the page did not declare, a model fill and a focus that leaves the list.
async function cases() {
  const { fill, onAction, queueActions } = await import('/src/kit.js');
  const { openQueue, memoryStore } = await import('/src/offline/queue.js');
  const tick = () => new Promise((done) => setTimeout(done, 30));
  const until = async (ready) => {
    for (let i = 0; i < 100 && !ready(); i += 1) await tick();
    return ready();
  };
  const SYSTEM = { type: 'system', id: 'library-desk' };
  const AGENT = { type: 'agent', id: 'desk-helper' };
  const steps = (more = {}) => [
    { id: 'a', title: 'Book the room', state: 'to_do', action: { tool: 'club.book', label: 'Book' }, ...more },
    { id: 'b', title: 'Send the list', state: 'to_do', action: { tool: 'club.send', label: 'Send' } },
  ];
  const make = (actor = SYSTEM) => {
    const list = document.createElement('mu-step-list');
    list.actor = actor;
    list.declaration = { empty: 'No step now.', steps: steps() };
    document.body.append(list);
    return list;
  };
  const shown = (list, ids, actor = SYSTEM) => {
    list.fill = { ...fill('step-list', { label: 'Test steps', steps: ids }), slots: { authorship: actor } };
  };
  const ids = (list) => [...list.shadowRoot.querySelectorAll('[part="step"] [part="title"]')].map((node) => node.textContent);
  const button = (list, title) => [...list.shadowRoot.querySelectorAll('[part="step"]')]
    .find((row) => row.querySelector('[part="title"]').textContent === title)?.querySelector('mu-action-button');
  const press = (host) => host.shadowRoot.querySelector('[part="button"]').click();
  const status = (host) => host.shadowRoot.querySelector('.status')?.textContent ?? '';
  const result = {};

  // A pending action offline stays pending, and a fill that omits its step keeps the step after the others.
  const offline = make();
  shown(offline, ['a', 'b']);
  const queue = await openQueue({ send: async () => ({ ok: true }), principal: 'test-person', store: memoryStore(), online: () => false });
  const stop = queueActions(offline, queue);
  const held = button(offline, 'Book the room');
  press(held);
  await until(() => held.dataset.wait === 'queued');
  result.offline = [held.dataset.state, held.dataset.wait, status(held)];
  shown(offline, ['b']);
  result.kept = ids(offline);
  offline.declaration = { empty: 'No step now.', steps: steps({ action: { tool: 'club.book', label: 'Book a new room' } }) };
  shown(offline, ['a', 'b']);
  result.sameButton = button(offline, 'Book the room') === held && held.dataset.state === 'pending';
  stop();
  queue.close();
  offline.remove();

  // #354: a new binding of a step keeps the confirm step of a stopped action.
  const ended = make();
  shown(ended, ['a']);
  const sent = [];
  const ending = await openQueue({ principal: 'test-person', store: memoryStore(), online: () => true,
    send: async (request) => { sent.push(request.key); return { outcome: 'stopped', reason: 'The room changed.' }; } });
  const stopEnding = queueActions(ended, ending);
  const firstStop = button(ended, 'Book the room');
  press(firstStop);
  await until(() => firstStop.dataset.state === 'error');
  result.stopped = status(firstStop);
  ended.declaration = { empty: 'No step now.', steps: steps({ action: { tool: 'club.book', label: 'Book room 2' } }) };
  shown(ended, ['a']);
  const secondStop = button(ended, 'Book the room');
  press(secondStop);
  result.stoppedRebound = [secondStop !== firstStop, secondStop.dataset.state, sent.length, secondStop.shadowRoot.textContent.includes('The room changed.')];
  stopEnding();
  ending.close();
  ended.remove();

  // A receipt with ok false shows Not done, and the step keeps the state of the page.
  const refused = make();
  shown(refused, ['a']);
  onAction(refused, async () => ({ ok: false, message: 'The room is not free.' }));
  const book = button(refused, 'Book the room');
  press(book);
  await until(() => book.dataset.state === 'error');
  result.refused = [book.dataset.state, status(book), refused.shadowRoot.querySelector('[part="state"]').textContent];
  refused.remove();

  // The page can give the step the state done while the action waits. The button shows Done only after its receipt.
  const early = make();
  shown(early, ['a']);
  let answer;
  onAction(early, () => new Promise((done) => { answer = done; }));
  const wait = button(early, 'Book the room');
  press(wait);
  await until(() => wait.dataset.state === 'pending');
  early.declaration = { empty: 'No step now.', steps: steps({ state: 'done' }) };
  shown(early, ['a']);
  result.early = [early.shadowRoot.querySelector('[part="state"]').textContent, wait.dataset.state];
  answer({ ok: true });
  await until(() => wait.dataset.state === 'done');
  result.late = wait.dataset.state;

  // A step that the page did not declare is refused. The next valid fill uses the same buttons.
  const before = button(early, 'Book the room');
  shown(early, ['a', 'fee']);
  result.unknown = [early.dataset.state, early.shadowRoot.textContent.includes('data.steps[1]: names no step that the page declared')];
  shown(early, ['a']);
  result.restored = [early.dataset.state, button(early, 'Book the room') === before, before.dataset.state];
  early.remove();

  // A model fill names declared steps with its own authorship, and a new order keeps the focus on the same step.
  const model = make(AGENT);
  shown(model, ['a', 'b'], AGENT);
  const send = button(model, 'Send the list');
  send.shadowRoot.querySelector('[part="button"]').focus();
  shown(model, ['b', 'a'], AGENT);
  result.model = [model.dataset.state, ids(model), model.shadowRoot.activeElement === send,
    model.shadowRoot.querySelector('[part="announcement"]').textContent];
  // The step with the focus leaves the list, so the focus goes to the name of the list.
  shown(model, ['a'], AGENT);
  await tick();
  result.left = [ids(model), model.shadowRoot.activeElement?.getAttribute('part')];
  model.remove();
  return result;
}

export async function stepListChecks(session, id, base, modes, { open, evaluate, pageRules, axErrors }, problems) {
  const steps = [];
  const send = (method, params = {}) => session.send(method, params, id);
  const read = (fn) => evaluate(session, id, `(${fn})()`);
  let where = PAGE;
  const check = (step, ok, detail) => steps.push({ page: where, step, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const loaded = () => waitFor(() => evaluate(session, id,
    'Boolean(document.querySelector("mu-step-list")?.shadowRoot?.querySelectorAll("mu-action-button").length === 4)'), Boolean);
  try {
    for (const width of [1280, 375]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 880, deviceScaleFactor: 1, mobile: false });
      for (const mode of ['light', 'forced-colors', 'reduced-motion']) {
        await send('Emulation.setEmulatedMedia', { features: modes[mode] });
        where = `${PAGE} at ${width} px, ${mode}`;
        await open(session, id, base + '/' + PAGE, problems);
        await loaded();
        steps.push(...await pageRules(session, id, where));
        for (const item of await axErrors(session, id, [
          ['list', 'Next steps for the chess club'], ['button', 'Open the form'], ['button', 'Approve the rules'],
          ['button', 'Pay the deposit'], ['button', 'Mark the key as returned'],
        ], where)) check(`The accessibility tree has ${item.role} ${item.name}`, item.ok, item.name);
        const state = await read(view);
        check('The list has its name, and the steps show in the order of the file with their title, state and action',
          state.name === 'Next steps for the chess club' && state.author === 'Author: system library-desk (Library desk)'
          && JSON.stringify(state.rows.map((row) => [row.title, row.state, row.action])) === JSON.stringify([
            ['Give the number of members', 'To do', 'Open the form'], ['Approve the house rules', 'To do', 'Approve the rules'],
            ['Pay the deposit', 'To do', 'Pay the deposit'], ['Return the room key', 'Late', 'Mark the key as returned']]), state);
        const [members, rules, deposit, key] = state.rows;
        check('A reason, an actor and a due date show as text, and a due date has its value in a time element',
          members.reason === 'Reason: The room size depends on it.' && rules.actor === 'Who: The club secretary'
          && deposit.due === 'Due: 2028-05-12' && deposit.time === '2028-05-12' && key.time === '2028-05-01T18:00:00+02:00'
          && key.due === 'Due: 2028-05-01T18:00:00+02:00' && members.due === null && rules.reason === null, state.rows);
        check('The page fits its width', state.fits, state);
        if (mode === 'forced-colors') check('Forced colors keep the border of each step', state.forced, state);
      }
    }
    where = `${PAGE}, actions`;
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setEmulatedMedia', { features: modes.light });
    await open(session, id, base + '/' + PAGE, problems);
    await loaded();
    const result = await read(flow);
    check('After the first receipt, the page sends a new order, the same step keeps its button and the focus, and the button shows Done',
      JSON.stringify(result.order) === JSON.stringify(['Approve the house rules', 'Pay the deposit', 'Return the room key', 'Give the number of members'])
      && JSON.stringify(result.done) === JSON.stringify(['done', 'Done']) && result.same && result.focus, result);
    check('A polite status gives the new state and the new order',
      result.announcement === 'Give the number of members: Done. The order of the steps changed', result);
    check('An action with a confirm step shows the step before it sends', result.confirm === 'confirm', result);
    check('After the last step, the list is empty, shows the text of the page, and the focus goes to the name of the list',
      JSON.stringify(result.empty.slice(0, 4)) === JSON.stringify(['empty', true, false, 'No step is necessary now.'])
      && result.empty[4].includes('No step is necessary now.') && result.emptyFocus === 'label', result);
    const more = await read(cases);
    check('A pending action offline shows its wait, and a fill that omits its step keeps the step after the others',
      JSON.stringify(more.offline) === JSON.stringify(['pending', 'queued', 'Pending: Waiting for a connection.'])
      && JSON.stringify(more.kept) === JSON.stringify(['Send the list', 'Book the room']) && more.sameButton, more);
    check('A new binding of a step keeps the confirm step of a stopped action',
      more.stopped === 'Stopped: The room changed.' && JSON.stringify(more.stoppedRebound) === JSON.stringify([true, 'confirm', 1, true]), more);
    check('A refused action shows Not done with its message, and the step keeps the state of the page',
      more.refused[0] === 'error' && more.refused[1].includes('Not done') && more.refused[1].includes('The room is not free.')
      && more.refused[2] === 'To do', more);
    check('A step that the page marks done shows Done, and its action shows Done only after the receipt',
      JSON.stringify(more.early) === JSON.stringify(['Done', 'pending']) && more.late === 'done', more);
    check('A step ID that the page did not declare is refused, and the next valid fill uses the same button',
      more.unknown[0] === 'refused' && more.unknown[1] && JSON.stringify(more.restored) === JSON.stringify(['default', true, 'done']), more);
    check('A model fill shows the declared steps in its order, and the focus stays on the same step',
      more.model[0] === 'default' && JSON.stringify(more.model[1]) === JSON.stringify(['Send the list', 'Book the room'])
      && more.model[2] && more.model[3] === 'The order of the steps changed', more);
    check('If the step with the focus leaves the list, the focus goes to the name of the list',
      JSON.stringify(more.left) === JSON.stringify([['Book the room'], 'label']), more);
  } catch (error) {
    check('Read the step list', false, String(error));
  } finally {
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setEmulatedMedia', { features: modes.light });
  }
  return steps;
}
