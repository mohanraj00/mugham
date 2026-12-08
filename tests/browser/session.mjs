#!/usr/bin/env node
// The browser check of the session change of examples/apps/session-change.html (mohanraj00/mugham#314). It runs at
// the width of the window and at 375 CSS px. Expected results come from docs/contracts/session.md:
// - After a switch of the person, no late result of the old person shows: the agent reply (a stream event), the
//   snapshot, the arrange fill, the rows of the bound source, the queue receipt and a follow-up of an old row.
// - The table shows the loading state and then the rows of the new person. The region shows its default content.
// - The kit sends one mu-session-discard event for each discarded result, with only its kind.
// - When another tab changes the shared record, the read function makes the kit discard the late results.
// - After a sign-out, no result shows.
// - Default content, text in a field, an open cell editor and a rich text editor keep no text of the old person, and no
//   control sends that text when its focus goes. After a sign-in, a table opens its source again.
// - Each control of the page stays in the viewport with the control size on hover and on keyboard focus.
// If no step comes in 20 minutes, the check stops and fails with a clear message.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coverSteps, evaluate, newPage, open, pageRules, serve, sleep, stallWatch, startChrome } from '../../tools/browser_check.mjs';

const PAGE = 'examples/apps/session-change.html';
const VIEWS = { window: null, phone: 375 };
const GROUP_RECORD = 'mugham-grouped-session';

// Helpers in the page. all() finds nodes through the open shadow roots.
const HELPERS = `window.ss = {
  all(selector, root = document, out = []) {
    out.push(...root.querySelectorAll(selector));
    for (const node of root.querySelectorAll('*')) if (node.shadowRoot) ss.all(selector, node.shadowRoot, out);
    return out;
  },
  text(node) {
    let words = node.textContent;
    for (const inner of node.querySelectorAll('*')) if (inner.shadowRoot) words += ' ' + ss.text(inner.shadowRoot);
    return words;
  },
  button: (words) => ss.all('button').find((node) => node.textContent.trim() === words),
  thread: () => document.querySelector('mu-thread').shadowRoot.querySelectorAll('li').length,
  threadText: () => ss.text(document.querySelector('mu-thread').shadowRoot),
  rows: () => [...document.querySelector('mu-table').shadowRoot.querySelectorAll('tbody tr')].map((row) => row.textContent),
  tableStatus: () => document.querySelector('mu-table').shadowRoot.querySelector('[part="view-status"]')?.textContent ?? '',
  region: () => ss.text(document.querySelector('[data-mu-region="answer"]')).replace(/\\s+/g, ' ').trim(),
  kinds: () => [...document.querySelectorAll('#discards li')].map((node) => node.dataset.kind).sort(),
  who: () => document.getElementById('who').textContent,
  sent: () => document.querySelectorAll('#sent li').length,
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
      hovered: node.matches(':hover'), focused: ss.deep() === node, ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
  },
};
true`;

// Mount two bound views on the example page. The fixture delays the notification from the other tab so that a
// press must compare with the shared record before the page calls change.
const GROUPED = `(async () => {
  const { bindSession, bindSource, createKit, fill } = await import('/src/kit.js');
  const key = ${JSON.stringify(GROUP_RECORD)};
  const desk = document.createElement('section');
  document.body.append(desk);
  localStorage.setItem(key, 'old');
  const { session } = bindSession(desk, { value: 'old', read: () => localStorage.getItem(key) });
  const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' },
    { name: 'state', type: 'enum', values: ['open', 'late'] }];
  bindSource(desk, 'grouped', { columns, key: 'id', fetch: async () => {
    const mark = session.value === 'old' ? 'Old' : 'New';
    return [{ id: 'first', title: mark + ' shelf', state: 'open' },
      { id: mark + ' key', title: mark + ' shelf', state: 'open' },
      { id: 'third', title: mark + ' detail', state: 'late' }];
  } });
  const { mount } = createKit({ actor: { type: 'agent', id: 'desk-helper' } });
  const source = { source: 'grouped', columns: ['title'], view: { group: { column: 'state' }, expand: { key: 'first' } } };
  const nodes = [mount('table', { label: 'Loan table', columns: ['Title'], source }, { parent: desk }),
    mount('data-grid', { label: 'Loan grid', columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })], source }, { parent: desk })];
  const root = (node) => node.shadowRoot;
  const part = (node, name) => root(node).querySelector('[part="' + name + '"]');
  const choose = (select, value) => { select.value = value; select.dispatchEvent(new Event('change')); };
  const details = (node) => [...root(node).querySelectorAll('.row-details')].map((line) => line.textContent);
  const third = (node) => root(node).querySelector('[aria-label="Details for third"]');
  const change = (value) => {
    if (value) { localStorage.setItem(key, value); session.change(value); }
    else { localStorage.removeItem(key); session.end(); }
  };
  let kept = [];
  window.gs = {
    ready: () => nodes.every((node) => Boolean(third(node))),
    prepare(index) {
      const result = nodes.map((node) => {
        const select = part(node, 'group');
        choose(select, 'title');
        const toggle = part(node, 'group-toggle');
        toggle.focus();
        toggle.click();
        const closed = part(node, 'group-toggle');
        const group = closed.getAttribute('aria-label') === 'Old shelf (2 rows)'
          && closed.getAttribute('aria-expanded') === 'false' && ss.deep() === closed;
        third(node).focus();
        third(node).click();
        return group && ss.deep() === third(node) && details(node).join() === 'TitleOld detail';
      });
      third(nodes[index]).focus();
      kept = nodes.map((node) => [part(node, 'group-toggle'), third(node), part(node, 'group')]);
      return result.every(Boolean) && ss.deep() === third(nodes[index]);
    },
    change,
    press(selects) {
      nodes.forEach((node, index) => {
        if (selects) {
          const select = part(node, 'group');
          select.focus();
          choose(select, 'id');
        } else if (index) third(node).click();
        else part(node, 'group-toggle').click();
      });
    },
    snapshot() {
      return nodes.map((node) => ({
        text: ss.text(root(node)),
        names: ss.all('[aria-label]', root(node)).map((item) => item.getAttribute('aria-label')),
        options: ss.all('option', root(node)).map((option) => [option.value, option.textContent]),
        group: part(node, 'group')?.value ?? null,
        closed: root(node).querySelectorAll('[part="group-toggle"][aria-expanded="false"]').length,
        details: details(node),
        focus: root(node).activeElement?.outerHTML ?? null,
      }));
    },
    stale() {
      if (kept.flat().some((control) => control.isConnected)) return false;
      for (const [toggle, button, select] of kept) { toggle.click(); button.click(); choose(select, 'id'); }
      return true;
    },
    remove() { desk.remove(); localStorage.removeItem(key); delete window.gs; },
  };
  return true;
})()`;

// Three sessions in one page: a source with bound rows, a source above the session and a region with a nearer session
// than the root of its surface.
const NESTED = `(async () => {
  const { bindSession, bindSource, createKit, fill, surface } = await import('/src/kit.js');
  const AGENT = { type: 'agent', id: 'desk-helper' };
  const page = document.createElement('div');
  const inner = document.createElement('div');
  const region = document.createElement('section');
  region.dataset.muRegion = 'nested';
  region.append('Default content');
  inner.append(region);
  page.append(inner);
  document.body.append(page);
  const rows = [{ id: 'A-1', title: 'Atlas of rivers' }];
  const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }];
  bindSource(inner, 'own_rows', { columns, key: 'id', rows });
  bindSource(page, 'page_fetch', { columns, key: 'id', fetch: async () => rows });
  const { session } = bindSession(inner, { value: 'ana#1' });
  const kit = createKit({ actor: AGENT });
  const tables = ['own_rows', 'page_fetch'].map((source) => kit.mount('table', { label: source, columns: ['Title'], source: { source, columns: ['title'] } }, { parent: inner }));
  const work = surface(page, { regions: [{ name: 'nested', allow: ['card'], max: 1 }], actor: AGENT });
  const value = { arrange: 'nested', items: [fill('card', { title: 'Atlas of rivers' })] };
  const missing = work.arrange(value).length;
  const own = work.arrange(value, { session: 'ana#1' }).length;
  const wait = () => new Promise((done) => setTimeout(done, 200));
  const shown = () => tables.map((table) => ss.text(table.shadowRoot).includes('Atlas of rivers'));
  await wait();
  const before = { tables: shown(), card: region.children.length };
  session.end();
  await wait();
  const after = { tables: shown(), card: region.children.length, text: region.textContent };
  page.remove();
  return { missing, own, before, after };
})()`;

// Content that the kit hides or that a person gave: a thread and a table in default content, a field, a rich text editor
// with its undo, and a data grid with an open editor. A thread then gets an event in the frame before another tab changes.
const PLACES = `(async () => {
  const { bindSession, bindSource, createKit, fill, surface } = await import('/src/kit.js');
  const AGENT = { type: 'agent', id: 'desk-helper' };
  const OLD = 'Atlas of rivers';
  const desk = document.createElement('div');
  const region = document.createElement('section');
  region.dataset.muRegion = 'places';
  desk.append(region);
  document.body.append(desk);
  let record = 'ana#1';
  const { session } = bindSession(desk, { value: record, read: () => record });
  const change = (value) => { record = value; if (value) session.change(value); else session.end(); };
  const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }];
  bindSource(desk, 'places', { columns, key: 'id', fetch: async () => [{ id: 'A-1', title: record === 'ana#1' ? OLD : 'Rows of ' + record }] });
  const kit = createKit({ actor: AGENT });
  const wait = () => new Promise((done) => setTimeout(done, 200));
  const say = (thread, id) => {
    for (const event of [{ type: 'TEXT_MESSAGE_START', messageId: id, role: 'assistant', metadata: { mugham: { actor: AGENT } } },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: id, delta: OLD }, { type: 'TEXT_MESSAGE_END', messageId: id }]) thread.push(event, { session: 'ana#1' });
  };
  const thread = document.createElement('mu-thread');
  region.append(thread);
  say(thread, 'p1');
  const table = kit.mount('table', { label: 'Places', columns: ['Title'], source: { source: 'places', columns: ['title'] } }, { parent: region });
  const field = kit.mount('field', { label: 'Note', name: 'note' }, { parent: desk });
  const rich = kit.mount('rich-text-field', { label: 'Text', name: 'text' }, { parent: desk });
  const grid = kit.mount('data-grid', { label: 'Notes', columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })],
    rows: [fill('data-grid-row', { key: 'A-1', label: 'First', cells: [fill('text-cell', { value: 'Plain' })] })] }, { parent: desk,
    action: { tool: 'note.set', title: 'Notes', rows: { 'A-1': 'First' }, columns: { title: { label: 'Title', type: 'text' } } } });
  await wait();
  const values = () => ss.all('input, textarea', desk).map((node) => node.value).join(' ') + JSON.stringify([field.value, rich.value]);
  const words = () => ss.text(desk) + values();
  const covered = surface(desk, { regions: [{ name: 'places', allow: ['card'], max: 1 }], actor: AGENT });
  const shown = ss.text(thread.shadowRoot).includes(OLD) && ss.text(table.shadowRoot).includes(OLD);
  const cover = covered.arrange({ arrange: 'places', items: [fill('card', { title: 'Cover' })] }, { session: 'ana#1' }).length;
  const editor = rich.shadowRoot.querySelector('[contenteditable]');
  editor.focus();
  document.execCommand('insertText', false, OLD);
  const input = ss.all('input', field.shadowRoot)[0];
  input.focus();
  document.execCommand('insertText', false, OLD);
  const cell = [...grid.shadowRoot.querySelectorAll('td')].at(-1);
  cell.focus();
  cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  document.execCommand('insertText', false, OLD);
  const typed = [JSON.stringify(rich.value), field.value, ss.all('input', grid.shadowRoot)[0]?.value ?? ''].map((value) => value.includes(OLD));
  const sent = [];
  for (const type of ['mu-action', 'mu-edit']) desk.addEventListener(type, (event) => sent.push(JSON.stringify(event.detail)));
  change('ben#1');
  const now = words().includes(OLD);
  rich.shadowRoot.querySelector('[contenteditable]').focus();
  document.execCommand('undo');
  await wait();
  const after = { now, later: words().includes(OLD), sent: sent.join(' ').includes(OLD), rows: ss.text(table.shadowRoot).includes('Rows of ben#1') };
  change(null);
  await wait();
  const out = ss.text(table.shadowRoot).includes('Rows of');
  change('ana#1');
  await wait();
  const again = ss.text(table.shadowRoot).includes(OLD);
  say(thread, 'p2');
  record = 'ben#1';
  await wait();
  const frame = ss.text(thread.shadowRoot).includes(OLD);
  // The page moves a field and a region with an item to another session, and no session changes.
  record = 'ana#1';
  const other = document.createElement('div');
  document.body.append(other);
  bindSession(other, { value: 'ben#2' });
  const type = () => { ss.all('input', field.shadowRoot)[0].focus(); document.execCommand('insertText', false, OLD); };
  type();
  covered.arrange({ arrange: 'places', items: [fill('card', { title: OLD })] }, { session: 'ana#1' });
  desk.prepend(field);
  const held = [field.value.includes(OLD), ss.text(region).includes(OLD)];
  other.append(field, region);
  const moved = [String(field.value).includes(OLD), ss.text(region).includes(OLD)];
  other.remove();
  desk.remove();
  // The check adds these two components. The page does not show them, so its docs panel has no part for them.
  for (const name of ['field', 'rich-text-field']) window.muSeen?.delete(name);
  return { shown, cover, typed, after, out, again, frame, held, moved };
})()`;

const CONTROLS = ['Ask about my loans', 'Deliver the late results', 'Switch to ben of tenant south', 'Switch in another tab', 'Sign out'];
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
    const other = await newPage(session);
    await session.send('Page.enable', {}, other.sessionId);
    await open(session, other.sessionId, `http://127.0.0.1:${server.address().port}/tests/browser/grouped-source.html`, problems);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Page.bringToFront', {}, sessionId);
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
    const click = async (expression) => {
      const at = await run(`ss.center(${expression})`);
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await session.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId);
      }
      await sleep(150);
    };
    const press = (words) => click(`ss.button(${JSON.stringify(words)})`);
    const key = async (name, code, keyCode) => {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await session.send('Input.dispatchKeyEvent', { type, key: name, code, windowsVirtualKeyCode: keyCode }, sessionId);
      }
      await sleep(50);
    };

    for (const [view, width] of Object.entries(VIEWS)) {
      watch.beat(`${view}: open the page`);
      if (width) await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
      await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${PAGE}`, problems);
      await run(HELPERS);
      const ready = await until(`ss.who() === 'Signed in as ana of tenant north.' && ss.tableStatus() === 'Loading the rows.'`);
      step(view, 'the page starts with the session of ana, and the table waits for its rows', ready, await run('[ss.who(), ss.tableStatus()]'));

      watch.beat(`${view}: start the late results of ana`);
      await press('Ask about my loans');
      const asked = await until(`ss.thread() === 1 && ss.region().includes('Renew now') && Boolean(ss.button('Renew the due loans'))`);
      step(view, 'a question of ana shows her message and the renew card', asked, await run('[ss.threadText(), ss.region()]'));
      await press('Renew the due loans');
      const pending = await until(`ss.region().includes('Pending')`);
      step(view, 'the renew action of ana waits for its receipt', pending, await run('ss.region()'));

      watch.beat(`${view}: switch to ben`);
      await press('Switch to ben of tenant south');
      const switched = await until(`ss.who() === 'Signed in as ben of tenant south.'`);
      const cleared = await run(`({ thread: ss.thread(), region: ss.region(), rows: ss.rows(), status: ss.tableStatus(), kinds: ss.kinds() })`);
      step(view, 'a switch removes the thread and the region content of ana, and the table waits for the rows of ben', switched
        && cleared.thread === 0 && cleared.region === 'Ask a question to see the answer here.' && cleared.rows.length === 0
        && cleared.status === 'Loading the rows.' && cleared.kinds.length === 0, cleared);

      watch.beat(`${view}: deliver the late results`);
      await press('Deliver the late results');
      const rows = await until(`ss.rows().length === 2 && ss.kinds().length >= 5 && ss.rows()`);
      step(view, 'the table shows the rows of ben and no row of ana', Array.isArray(rows) && rows.join('|').includes('Bread at home')
        && rows.join('|').includes('Night birds') && !rows.join('|').includes('Atlas of rivers'), rows);
      await sleep(300);
      const late = await run(`({ thread: ss.thread(), text: ss.threadText(), region: ss.region(), kinds: ss.kinds(),
        page: document.getElementById('desk').textContent })`);
      step(view, 'no late reply, snapshot, arrange fill or receipt of ana shows', late.thread === 0
        && late.region === 'Ask a question to see the answer here.' && !late.page.includes('renewed') && !late.text.includes('ana'), late);
      step(view, 'the kit sends one discard event for each late result kind, with only the kind', JSON.stringify(late.kinds)
        === JSON.stringify(['arrange', 'receipt', 'rows', 'snapshot', 'stream']), late.kinds);
      const store = await run(`document.getElementById('store').textContent`);
      step(view, 'the page shows the queue of ben', store.endsWith('of ben.'), store);

      watch.beat(`${view}: a follow-up from a row of ana`);
      await click(`document.getElementById('recent').shadowRoot.querySelector('[part="follow-up"]')`);
      const followUp = await run(`({ sent: ss.sent(), kinds: ss.kinds() })`);
      step(view, 'a follow-up from a row that ana saw sends nothing and one follow-up discard', followUp.sent === 0
        && followUp.kinds.filter((kind) => kind === 'follow-up').length === 1, followUp);

      watch.beat(`${view}: another tab changes the session`);
      await press('Ask about my loans');
      const ben = await until(`ss.thread() === 1 && ss.region().includes('Renew now')`);
      await press('Switch in another tab');
      await press('Deliver the late results');
      await sleep(300);
      const tab = await run(`({ thread: ss.thread(), text: ss.threadText(), region: ss.region(), kinds: ss.kinds() })`);
      step(view, 'after a change in another tab, the read function stops the late reply of ben', ben && tab.thread === 1
        && !tab.text.includes('Two loans') && tab.region.includes('Renew now')
        && tab.kinds.filter((kind) => kind === 'stream').length === 2 && tab.kinds.filter((kind) => kind === 'arrange').length === 2, tab);

      watch.beat(`${view}: sign out`);
      await press('Sign out');
      await until(`ss.who() === 'Signed out.'`);
      await press('Deliver the late results');
      await sleep(300);
      const out = await run(`({ thread: ss.thread(), rows: ss.rows(), region: ss.region(), kinds: ss.kinds() })`);
      // The one rows discard is from the first switch. The sign-out starts no fetch, so no more rows come late.
      step(view, 'after a sign-out, no result shows', out.thread === 0 && out.rows.length === 0
        && out.region === 'Ask a question to see the answer here.' && out.kinds.filter((kind) => kind === 'rows').length === 1, out);

      watch.beat(`${view}: hover each control`);
      const hovered = [];
      for (const words of CONTROLS) {
        const at = await run(`ss.center(ss.button(${JSON.stringify(words)}))`);
        await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId);
        hovered.push(await run(`ss.measure(ss.button(${JSON.stringify(words)}))`));
      }
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
      const badHover = hovered.filter((item) => !item.hovered || !inPlace(item));
      step(view, 'on hover, each control stays in the viewport with the control size', badHover.length === 0,
        badHover.length ? badHover : hovered.map((item) => item.name));

      watch.beat(`${view}: focus each control with the keyboard`);
      await run(`(() => { document.activeElement?.blur(); window.scrollTo(0, 0); document.body.tabIndex = -1; document.body.focus();
        document.body.removeAttribute('tabindex'); return true; })()`);
      const focused = new Map();
      for (let index = 0; index < 40 && focused.size < CONTROLS.length; index += 1) {
        await key('Tab', 'Tab', 9);
        const item = await run(`(() => { const node = ss.deep(); if (!node || node === document.body) return null;
          node.scrollIntoView({ block: 'nearest' }); return ss.measure(node); })()`);
        if (item && CONTROLS.includes(item.name)) focused.set(item.name, item);
      }
      const badFocus = [...focused.values()].filter((item) => !item.focused || !inPlace(item) || !item.ring);
      step(view, 'Tab reaches each control, and each focused control stays in the viewport with a focus ring',
        focused.size === CONTROLS.length && badFocus.length === 0, badFocus.length ? badFocus : [...focused.keys()]);
      report.steps.push(...(await pageRules(session, sessionId, `${PAGE} ${view}`)));

      watch.beat(`${view}: bound rows, a source above the session and a region with a nearer session`);
      const nested = await run(NESTED);
      step(view, 'after a sign-out, no bound row, no row of a source above the session and no item of a nearer region shows',
        nested.missing === 1 && nested.own === 0 && JSON.stringify(nested.before) === JSON.stringify({ tables: [true, true], card: 1 })
        && JSON.stringify(nested.after) === JSON.stringify({ tables: [false, false], card: 0, text: 'Default content' }), nested);

      watch.beat(`${view}: default content and typed text`);
      const places = await run(PLACES);
      step(view, 'default content, typed text, an open cell and a frame show and send no text of the old person, also after a move, and the table opens again',
        JSON.stringify(places) === JSON.stringify({ shown: true, cover: 0, typed: [true, true, true],
          after: { now: false, later: false, sent: false, rows: true }, out: false, again: true, frame: false, held: [true, true], moved: [false, false] }), places);

      for (const [index, way] of ['change', 'sign-out', 'another tab'].entries()) {
        watch.beat(`${view}: grouped rows after ${way}`);
        await run(GROUPED);
        const ready = await until('gs.ready()');
        const prepared = ready && await run(`gs.prepare(${index % 2})`);
        if (way === 'another tab') {
          await evaluate(session, other.sessionId, `localStorage.setItem(${JSON.stringify(GROUP_RECORD)}, 'new'); true`);
        }
        const clear = way === 'another tab' ? `gs.press(${Boolean(width)})` : `gs.change(${way === 'sign-out' ? 'null' : "'new'"})`;
        const gone = await run(`(() => { ${clear}; return gs.snapshot(); })()`);
        const old = (item) => /Old (shelf|detail|key)/.test(JSON.stringify(item));
        step(view, `grouped table and grid clear row text, names, options and focus at ${way}`, prepared
          && gone.every((item) => !old(item) && item.group === null && item.options.length === 0
            && item.details.length === 0 && item.focus === null), gone);
        if (way !== 'change') await run("gs.change('new'); true");
        const opened = await until('gs.ready()');
        const stale = await run('gs.stale()');
        const next = await run('gs.snapshot()');
        step(view, `grouped table and grid start from the fill after ${way}`, opened && stale
          && next.every((item) => !old(item) && item.group === 'state' && item.closed === 0
            && item.names.includes('open (2 rows)') && item.names.includes('late (1 row)')
            && item.details.join() === 'TitleNew shelf' && item.focus === null), next);
        await run('gs.remove(); true');
      }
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
