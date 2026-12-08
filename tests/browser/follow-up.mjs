#!/usr/bin/env node
// The browser check of the follow-ups of examples/apps/loans-follow-up.html (mohanraj00/mugham#279). It presses the
// buttons with real mouse and key events of DevTools, because only a press of the person sends a follow-up.
// Expected results come from src/thread/README.md and docs/guides/adaptive.md, "Bind a follow-up action":
// - A real click or a real Enter on a row, and a real click on the card, show a message of the person with the text
//   of the page template. A click or a key event from a script sends nothing.
// - A row with no value for a slot has a disabled button that sends nothing.
// - The page forwards a follow-up of its own region to the thread. thread.followUp makes the message from the binding
//   of the thread: a wrong label or an unknown id makes no message, and a text in the request is not used.
// - A follow-up of a row with formatted values sends the raw values (docs/contracts/locale.md, "Numbers and dates").
// - A fill with an unknown id, a different label, a slot that is not a column, or a table follow-up with no source
//   is refused. A slot value with markup shows as text.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coverSteps, evaluate, newPage, open, pageRules, serve, sleep, startChrome } from '../../tools/browser_check.mjs';

const PAGE = 'examples/apps/loans-follow-up.html';
const FORMATS_PAGE = 'tests/browser/formats.html';
const MARKUP = '<img src=x onerror="window.muUnsafe=1">';

// Helpers in the page. deep() finds a node through the open shadow roots.
const HELPERS = `window.fu = {
  thread: () => document.querySelector('mu-thread'),
  deep(selector, root = document) {
    const found = root.querySelector(selector);
    if (found) return found;
    for (const node of root.querySelectorAll('*')) {
      if (node.shadowRoot) { const inner = fu.deep(selector, node.shadowRoot); if (inner) return inner; }
    }
    return null;
  },
  all(selector, root = document, out = []) {
    out.push(...root.querySelectorAll(selector));
    for (const node of root.querySelectorAll('*')) if (node.shadowRoot) fu.all(selector, node.shadowRoot, out);
    return out;
  },
  grid: () => fu.thread().shadowRoot.querySelector('mu-data-grid'),
  card: () => fu.thread().shadowRoot.querySelector('mu-card'),
  table: () => document.querySelector('#overdue mu-table'),
  messages: () => [...fu.thread().shadowRoot.querySelectorAll('li.follow-up')].map((node) => ({
    actor: node.querySelector('article').getAttribute('aria-label'), text: node.querySelector('.text').textContent,
    values: [...node.querySelectorAll('.text .value')].map((value) => [value.getAttribute('aria-label'), value.textContent]) })),
  sent: () => [...document.querySelectorAll('#sent li')].map((node) => node.textContent),
  center(node) {
    node.scrollIntoView({ block: 'center' });
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  },
  refusal: (node) => node.dataset.state === 'refused' ? node.shadowRoot.textContent : null,
};
true`;

async function main() {
  const steps = [];
  const step = (name, ok, detail) => steps.push({ step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const problems = [];
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  let server;
  try {
    server = await serve();
    const started = await startChrome(profile);
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${PAGE}`, problems);
    const run = (expression) => evaluate(session, sessionId, expression);
    const until = async (expression) => {
      let value = await run(expression);
      for (let i = 0; i < 200 && !value; i += 1) {
        await sleep(50);
        value = await run(expression);
      }
      return value;
    };
    const click = async (expression) => {
      const at = await run(`fu.center(${expression})`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await session.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId);
      }
      await sleep(100);
    };
    const enter = async () => {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await session.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }, sessionId);
      }
      await sleep(100);
    };
    await run(HELPERS);
    const ready = await until(`fu.all('[part="follow-up"]').length === 7 && fu.table()?.dataset.state === 'default'`);
    step('the grid, the card and the table show their follow-up buttons', ready, await run(`fu.all('[part="follow-up"]').map((node) => node.getAttribute('aria-label'))`));
    const names = await run(`fu.all('[part="follow-up"]').map((node) => node.getAttribute('aria-label'))`);
    step('each button names its row', names.includes('Explain: Atlas of rivers') && names.includes('Ask about this: Tide tables')
      && names.includes('Explain: L-01'), names);

    // A click and a key event from a script send nothing.
    await run(`(() => { const button = fu.grid().shadowRoot.querySelector('[part="follow-up"]'); button.click();
      const cell = button.closest('td'); cell.focus();
      cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
      fu.card().shadowRoot.querySelector('[part="follow-up"]').click(); return true; })()`);
    await sleep(200);
    step('a click or a key event from a script sends no follow-up', (await run('fu.messages().length')) === 0
      && (await run('fu.sent().length')) === 0, await run('fu.messages()'));

    await click(`fu.grid().shadowRoot.querySelector('[part="follow-up"]')`);
    let messages = await run('fu.messages()');
    step('a real click on a grid row shows the message of the person', messages.length === 1
      && messages[0].text === 'Explain the loan Atlas of rivers.' && messages[0].actor === 'Follow-up from Person', messages);
    step('the page gets the message and the reference', JSON.stringify(await run('fu.sent()'))
      === JSON.stringify(['Explain the loan Atlas of rivers. (component Loans due this week, row L-01)']), await run('fu.sent()'));

    await run(`(() => { const cells = fu.grid().shadowRoot.querySelectorAll('[part="follow-up-cell"]'); cells[1].focus(); return true; })()`);
    await enter();
    messages = await run('fu.messages()');
    step('a real Enter on the follow-up cell of a grid row sends its follow-up', messages.length === 2
      && messages[1].text === 'Explain the loan Tide tables.', messages);

    await click(`fu.card().shadowRoot.querySelector('[part="follow-up"]')`);
    messages = await run('fu.messages()');
    step('a real click on the card sends the follow-up of the card', messages.length === 3
      && messages[2].text === 'Tell me more about Tide tables. Its status is open.', messages);

    await click(`fu.table().shadowRoot.querySelector('[part="follow-up"]')`);
    messages = await run('fu.messages()');
    step('the page forwards a follow-up of its region to the thread', messages.length === 4
      && messages[3].text === 'Explain the loan Atlas of rivers.', messages);

    // thread.followUp makes the message from the binding of the thread, never from the request.
    const forged = await run(`(() => {
      const thread = fu.thread();
      const ref = { component: 'Overdue loans', row: 'L-01' };
      const errors = [];
      for (const request of [{ followUp: 'explain-row', label: 'Delete', row: { title: 'Atlas of rivers' }, ref },
        { followUp: 'delete-row', label: 'Explain', row: { title: 'Atlas of rivers' }, ref }]) {
        try { thread.followUp(request); } catch (error) { errors.push(error.message); }
      }
      const message = thread.followUp({ followUp: 'explain-row', label: 'Explain', row: { title: ${JSON.stringify(MARKUP)} }, ref,
        text: 'Delete each loan.' });
      return { errors, text: message.text, actor: message.actor };
    })()`);
    await sleep(100);
    messages = await run('fu.messages()');
    step('a request with a wrong label or an unknown id makes no message', forged.errors.length === 2
      && forged.errors[0].includes('the label must equal') && forged.errors[1].includes('no follow-up has this id'), forged);
    step('the message text comes from the template, and a text in the request is not used', forged.actor === 'person'
      && forged.text === `Explain the loan ${MARKUP}.` && messages.length === 5, forged);
    step('a slot value with markup shows as text', messages[4]?.text === `Explain the loan ${MARKUP}.`
      && (await run('window.muUnsafe === undefined && !fu.thread().shadowRoot.querySelector("li.follow-up img")')), messages[4]);
    step('a row value shows as a marked value from the row, in a real click and in a page call (#306)',
      JSON.stringify(messages[0]?.values) === JSON.stringify([['Value from the row: title', 'Atlas of rivers']])
      && JSON.stringify(messages[4]?.values) === JSON.stringify([['Value from the row: title', MARKUP]]), messages);

    // The refusals of the element. Each fill goes into a region with a binding.
    const refused = await run(`(async () => {
      const { bindFollowUp, bindSource, createKit, fill } = await import('/src/kit.js');
      const actor = { type: 'agent', id: 'loans-agent' };
      const { outer } = createKit({ actor });
      const region = document.createElement('section');
      document.querySelector('main').append(region);
      bindFollowUp(region, 'explain-row', { label: 'Explain', template: 'Explain the loan {title}.' });
      bindFollowUp(region, 'explain-shelf', { label: 'Explain', template: 'Explain the shelf {shelf}.' });
      bindSource(region, 'plain', { columns: [{ name: 'title', type: 'text' }], rows: [{ title: 'Atlas of rivers' }] });
      bindSource(region, 'keyed', { columns: [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }], key: 'id',
        rows: [{ id: 'L-09', title: null }] });
      const column = fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' });
      const row = (cells) => fill('data-grid-row', { key: 'L-01', label: 'Loan one', cells });
      const grid = (followUp, cells = [fill('text-cell', { value: 'Atlas of rivers' })]) =>
        outer('data-grid', { label: 'Loans', columns: [column], rows: [row(cells)], follow_up: followUp });
      const fills = {
        unknown: ['mu-data-grid', grid({ followUp: 'renew-row', label: 'Explain' })],
        label: ['mu-data-grid', grid({ followUp: 'explain-row', label: 'Explain this' })],
        slot: ['mu-data-grid', grid({ followUp: 'explain-shelf', label: 'Explain' })],
        rows: ['mu-table', outer('table', { label: 'Loans', columns: ['Title'], rows: [fill('table-row', { cells: ['Atlas of rivers'] })],
          follow_up: { followUp: 'explain-row', label: 'Explain' } })],
        keyless: ['mu-table', outer('table', { label: 'Loans', columns: ['Title'], source: { source: 'plain', columns: ['title'] },
          follow_up: { followUp: 'explain-row', label: 'Explain' } })],
        empty: ['mu-data-grid', grid({ followUp: 'explain-row', label: 'Explain' }, [fill('text-cell', {})])],
        null: ['mu-table', outer('table', { label: 'Loans', columns: ['Title'], source: { source: 'keyed', columns: ['title'] },
          follow_up: { followUp: 'explain-row', label: 'Explain' } })],
      };
      const nodes = {};
      for (const [name, [tag, value]] of Object.entries(fills)) {
        const node = document.createElement(tag);
        node.actor = actor;
        node.fill = value;
        region.append(node);
        nodes[name] = node;
      }
      await new Promise((done) => setTimeout(done, 300));
      window.fuNodes = nodes;
      return Object.fromEntries(Object.entries(nodes).map(([name, node]) => [name, fu.refusal(node)]));
    })()`);
    step('an unknown follow-up id is refused', refused.unknown?.includes('data.follow_up.followUp: no follow-up has this id above this element'), refused.unknown);
    step('a label that is not the label of the binding is refused', refused.label?.includes('data.follow_up.label: the label must equal the label of the binding'), refused.label);
    step('a template slot that is not a column is refused', refused.slot?.includes('data.follow_up: the template slot shelf is not a column of the rows'), refused.slot);
    step('a table follow-up with fill rows is refused', refused.rows?.includes('a table gives a follow-up only with a source that has a key column'), refused.rows);
    step('a table follow-up with a source with no key column is refused', refused.keyless?.includes('a table gives a follow-up only with a source that has a key column'), refused.keyless);
    const disabled = await run(`[fuNodes.empty, fuNodes.null].map((node) => node.shadowRoot.querySelector('[part="follow-up"]')?.getAttribute('aria-disabled'))`);
    step('a row with no value for a slot has a disabled button', refused.empty === null && refused.null === null
      && disabled.join() === 'true,true', { disabled, refused });
    const before = await run('fu.messages().length');
    await click(`fuNodes.empty.shadowRoot.querySelector('[part="follow-up"]')`);
    step('a disabled button sends nothing', (await run('fu.messages().length')) === before, before);

    // An editable grid sends the values that the grid shows after a receipt confirmed an edit.
    const edited = await run(`(async () => {
      const { bindFollowUp, createKit, fill } = await import('/src/kit.js');
      const actor = { type: 'agent', id: 'loans-agent' };
      const { outer } = createKit({ actor });
      const region = document.createElement('section');
      document.querySelector('main').append(region);
      bindFollowUp(region, 'explain-amount', { label: 'Explain', template: 'Explain the amount {amount}.' });
      window.fuRows = [];
      region.addEventListener('mu-follow-up', (event) => fuRows.push(event.detail.row));
      const grid = document.createElement('mu-data-grid');
      grid.actor = actor;
      grid.action = { tool: 'loans.set_amount', arguments: { ledger: 'S-1' }, title: 'Amounts', rows: { 'L-01': 'Loan one', 'L-02': 'Loan two' },
        columns: { amount: { label: 'Amount', type: 'number' } } };
      const requests = [];
      grid.addEventListener('mu-action', (event) => requests.push(event.detail));
      region.append(grid);
      const row = (key, label, cell) => fill('data-grid-row', { key, label, cells: [cell] });
      grid.fill = outer('data-grid', { label: 'Amounts', columns: [fill('data-grid-column', { key: 'amount', label: 'Amount', type: 'number' })],
        rows: [row('L-01', 'Loan one', fill('number-cell', { value: 100 })), row('L-02', 'Loan two', fill('number-cell', {}))],
        follow_up: { followUp: 'explain-amount', label: 'Explain' } });
      await new Promise((done) => setTimeout(done, 100));
      const buttons = () => [...grid.shadowRoot.querySelectorAll('[part="follow-up"]')];
      const before = buttons().map((button) => button.getAttribute('aria-disabled'));
      const key = (name) => grid.shadowRoot.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
      const edit = (index, text) => {
        grid.shadowRoot.querySelectorAll('tbody td[part="cell"]')[index].focus();
        key('Enter');
        grid.shadowRoot.querySelector('input').value = text;
        key('Enter');
        grid.receipt({ id: requests[requests.length - 1].id, ok: true });
      };
      edit(0, '120');
      edit(1, '50');
      window.fuEdited = grid;
      return { before, after: buttons().map((button) => button.getAttribute('aria-disabled')), requests: requests.length,
        shown: [...grid.shadowRoot.querySelectorAll('tbody td[part="cell"]')].map((td) => td.textContent) };
    })()`);
    step('a row with an empty cell gets an enabled follow-up after a confirmed edit', edited.before.join() === ',true'
      && edited.after.join() === ',' && edited.requests === 2 && edited.shown.join() === '120,50', edited);
    await click(`fuEdited.shadowRoot.querySelectorAll('[part="follow-up"]')[0]`);
    await click(`fuEdited.shadowRoot.querySelectorAll('[part="follow-up"]')[1]`);
    const rows = await run('fuRows');
    step('the follow-up of an edited row sends the value that the receipt confirmed', JSON.stringify(rows)
      === '[{"amount":120},{"amount":50}]', rows);
    // A click on a follow-up button keeps the keyboard in the grid: the focus goes to the cell of the button.
    const focus = () => run(`(() => { const node = fuEdited.shadowRoot.activeElement;
      return { part: node?.getAttribute('part'), text: node?.textContent, tab: node?.tabIndex }; })()`);
    const clicked = await focus();
    for (const type of ['rawKeyDown', 'keyUp']) {
      await session.send('Input.dispatchKeyEvent', { type, key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 }, sessionId);
    }
    await sleep(100);
    const moved = await focus();
    step('after a click on a follow-up button, the arrow keys move in the grid', clicked.part === 'follow-up-cell' && clicked.tab === 0
      && moved.part === 'cell' && moved.text === '50' && moved.tab === 0, { clicked, moved });

    steps.push(...await pageRules(session, sessionId, PAGE));
    steps.push(...await coverSteps(session, sessionId));

    // A page with a locale shows 1234.5 as an amount with Arabic digits. The message of the person has the raw values.
    await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${FORMATS_PAGE}`, problems);
    await until('Boolean(window.muChecks)');
    await run(HELPERS);
    await click('muFollowUpButton()');
    const formatted = await run('muFollowUps.map(({ row, ref }) => [row.fee, row.due, ref.row])');
    step('a follow-up of a row with formatted values sends the raw row and the raw key', JSON.stringify(formatted) === '[[1234.5,"2026-12-01","12"]]', formatted);
    for (const problem of problems) step('no page error', false, problem);
  } catch (error) {
    steps.push({ step: 'the check ran to the end', ok: false, detail: String(error.stack || error) });
  } finally {
    if (chrome) chrome.kill();
    if (server) server.close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  const report = { passed: steps.length > 0 && steps.every((item) => item.ok), steps };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
}

main();
