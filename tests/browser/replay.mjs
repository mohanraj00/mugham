#!/usr/bin/env node
// The browser check of the replay of examples/apps/replay.html (mohanraj00/mugham#317). It runs at the width of the
// window and at 375 CSS px. Expected results come from docs/contracts/replay.md:
// - The replay shows the stored rows of v7 in the stored order after the source changed to v9, with the replay label.
// - The replay never calls the fetch of the page. No action, follow-up, upload, edit or open event reaches the page.
// - A person can change only the order and the page of the stored rows.
// - A contract version that is not available gives the stored values as text, with the partial replay label.
// - A record that does not pass the check shows only a notice.
// - A composed answer shows again with its start tab, and a person can change the tab (mohanraj00/mugham#330).
// - A replay of an old session does not show, and a session change removes a replay.
// - Each control of the page and of the replay stays in the viewport with the control size on hover and on focus.
// If no step comes in 20 minutes, the check stops and fails with a clear message.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coverSteps, evaluate, newPage, open, pageRules, serve, sleep, stallWatch, startChrome } from '../../tools/browser_check.mjs';

const PAGE = 'examples/apps/replay.html';
const VIEWS = { window: null, phone: 375 };
// A page with no example frame, for the replay of components that the example does not show.
const PLAIN = 'tests/browser/replay.html';
const TEXT = 'Show a record with an old component';

// Helpers in the page. all() finds nodes through the open shadow roots.
const HELPERS = `window.rp = {
  all(selector, root = document, out = []) {
    out.push(...root.querySelectorAll(selector));
    for (const node of root.querySelectorAll('*')) if (node.shadowRoot) rp.all(selector, node.shadowRoot, out);
    return out;
  },
  text(node) {
    let words = node.textContent;
    for (const inner of node.querySelectorAll('*')) if (inner.shadowRoot) words += ' ' + rp.text(inner.shadowRoot);
    return words.replace(/\\s+/g, ' ').trim();
  },
  button: (words) => [...document.querySelectorAll('#loan > .controls button')].find((node) => node.textContent.trim() === words),
  host: () => document.querySelector('#stored > mu-replay'),
  inside: (selector) => rp.all(selector, rp.host().shadowRoot),
  rows: (root) => rp.all('tbody tr', root).map((row) => [...row.children].filter((cell) => !cell.querySelector('[part="expand"]')).slice(0, 2).map((cell) => cell.textContent).join(' ')),
  live: () => rp.rows(document.querySelector('[data-mu-region="answer"]')),
  stored: () => rp.rows(rp.host().shadowRoot),
  calls: () => document.getElementById('calls').textContent,
  status: () => document.getElementById('status').textContent,
  center(node) {
    node.scrollIntoView({ block: 'center' });
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  },
  deep() { let node = document.activeElement; while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement; return node; },
  measure(node) {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return { name: node.textContent.trim(), left: Math.round(box.left), right: Math.round(box.right),
      width: Math.round(box.width * 100) / 100, height: Math.round(box.height * 100) / 100, least: window.muControlSize(node),
      viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hovered: node.matches(':hover'), focused: rp.deep() === node, ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
  },
};
true`;

// Make a record of each interactive component, and show it. The page elements have live bindings. rp.sent counts the
// kit events that reach the window, and rp.opened counts the opened windows.
const FORMS = `(async () => {
  const { bindFollowUp, captureReplay, createKit, fill } = await import('/src/kit.js');
  const { showReplay } = await import('/src/replay/show.js');
  (await import('/src/components/index.js')).define();
  const AGENT = { type: 'agent', id: 'loan-helper' };
  const { mount } = createKit({ actor: AGENT });
  const page = document.createElement('section');
  document.querySelector('#loan').append(page);
  bindFollowUp(page, 'ask', { label: 'Ask', template: 'Ask about {title}.' });
  const slots = { citation: { source: 'Loan rules', locator: 'https://rules.example/loans' } };
  const field = (name) => fill('field', { name, label: 'Name of ' + name, value: 'stored' });
  const add = (name, data, options = {}) => mount(name, data, { parent: page, ...options });
  const elements = [
    add('action-button', { label: 'Pay' }, { action: { tool: 'loans.pay', label: 'Pay', arguments: {} } }),
    add('button', { label: 'Press' }),
    add('field', { label: 'Free field', value: 'stored' }),
    add('toggle-field', { name: 'remind', label: 'Remind me', value: true }),
    add('select-field', { name: 'branch', label: 'Branch', choices: ['North', 'South'], value: 'North' }),
    add('rich-text-field', { name: 'note', label: 'Note' }),
    add('editable-form', { title: 'Change', fields: [field('person')], submit_label: 'Save' }, { action: { tool: 'loans.change', label: 'Save', title: 'Change', arguments: {}, editable: { person: 'Name of person' } } }),
    add('form-card', { title: 'Request', sections: [fill('form-section', { title: 'Part', lines: [fill('form-line', { field: field('reason') })] })],
      submit_label: 'Send' }, { action: { tool: 'loans.request', label: 'Send', title: 'Request', arguments: {}, editable: { reason: 'Name of reason' } } }),
    add('upload', { label: 'Proof' }),
    add('citation', { quote: 'Pay each month.' }, { slots }),
    add('rich-text', { blocks: [fill('rich-paragraph', { content: [fill('rich-link', { text: 'the rules', url: 'https://rules.example/all' })] })] }),
    add('data-grid', { label: 'Books', columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })],
      rows: [fill('data-grid-row', { key: 'a', label: 'Tide tables', cells: [fill('text-cell', { value: 'Tide tables' })] })],
      follow_up: { followUp: 'ask', label: 'Ask' } }),
    add('pagination', { label: 'Pages', page: 2, page_count: 5 }),
    add('menu', { label: 'More', items: [{ label: 'Print', name: 'print' }] }),
    add('card', { title: 'Loan L-20', summary: 'Open.', collapsible: true }),
  ];
  rp.sent = [];
  rp.opened = 0;
  window.open = () => { rp.opened += 1; return null; };
  for (const type of ['mu-action', 'mu-follow-up', 'mu-upload', 'mu-edit', 'mu-press', 'mu-open', 'mu-refused', 'mu-collapse', 'mu-page-change',
    'mu-menu-open', 'mu-menu-close', 'mu-menu-select', 'mu-receipt']) {
    window.addEventListener(type, () => rp.sent.push(type), true);
  }
  elements[1].shadowRoot.querySelector('button').click();
  const live = rp.sent.length;
  const result = captureReplay(elements.at(-1), { fixed: [{ name: 'forms', elements: elements.slice(0, -1) }] });
  document.querySelector('#stored').replaceChildren();
  const shown = showReplay(document.querySelector('#stored'), result.record);
  page.remove();
  await new Promise((resolve) => setTimeout(resolve, 100));
  rp.sent = [];
  rp.values = () => rp.inside('input, textarea, select, [part="value"], td, [contenteditable], [aria-checked]')
    .map((node) => [node.getRootNode().host.localName, node.getAttribute('part') ?? node.localName,
      node.type === 'checkbox' ? node.checked : node.value || node.textContent].join(' '));
  return { errors: result.errors.concat(shown.errors), state: shown.state, live, reasons: rp.text(rp.host().shadowRoot).slice(0, 300),
    refused: rp.inside('[data-state="refused"]').length, values: rp.values() };
})()`;

const MESSAGE = `(async () => {
  const { define } = await import('/src/thread/index.js');
  const { captureReplay, createKit } = await import('/src/kit.js');
  const { showReplay } = await import('/src/replay/show.js');
  define();
  const AGENT = { type: 'agent', id: 'loan-helper' };
  const thread = document.createElement('mu-thread');
  document.querySelector('#loan').append(thread);
  const metadata = { mugham: { actor: AGENT } };
  thread.push({ type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant', metadata });
  thread.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'The loan has three payments.' });
  thread.push({ type: 'TEXT_MESSAGE_END', messageId: 'm1' });
  thread.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'm2', activityType: 'mugham.fill', metadata,
    content: { format: 2, fill: createKit({ actor: AGENT }).outer('card', { title: 'Loan L-20', summary: 'Open.' }) } });
  await new Promise((resolve) => setTimeout(resolve, 200));
  const stored = document.querySelector('#stored');
  stored.replaceChildren();
  const results = ['m1', 'm2'].map((messageId) => captureReplay(thread, { messageId }));
  const states = results.map(({ record }) => showReplay(stored, record).state);
  const text = [...stored.children].map((node) => rp.text(node.shadowRoot)).join(' ');
  stored.replaceChildren();
  thread.remove();
  return { errors: results.flatMap(({ errors }) => errors), state: states.every((state) => state === 'full') ? 'full' : states.join(), text };
})()`;

const SESSION = `(async () => {
  const { bindSession, captureReplay, createKit } = await import('/src/kit.js');
  const { showReplay } = await import('/src/replay/show.js');
  const place = document.createElement('section');
  document.querySelector('#loan').append(place);
  const kinds = [];
  place.addEventListener('mu-session-discard', (event) => kinds.push(event.detail.kind));
  const { session } = bindSession(place, { value: 'ana#1' });
  const card = createKit({ actor: { type: 'agent', id: 'loan-helper' } }).mount('card', { title: 'Loan L-20' });
  const { record } = captureReplay(card);
  session.change('ben#1');
  const late = showReplay(place, record, { session: 'ana#1' }).state;
  const hosts = place.children.length;
  showReplay(place, record, { session: 'ben#1' });
  const shown = place.children.length;
  session.change('cy#1');
  const left = place.children.length;
  place.remove();
  return { late, hosts, shown, left, kinds };
})()`;

// The session cases of tests/session-places.test.mjs in a browser. Each case gives its name if it does not hold. A capture has
// no content of an old session, a replay clears as each other owner does, and no fetch or event goes out.
const PLACES = `(async () => {
  const { bindSession, bindSource, captureReplay, createKit, fill, surface } = await import('/src/kit.js');
  const { showReplay } = await import('/src/replay/show.js');
  const TEXT = 'Loan of Ana';
  const AGENT = { type: 'agent', id: 'loan-helper' };
  const kit = createKit({ actor: AGENT });
  const wait = () => new Promise((resolve) => setTimeout(resolve, 40));
  const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'state', type: 'enum', values: ['open', 'late'] }];
  const rows = [{ id: 'A-1', title: TEXT, state: 'open' }, { id: 'A-2', title: 'Closed row', state: 'late' }, { id: 'A-3', title: TEXT, state: 'open' }];
  const due = { amount_due: { value: '80.00', label: 'Amount due', unit: 'EUR', subject: TEXT, meaning: 'amount-due' } };
  const desk = (value = 'ana#1') => {
    const node = document.createElement('section');
    document.querySelector('#loan').append(node);
    const place = { node, shared: value, at: 0, reads: 0, call: null };
    place.session = value && bindSession(node, { value, read: () => { if ((place.reads += 1) === place.at) place.call(); return place.shared; } }).session;
    return place;
  };
  const view = { group: { column: 'state', collapsed: ['late'] }, expand: { key: 'A-3' } };
  const targets = {
    card: ({ node }) => {
      const card = kit.mount('card', { title: TEXT }, { parent: node });
      return { target: card, again: () => { card.fill = kit.outer('card', { title: 'Newer' }); } };
    },
    values: ({ node }) => {
      const box = document.createElement('div');
      const region = document.createElement('div');
      region.dataset.muRegion = 'answer';
      box.append(region);
      node.append(box);
      const give = (values, card) => surface(box, { regions: [{ name: 'answer', allow: ['card'], max: 1, ...(values ? { bound: { 'fact.value': ['amount-due'] } } : {}) }],
        actor: AGENT, ...(values ? { values } : {}) }).arrange({ arrange: 'answer', items: [fill('card', card)] }, { session: 'ana#1' });
      give(due, { title: 'Loan', facts: [fill('fact', { value: { bind: 'amount_due' } })] });
      return { target: region, top: box, again: () => give(null, { title: 'Newer' }) };
    },
    thread: ({ node }) => {
      const thread = document.createElement('mu-thread');
      node.append(thread);
      thread.push({ type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant', metadata: { mugham: { actor: AGENT } } }, { session: 'ana#1' });
      thread.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: TEXT }, { session: 'ana#1' });
      thread.push({ type: 'TEXT_MESSAGE_END', messageId: 'm1' }, { session: 'ana#1' });
      return { target: thread, options: { messageId: 'm1' } };
    },
    table: ({ node }) => {
      let calls = 0;
      bindSource(node, 'loans', { columns, key: 'id', fetch: async () => ((calls += 1) === 1 ? rows : []) });
      const data = { label: 'Loans', columns: ['Title'], source: { source: 'loans', columns: ['title'], view } };
      const table = kit.mount('table', data, { parent: node });
      return { target: table, again: () => { table.fill = kit.outer('table', { ...data, label: 'Newer' }); } };
    },
  };
  const ends = {
    change: (place) => { place.shared = 'ben#1'; place.session.change('ben#1'); },
    end: (place) => { place.shared = null; place.session.end(); },
    stale: (place) => { place.shared = 'ben#1'; },
    move: (place, node) => { const other = desk('ben#1'); other.node.append(node); },
    'move out': (place, node) => { desk(null).node.append(node); },
    'off the page': (place, node) => { node.remove(); place.shared = 'ben#1'; place.session.change('ben#1'); place.node.append(node); },
  };
  const take = ({ target, options }) => captureReplay(target, { versions: { loans: 'v1' }, ...options });
  const wrong = [];
  let cases = 0;
  const is = (name, ok) => { cases += 1; if (!ok) wrong.push(name); };
  const clean = () => { for (const node of document.querySelectorAll('#loan > section:not([id])')) node.remove(); };
  const records = {};
  for (const [name, make] of Object.entries(targets)) {
    const first = desk();
    const made = make(first);
    await wait();
    const { record, errors } = take(made);
    records[name] = record;
    is(name + ': the present session ' + errors, JSON.stringify(record).includes(TEXT) && !JSON.stringify(record).includes('Closed row'));
    for (const [how, end] of Object.entries(ends)) {
      const place = desk();
      const each = make(place);
      await wait();
      end(place, each.top ?? each.target);
      is(name + ': capture after ' + how, !JSON.stringify(take(each)).includes(TEXT));
      await wait();
      is(name + ': later capture after ' + how, !JSON.stringify(take(each)).includes(TEXT));
    }
    for (const how of ['change', 'end', 'move', ...(made.again ? ['fill'] : [])]) {
      for (const at of [1, 2]) {
        const place = desk();
        const each = make(place);
        await wait();
        let called = false;
        Object.assign(place, { at, reads: 0, call: () => { called = true; if (how === 'fill') each.again(); else ends[how](place, each.top ?? each.target); } });
        is(name + ': read ' + at + ' calls ' + how, JSON.stringify(take(each)).includes(TEXT) === !called);
      }
    }
    clean();
  }
  for (const [name, record] of Object.entries(records)) {
    for (const [how, end] of Object.entries(ends)) {
      if (how === 'stale') continue;
      const place = desk();
      const box = document.createElement('div');
      place.node.append(box);
      const replay = showReplay(box, record, { session: 'ana#1' });
      await wait();
      const [host] = box.children;
      is(name + ': the replay shows ' + replay.state, replay.state === 'full' && rp.text(host.shadowRoot).includes(TEXT));
      const kept = host.shadowRoot.querySelector('[data-replay]');
      end(place, box);
      is(name + ': the replay after ' + how, box.children.length === 0 && !rp.text(host.shadowRoot).includes(TEXT) && replay.state === 'late');
      // A component can refuse its rows after the replay is gone.
      if (kept) kept.dataset.state = 'refused';
      await wait();
      is(name + ': the state stays late after ' + how, replay.state === 'late');
    }
    for (const how of ['change', 'end', 'move']) {
      for (const at of [1, 2, 3]) {
        const place = desk();
        const box = document.createElement('div');
        place.node.append(box);
        let called = false;
        Object.assign(place, { at, call: () => { called = true; ends[how](place, box); } });
        const replay = showReplay(box, record, { session: 'ana#1' });
        await wait();
        is(name + ': a replay, read ' + at + ' calls ' + how, box.children.length === (called ? 0 : 1) && (replay.state === 'late') === called);
      }
    }
    is(name + ': a parent off the page', showReplay(document.createElement('div'), record).state === 'refused');
    clean();
  }
  const place = desk();
  let calls = 0;
  bindSource(place.node, 'loans', { columns, key: 'id', fetch: async () => { calls += 1; return rows; } });
  showReplay(place.node, records.table, { session: 'ana#1' });
  await wait();
  const inside = (name) => rp.all('[part="' + name + '"]', place.node.children[0].shadowRoot);
  const controls = ['group', 'group-toggle', 'expand', 'filter'].map((name) => [name, inside(name).length, inside(name).every((node) => node.disabled)]);
  for (const node of [...inside('group-toggle'), ...inside('expand')]) node.click();
  const text = rp.text(place.node.children[0].shadowRoot);
  clean();
  return { cases, wrong, calls, controls, text };
})()`;

const inPlace = (item) => item.left >= 0 && item.right <= item.viewport && item.scroll <= 0 && item.width >= item.least && item.height >= item.least;

async function main() {
  const report = { page: PAGE, steps: [], errors: [] };
  const step = (where, name, ok, detail) => report.steps.push({ page: `${PAGE} ${where}`, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const problems = [];
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  let server;
  const close = () => {
    chrome?.kill();
    server?.close();
  };
  const finish = () => {
    report.passed = report.errors.length === 0 && report.steps.length > 0 && report.steps.every((item) => item.ok);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
  };
  const watch = stallWatch((message) => {
    report.errors.push(`stall: ${message}`);
    close();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    finish();
  }, { limit: Number(process.env.MUGHAM_STALL_MS) || undefined });
  try {
    watch.beat('start the server and Chrome');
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
    const run = (expression) => evaluate(session, sessionId, expression);
    const until = async (expression) => {
      let value = await run(expression);
      for (let i = 0; i < 200 && !value; i += 1) {
        await sleep(50);
        value = await run(expression);
      }
      return value;
    };
    const click = async (expression, wait = 150) => {
      const at = await run(`rp.center(${expression})`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await session.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId);
      }
      if (wait) await sleep(wait);
    };
    const press = (words) => click(`rp.button(${JSON.stringify(words)})`);
    const key = async (name, code, keyCode, wait = 50) => {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await session.send('Input.dispatchKeyEvent', { type, key: name, code, windowsVirtualKeyCode: keyCode }, sessionId);
      }
      if (wait) await sleep(wait);
    };
    // Put a node on hover, then give its measures.
    const hover = async (expression) => {
      const at = await run(`rp.center(${expression})`);
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId);
      return run(`rp.measure(${expression})`);
    };

    for (const [view, width] of Object.entries(VIEWS)) {
      watch.beat(`${view}: open the page`);
      if (width) await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
      await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${PAGE}`, problems);
      await run(HELPERS);
      const first = await until(`rp.live().length === 3 && rp.live()`);
      const V7 = ['2026-01-02 120', '2026-02-02 90', '2026-03-02 120'];
      step(view, 'the page shows the answer with the rows of v7', JSON.stringify(first) === JSON.stringify(V7), first);

      watch.beat(`${view}: keep the record and change the source`);
      await press('Keep the record');
      step(view, 'the page keeps a record', (await run('rp.status()')) === 'The page has a record of the source payments, version v7.', await run('rp.status()'));
      await press('Load the new payments');
      const now = await until(`rp.live().length === 5 && rp.live()`);
      const before = await run('rp.calls()');
      step(view, 'the page shows the rows of v9 after one more fetch', Array.isArray(now) && before === 'Fetch calls: 2. Actions: 0. Follow-ups: 0.', [now, before]);

      watch.beat(`${view}: show the replay`);
      await press('Show the replay');
      const stored = await until(`rp.host() && rp.stored().length === 3 && rp.stored()`);
      step(view, 'the replay shows the rows of v7 in the stored order', JSON.stringify(stored) === JSON.stringify(V7), stored);
      const label = await run(`({ state: rp.host().dataset.state, text: rp.text(rp.host().shadowRoot.querySelector('.label')) })`);
      step(view, 'the label marks the replay and gives the time of the record', label.state === 'full'
        && /^Replay\. This is the stored screen of [0-9]{4}-[0-9]{2}-[0-9]{2}, [0-9]{2}:[0-9]{2} UTC\. It is read-only\.$/.test(label.text), label);
      const off = await run(`rp.inside('button, select, input, textarea').map((node) => [node.textContent.trim().slice(0, 20), node.getAttribute('part'), node.disabled])`);
      step(view, 'the action, the follow-ups and the filter are not active', off.some(([text, , disabled]) => text === 'Pay now' && disabled)
        && off.filter(([, part]) => part === 'follow-up').length === 3
        && off.every(([, part, disabled]) => !['follow-up', 'filter', 'button'].includes(part) || disabled), off);
      await click(`rp.inside('mu-action-button')[0]`);
      await click(`rp.inside('[part="follow-up"]')[0]`);
      step(view, 'a click on the action and on a follow-up sends nothing, and the replay calls no fetch', (await run('rp.calls()')) === before, await run('rp.calls()'));

      watch.beat(`${view}: change the order of the stored rows`);
      await click(`rp.inside('th button')[1]`);
      const sorted = await until(`rp.stored()[0] === '2026-02-02 90' && rp.stored()`);
      step(view, 'a person can sort the stored rows, with no fetch', Array.isArray(sorted) && sorted.length === 3 && (await run('rp.calls()')) === before, sorted);

      watch.beat(`${view}: hover and focus the controls`);
      const controls = ['[...document.querySelectorAll("#loan > .controls button")]', `rp.inside('th button')`, `rp.inside('summary')`];
      const hovered = [];
      for (const list of controls) {
        for (let index = 0; index < await run(`${list}.length`); index += 1) hovered.push(await hover(`${list}[${index}]`));
      }
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
      const badHover = hovered.filter((item) => !item.hovered || !inPlace(item));
      step(view, 'on hover, each control stays in the viewport with the control size', hovered.length === 10 && badHover.length === 0,
        badHover.length ? badHover : hovered.map((item) => item.name));
      await run(`(() => { document.activeElement?.blur(); window.scrollTo(0, 0); document.body.tabIndex = -1; document.body.focus();
        document.body.removeAttribute('tabindex'); return true; })()`);
      const focused = [];
      const inactive = [];
      for (let index = 0; index < 80; index += 1) {
        await key('Tab', 'Tab', 9);
        const item = await run(`(() => { const node = rp.deep(); if (!node || node === document.body) return null;
          node.scrollIntoView({ block: 'nearest' }); const own = rp.inside('*').includes(node);
          return { ...rp.measure(node), tag: node.localName, own, part: node.getAttribute('part') }; })()`);
        if (item?.own && ['button', 'summary', 'select'].includes(item.tag)) focused.push(item);
        if (item?.own && ['follow-up', 'filter', 'button'].includes(item.part)) inactive.push(item);
        if (item?.own && item.tag === 'summary') break;
      }
      const badFocus = focused.filter((item) => !inPlace(item) || !item.ring);
      step(view, 'Tab reaches the view controls of the replay with a focus ring, and no control that is not active',
        focused.filter((item) => item.tag === 'button').length >= 3 && focused.at(-1)?.tag === 'summary' && badFocus.length === 0 && inactive.length === 0,
        badFocus.length ? badFocus : [focused.map((item) => item.name), inactive]);
      await key('Enter', 'Enter', 13);
      await session.send('Input.dispatchKeyEvent', { type: 'char', text: '\r' }, sessionId);
      const details = await run(`rp.text(rp.inside('.record')[0])`);
      step(view, 'the record details give the version of the source and the producer', details.includes('Source payments, version v7')
        && details.includes('Producer: loan-helper, loan-answer 4'), details);
      report.steps.push(...(await pageRules(session, sessionId, `${PAGE} ${view}`)));

      watch.beat(`${view}: a record with an old component`);
      await press(TEXT);
      const partial = await until(`rp.host()?.dataset.state === 'partial' && ({ text: rp.text(rp.host().shadowRoot), rows: rp.stored(),
        tables: rp.inside('mu-table').length, buttons: rp.inside('button').filter((node) => !node.disabled).length })`);
      step(view, 'a missing component version gives the stored rows as text with the partial label', partial
        && partial.text.startsWith('Partial replay.') && partial.text.includes('The component table 9.0.0 is not available.')
        && partial.rows.length === 3 && partial.rows.every((row) => !row.includes('2026-04-02')) && partial.tables === 0
        && (await run('rp.calls()')) === before, partial);
      report.steps.push(...(await pageRules(session, sessionId, `${PAGE} ${view} partial`)));

      watch.beat(`${view}: a damaged record`);
      await press('Show a damaged record');
      const damaged = await until(`rp.host()?.dataset.state === 'refused' && ({ text: rp.text(rp.host().shadowRoot), elements: rp.inside('*').length })`);
      step(view, 'a damaged record shows only a notice', damaged && damaged.elements === 1
        && damaged.text === 'The replay did not show because the record did not match the rules of the replay.', damaged);

      watch.beat(`${view}: a composed answer`);
      await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${PAGE}`, problems);
      await run(HELPERS);
      await press('Show the answer in tabs');
      await until(`rp.live().length >= 3 && document.querySelector('[data-mu-region="answer"] mu-chart')?.dataset.state === 'default'`);
      // The person selects the second tab before the page keeps the record.
      await click(`document.querySelector('[data-mu-region="answer"] mu-tabs').shadowRoot.querySelectorAll('[part="tab"]')[1]`);
      const liveTab = await run(`document.querySelector('[data-mu-region="answer"] mu-tabs').selected`);
      await press('Keep the record');
      await press('Load the new payments');
      await until(`rp.rows(document.querySelector('[data-mu-region="answer"] mu-table').shadowRoot).length === 5`);
      const composedCalls = await run('rp.calls()');
      await run(`(rp.sent = [], ['mu-tabs-change', 'mu-action', 'mu-follow-up'].forEach((type) => window.addEventListener(type, () => rp.sent.push(type), true)), true)`);
      await press('Show the replay');
      const TABS = `rp.inside('mu-tabs')[0]`;
      const TAB = (index) => `${TABS}.shadowRoot.querySelectorAll('[part="tab"]')[${index}]`;
      const tabState = `({ state: rp.host().dataset.state, selected: ${TABS}.selected, rows: rp.rows(rp.inside('mu-table')[0].shadowRoot),
        table: rp.inside('mu-table')[0].checkVisibility(), chart: rp.inside('mu-chart')[0].checkVisibility(), chartState: rp.inside('mu-chart')[0].dataset.state })`;
      const start = await until(`rp.host() && rp.rows(rp.inside('mu-table')[0].shadowRoot).length === 3 && ${tabState}`);
      step(view, 'a composed answer shows with its start tab and the rows of v7', liveTab === 'chart' && start && start.state === 'full'
        && start.selected === 'rows' && start.table && !start.chart && JSON.stringify(start.rows) === JSON.stringify(V7), [liveTab, start]);
      const tabHover = [await hover(TAB(0)), await hover(TAB(1))];
      await click(TAB(1));
      const second = await run(tabState);
      const tabFocus = await run(`rp.measure(${TAB(1)})`);
      await key('ArrowLeft', 'ArrowLeft', 37);
      const back = await run(tabState);
      const keyFocus = await run(`rp.measure(${TAB(0)})`);
      step(view, 'a click and an arrow key change the tab of the replay', second.selected === 'chart' && second.chart && !second.table
        && second.chartState === 'default' && back.selected === 'rows' && back.table && !back.chart, [second, back]);
      step(view, 'each tab of the replay stays in the viewport on hover and on focus, with a focus ring', tabHover.every((item) => item.hovered && inPlace(item))
        && tabFocus.focused && inPlace(tabFocus) && keyFocus.focused && keyFocus.ring && inPlace(keyFocus), [tabHover, tabFocus, keyFocus]);
      await click(`rp.inside('mu-action-button')[0]`);
      await click(`rp.inside('[part="follow-up"]')[0]`);
      const quiet = await run(`({ calls: rp.calls(), sent: rp.sent, live: document.querySelector('[data-mu-region="answer"] mu-tabs').selected })`);
      step(view, 'the composed replay calls no fetch, sends no event and does not change the answer of the page', quiet.calls === composedCalls
        && quiet.sent.length === 0 && quiet.live === 'rows', quiet);
      report.steps.push(...(await pageRules(session, sessionId, `${PAGE} ${view} composed`)));
      await press(TEXT);
      const oldTabs = await until(`rp.host()?.dataset.state === 'partial' && ({ text: rp.text(rp.host().shadowRoot), rows: rp.stored(), tabs: rp.inside('mu-tabs').length })`);
      const order = oldTabs && ['The component tabs 9.0.0 is not available.', 'tabs 9.0.0', 'Rows', '2026-01-02', 'Chart', 'Payments by date'].map((word) => oldTabs.text.indexOf(word));
      step(view, 'a missing version of the tabs gives each tab label and the stored rows as text', oldTabs && oldTabs.tabs === 0
        && order.every((from, index) => from >= 0 && (index === 0 || from > order[index - 1])) && (await run('rp.calls()')) === composedCalls, [order, oldTabs]);
      report.steps.push(...(await pageRules(session, sessionId, `${PAGE} ${view} composed partial`)));

      watch.beat(`${view}: each interactive component`);
      await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${PLAIN}`, problems);
      await run(HELPERS);
      const forms = await run(FORMS);
      step(view, 'the record takes each interactive component', forms.errors.length === 0 && forms.state === 'full' && forms.refused === 0, forms);
      step(view, 'the elements on the page send events, so the check can see them', forms.live > 0, forms.live);
      const targets = await run(`rp.inside('button, input, select, textarea, a, summary, td, [contenteditable], [tabindex]').length`);
      for (let index = 0; index < targets; index += 1) {
        const visible = await run(`(() => { const node = rp.inside('button, input, select, textarea, a, summary, td, [contenteditable], [tabindex]')[${index}];
          return Boolean(node?.getClientRects().length); })()`);
        if (!visible) continue;
        const target = `rp.inside('button, input, select, textarea, a, summary, td, [contenteditable], [tabindex]')[${index}]`;
        await click(target, 0);
        await click(target, 0);
        for (const [name, code, keyCode] of [['Enter', 'Enter', 13], ['x', 'KeyX', 88], ['F2', 'F2', 113]]) await key(name, code, keyCode, 0);
        await session.send('Input.insertText', { text: 'x' }, sessionId);
      }
      await run(`rp.inside('*').forEach((node) => { node.click?.(); node.dispatchEvent(new Event('change', { bubbles: true, composed: true })); }), true`);
      await sleep(300);
      const after = await run('({ sent: rp.sent, opened: rp.opened, values: rp.values() })');
      step(view, 'no click, key or input in the replay sends an event to the page or opens a link', targets > 20 && after.sent.length === 0
        && after.opened === 0, { targets, sent: after.sent, opened: after.opened });
      step(view, 'no click, key or input changes a stored value', JSON.stringify(after.values) === JSON.stringify(forms.values), after.values);

      watch.beat(`${view}: a message of a thread`);
      const message = await run(MESSAGE);
      step(view, 'a message of a thread gives a record, and the replay shows its text, its actor and its card', message.errors.length === 0
        && message.state === 'full' && message.text.includes('The loan has three payments.') && message.text.includes('From agent loan-helper')
        && message.text.includes('Loan L-20'), message);

      watch.beat(`${view}: the session`);
      const late = await run(SESSION);
      step(view, 'a replay of an old session does not show and gives one replay discard', late.late === 'late' && late.hosts === 0
        && JSON.stringify(late.kinds) === '["replay"]', late);
      step(view, 'a session change removes the replay', late.shown === 1 && late.left === 0, late);

      watch.beat(`${view}: the session of each capture and replay`);
      const places = await run(PLACES);
      step(view, 'a capture and a replay have no content of an old session', places.cases > 100 && places.wrong.length === 0, [places.cases, places.wrong]);
      step(view, 'a replay keeps the groups and the open row, its controls are not active, and no fetch goes out', places.calls === 0
        && JSON.stringify(places.controls) === '[["group",1,true],["group-toggle",2,true],["expand",2,true],["filter",1,true]]'
        && places.text.includes('open (2 rows)') && places.text.includes('late (1 row)'), places);
    }
    await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    report.steps.push(...await coverSteps(session, sessionId));
    for (const problem of problems) step('', 'no page error', false, problem);
    watch.beat('done');
  } catch (error) {
    report.errors.push(String(error.stack || error));
  } finally {
    watch.stop();
    close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  finish();
}

main();
