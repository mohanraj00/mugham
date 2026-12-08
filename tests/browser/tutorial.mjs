// Run the tutorial pages with the same local server and Chromium helpers as the book.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, evaluate, newPage, open, pageRules, serve, sleep, startChrome } from '../../tools/browser_check.mjs';
import { waitFor } from './wait.js';

const tutorial = new URL('../../examples/tutorial/', import.meta.url);
const prefix = '/examples/tutorial/';
export const readPage = (folder) => readFileSync(new URL(`${folder}/index.html`, tutorial), 'utf8');
const next = 'Ask for this content again. If the refusal shows again, tell the owner of the application.';
const refusalNotice = 'This content did not show because it did not match the rules of the application.\n' + next;
export const tutorialCases = [
  {
    folder: '01-card',
    checks: 4,
    before: "    title: 'Tide tables',\n",
    after: '    title: 6,\n',
    notice: refusalNotice,
    detail: 'card: data.title: must be a string',
  },
  {
    folder: '02-thread',
    checks: 5,
    before: '  metadata: { mugham: { actor: helper } },\n',
    after: '',
    notice: 'Refused message',
    detail: 'metadata.mugham.actor: a required field is missing\n' + next,
  },
  {
    folder: '03-source',
    checks: 3,
    before: "  locator: 'https://example.invalid/loan-register#L-1',\n",
    after: '',
    details: '#loan-thread',
    notice: refusalNotice,
    detail: 'card: slots.citation: missing key locator',
  },
  {
    folder: '04-receipt',
    checks: 2,
    before: "{ label: 'Renew' }",
    after: "{ label: 'Renew', tool: 'loan.renew' }",
    details: '#renewal mu-action-button',
    notice: refusalNotice,
    detail: 'action-button: data.tool: the contract does not declare this field',
  },
  {
    folder: '05-register',
    checks: 3,
    before: "columns: ['title', 'due'],",
    after: "columns: ['branch', 'due'],",
    details: '#register mu-table',
    notice: refusalNotice,
    detail: 'table: data.source.columns[0]: the source loans has no column "branch"',
  },
  {
    folder: '06-follow-up',
    checks: 2,
    before: "followUp: 'explain-loan'",
    after: "followUp: 'explain-title'",
    details: '#register mu-table',
    notice: refusalNotice,
    detail: 'table: data.follow_up.followUp: no follow-up has this id above this element',
  },
  {
    folder: '07-arrange',
    checks: 2,
    before: "  { component: 'card', version: '1.1.0', data: { title: 'Renewal', summary: 'Use Renew in the loan section.' } },\n",
    after: "  { component: 'fact', version: '1.0.0', data: { label: 'Loan', value: 'L-1' } },\n",
    notice: 'items[1].component: the region loan-suggestions does not permit fact',
  },
  {
    folder: '08-theme',
    checks: 3,
    before: '--mu-color-surface: #f9fbff;',
    after: '--mu-color-surface: #141a23;',
    notice: 'Failed\nThe surface needs more contrast.\nAuthor: system desk-checkpoint',
  },
  {
    folder: '09-offline',
    checks: 2,
    before: 'maxAge: 15 * 60_000,',
    after: 'maxAge: 30_000,',
    notice: 'Not done: The action waited too long. The device did not send it.',
  },
];

export function replaceOnce(source, before, after) {
  const index = source.indexOf(before);
  assert.ok(index >= 0 && index === source.lastIndexOf(before), `Find one copy of ${before.trim()}`);
  return source.slice(0, index) + after + source.slice(index + before.length);
}

function collectControls() {
  const selector = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [contenteditable="true"]';
  const controls = [];
  function walk(root) {
    for (const node of root.querySelectorAll('*')) {
      if (node.matches(selector) && node.checkVisibility({ visibilityProperty: true })
        && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0) controls.push(node);
      if (node.shadowRoot) walk(node.shadowRoot);
    }
  }
  walk(document);
  window.tutorialControls = controls;
  return controls.map((node) => node.getAttribute('aria-label') || node.textContent.trim() || node.localName);
}

function inspectControl(index, phase) {
  const node = window.tutorialControls[index];
  if (!node?.isConnected) return null;
  if (phase === 'place') node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  if (phase === 'focus') node.focus({ preventScroll: true, focusVisible: true });
  const box = node.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  let hit = document.elementFromPoint(x, y);
  while (hit?.shadowRoot) {
    const child = hit.shadowRoot.elementFromPoint(x, y);
    if (!child || child === hit) break;
    hit = child;
  }
  const style = getComputedStyle(node);
  return {
    x, y, width: innerWidth,
    fits: box.left >= -1 && box.right <= document.documentElement.clientWidth + 1 && y >= 0 && y < innerHeight,
    hovered: node.matches(':hover'),
    hit: hit === node || node.contains(hit),
    focused: node.getRootNode().activeElement === node,
    focusVisible: node.matches(':focus-visible'),
    ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
  };
}

async function checkControls(session, sessionId, run, width, step) {
  const names = await run(`(${collectControls})()`);
  step('There are visible controls to check', names.length > 0, names);
  for (const [index, name] of names.entries()) {
    const inspect = (phase) => run(`(${inspectControl})(${index}, ${JSON.stringify(phase)})`);
    const at = await inspect('place');
    if (!at?.fits || at.width !== width) {
      step(`${name} fits at ${width} px`, false, at);
      continue;
    }
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId);
    const hover = await inspect('hover');
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
    const focus = await inspect('focus');
    step(`${name} fits and works on hover and focus at ${width} px`,
      hover?.fits && hover.hovered && hover.hit && focus?.fits && focus.focused && focus.focusVisible && focus.ring,
      { hover, focus });
  }
  step(`The page fits at ${width} px`,
    await run('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'), width);
}

async function runCheckpoint() {
  document.querySelector('button[data-checkpoint]').click();
  const output = document.getElementById('checkpoint-result');
  for (let i = 0; i < 250 && output.textContent === 'Checking the renewal.'; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return [...document.querySelectorAll('#checkpoint-result li')].map((item) => item.innerText);
}

function readCard() {
  const thread = document.querySelector('mu-thread')?.shadowRoot;
  const card = document.querySelector('mu-card') ?? thread?.querySelector('mu-card');
  const root = card?.shadowRoot;
  return {
    title: root?.querySelector('[part="title"]')?.innerText,
    date: root?.querySelector('[part="body"] p')?.innerText,
    author: root?.querySelector('[part="authorship"]')?.textContent,
    expanded: root?.querySelector('[part="toggle"]')?.getAttribute('aria-expanded'),
  };
}

function toggleCard() {
  const thread = document.querySelector('mu-thread')?.shadowRoot;
  const card = document.querySelector('mu-card') ?? thread?.querySelector('mu-card');
  card.shadowRoot.querySelector('[part="toggle"]').click();
}

function readRefusal(folder) {
  if (folder === '01-card') {
    const root = document.querySelector('mu-card')?.shadowRoot;
    const details = root?.querySelector('details');
    return {
      refused: document.querySelector('mu-card')?.dataset.state === 'refused',
      notice: root?.querySelector('[role="status"]')?.innerText,
      label: details?.querySelector('summary')?.innerText,
      detail: details?.open ? details.querySelector('div').innerText : null,
      hasCopy: Boolean(details?.open && details.querySelector('button[aria-label="Copy technical details"]')?.checkVisibility()),
    };
  }
  const [question, reply] = document.querySelector('mu-thread').shadowRoot.querySelector('[part="list"]').children;
  return {
    refused: reply?.dataset.state === 'refused',
    notice: reply?.querySelector('.refused-title')?.innerText,
    detail: reply?.querySelector('.refusal')?.innerText,
    keptQuestion: question?.dataset.state === 'final' && question.querySelector('.text')?.innerText === 'When must I return Tide tables?',
    hasCard: Boolean(reply?.querySelector('mu-card')),
  };
}

function readComponentRefusal(selector, openDetails) {
  const host = document.querySelector(selector);
  const root = selector === '#loan-thread'
    ? host.shadowRoot.querySelector('[part="list"] > li:nth-child(2) .refusal')
    : host.shadowRoot;
  const part = (name) => root?.querySelector(`[part="${name}"]`);
  const details = part('details');
  if (openDetails) details?.querySelector('summary').click();
  return {
    notice: [part('reason')?.innerText, part('next')?.innerText].join('\n'),
    detail: details?.open ? details.querySelector('div').innerText : null,
    copy: Boolean(details?.open && part('copy')?.checkVisibility()),
    replyKept: selector !== '#loan-thread' || root?.closest('li')?.dataset.state === 'final',
  };
}

async function pressRow(session, sessionId, run) {
  const point = await run(`(() => {
    const row = document.querySelector('#register mu-table').shadowRoot.querySelector('tbody tr:nth-child(2)');
    const button = row.querySelector('[part="follow-up"]');
    button.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const box = button.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  })()`);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await session.send('Input.dispatchMouseEvent', { type, button: 'left', clickCount: 1, ...point }, sessionId);
  }
}

function suggestions() {
  return [...document.querySelectorAll('#suggestion-cards mu-card')]
    .map((card) => card.shadowRoot.querySelector('[part="title"]').innerText);
}

function offlineState() {
  const file = document.querySelector('#offline');
  const summary = file.querySelector('mu-action-queue').shadowRoot.querySelector('[part="summary"]').innerText;
  const status = file.querySelector('mu-action-button').shadowRoot.querySelector('[part="status"]').innerText;
  return { summary, status };
}

async function checkNewRefusal(session, sessionId, run, width, spec, step) {
  if (spec.details) {
    const read = (openDetails) => run(`(${readComponentRefusal})(${JSON.stringify(spec.details)}, ${openDetails})`);
    const closed = await read(false);
    await checkControls(session, sessionId, run, width, step);
    const opened = await read(true);
    step('Break it shows the exact refusal and its details',
      closed.detail === null && closed.notice === spec.notice && opened.detail === spec.detail
      && opened.copy && opened.replyKept, { closed, opened });
  } else if (spec.folder === '07-arrange') {
    await run(`document.getElementById('show-suggestions').click()`);
    const error = await run(`document.getElementById('suggestion-result').innerText`);
    const kept = await run(`(${suggestions})()`);
    step('Break it shows the policy refusal and keeps the first card',
      error === spec.notice && kept.join(', ') === 'Return dates', { error, kept });
  } else if (spec.folder === '08-theme') {
    const results = await run(`(${runCheckpoint})()`);
    const marked = await run(`(() => {
      const root = document.querySelector('#checkpoint-result mu-status')?.shadowRoot;
      return ['label', 'text', 'authorship'].map((name) => root?.querySelector('[part="' + name + '"]').innerText).join('\\n');
    })()`);
    step('Break it shows the kit mark for low contrast',
      marked === spec.notice && results[2]?.startsWith('Fail. '), { marked, results });
  } else {
    await run(`document.querySelector('#offline mu-action-button').shadowRoot.querySelector('[part="button"]').click()`);
    const state = () => run(`(${offlineState})()`);
    const waiting = await waitFor(state, ({ summary }) => summary === '1 pending.');
    step('The old request begins in the offline queue',
      waiting.summary === '1 pending.' && waiting.status === 'Pending: Waiting for a connection.', waiting);
    await checkControls(session, sessionId, run, width, step);
    await run(`document.getElementById('connect-fixture').click()`);
    const refused = await waitFor(state, ({ status }) => status.startsWith('Not done'));
    step('Break it shows the exact age refusal and empties the queue',
      refused.status === spec.notice && refused.summary === 'No pending actions.', refused);
  }
  await checkControls(session, sessionId, run, width, step);
}

export async function tutorialChecks(session, sessionId, base, pages) {
  const steps = [];
  const run = (expression) => evaluate(session, sessionId, expression);
  async function show(folder, edit = '') {
    const page = `${prefix}${folder}/index.html${edit}`;
    await open(session, sessionId, base + page);
    const ready = await waitFor(() => run(`
      (document.querySelector('mu-thread')?.state ?? 'ended') === 'ended'
      && (!document.querySelector('mu-table') || ['default', 'refused'].includes(document.querySelector('mu-table').dataset.state))
      && (!document.getElementById('pending-renewals') || document.getElementById('pending-renewals').dataset.state === 'empty')`), Boolean,
    { retries: 100, pause: () => sleep(50) });
    assert.ok(ready, `${page} did not finish`);
    return (step, ok, detail) => steps.push({ page, step, ok: Boolean(ok), detail: JSON.stringify(detail) });
  }

  try {
    for (const width of [1000, 375]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
      const starter = await show('starter');
      const incomplete = await run(`(${runCheckpoint})()`);
      starter(`The starter gives useful failures for step 1 at ${width} px`,
        incomplete.length === 4 && incomplete[0] === 'Pass. The page shows the question.'
        && incomplete[1] === 'Fail. Put a mu-card below the question and give its fill a text title.'
        && incomplete.slice(2).every((line) => line.startsWith('Fail. ')), incomplete);
      await checkControls(session, sessionId, run, width, starter);
      steps.push(...await pageRules(session, sessionId, 'starter'));

      for (const spec of tutorialCases) {
        const solution = await show(spec.folder);
        if (spec.folder === '06-follow-up') {
          const before = await run(`(${runCheckpoint})()`);
          solution('The checkpoint asks for a real press on a row before it can check the message',
            before.length === 2 && before[1] === 'Fail. Select Ask on a row of this page of the register and check again.', before);
          await pressRow(session, sessionId, run);
        }
        const complete = await run(`(${runCheckpoint})()`);
        solution(`The solution passes all checkpoint checks at ${width} px`,
          complete.length === spec.checks && complete.every((line) => line.startsWith('Pass. ')), complete);
        if (Number(spec.folder.slice(0, 2)) >= 3) {
          const again = await run(`(${runCheckpoint})()`);
          const note = await run("document.querySelector('#checkpoint-result > div')?.innerText");
          const changed = spec.folder === '04-receipt' || spec.folder === '09-offline';
          solution('A second check gives the same result and identifies any change it made',
            JSON.stringify(again) === JSON.stringify(complete)
            && (changed ? note?.startsWith('The checkpoint ') && note.includes('Reload') : note === ''), { again, note });
          if (spec.folder === '05-register') {
            const restored = await run(`(() => {
              const root = document.querySelector('#register mu-table').shadowRoot;
              return root.querySelector('[part="view-status"]').innerText;
            })()`);
            solution('The table is back on the first page', restored === 'Rows 1 to 2 of 3. Page 1 of 2.', restored);
          }
          await checkControls(session, sessionId, run, width, solution);
          steps.push(...await pageRules(session, sessionId, spec.folder));
          const source = readPage(spec.folder);
          if (spec.folder === '04-receipt' && width === 1000) {
            const immediate = replaceOnce(source,
              '  return new Promise((resolve) => {\n    deliver = () => resolve(receipts.get(key));\n  });',
              '  return receipts.get(key);');
            pages.set(`${prefix}${spec.folder}/index.html?early`, immediate);
            const early = await show(spec.folder, '?early');
            const earlyResult = await run(`(${runCheckpoint})()`);
            early('The checkpoint fails a renewal that completes without waiting for delivery',
              earlyResult[0]?.startsWith('Fail. ') && earlyResult[1] === 'Pass. The receipt shows Done.', earlyResult);
          }
          pages.set(`${prefix}${spec.folder}/index.html?refusal`, replaceOnce(source, spec.before, spec.after));
          const broken = await show(spec.folder, '?refusal');
          await checkNewRefusal(session, sessionId, run, width, spec, broken);
          steps.push(...await pageRules(session, sessionId, `${spec.folder} refusal`));
          continue;
        }
        const card = await run(`(${readCard})()`);
        const author = spec.folder === '01-card' ? 'Author: Loan helper (agent, loan-helper)' : 'Author: same as the message';
        solution('The example card shows the title, due date and author',
          card.title === 'Tide tables' && card.date === 'Due: 2026-05-06'
          && card.author?.startsWith(author) && card.expanded === 'true', card);
        await checkControls(session, sessionId, run, width, solution);
        steps.push(...await pageRules(session, sessionId, spec.folder));

        await run(`(${toggleCard})()`);
        const collapsed = await run(`(${runCheckpoint})()`);
        const restored = await run(`(${readCard})()`);
        solution('The checkpoint passes and leaves a collapsed card closed',
          collapsed.length === spec.checks && collapsed.every((line) => line.startsWith('Pass. '))
          && restored.expanded === 'false', { collapsed, restored });

        const source = readPage(spec.folder);
        if (spec.folder === '01-card' && width === 1000) {
          pages.set(`${prefix}${spec.folder}/index.html?title`, replaceOnce(source, spec.before, "    title: 'River maps',\n"));
          await show(spec.folder, '?title');
          const changed = await run(`(${readCard})()`);
          const results = await run(`(${runCheckpoint})()`);
          solution('The checkpoint accepts a different title',
            changed.title === 'River maps' && results.length === spec.checks && results.every((line) => line.startsWith('Pass. ')), results);
        }

        pages.set(`${prefix}${spec.folder}/index.html?refusal`, replaceOnce(source, spec.before, spec.after));
        const broken = await show(spec.folder, '?refusal');
        const readBroken = () => run(`(${readRefusal})(${JSON.stringify(spec.folder)})`);
        let refusal = await readBroken();
        await checkControls(session, sessionId, run, width, broken);
        if (spec.folder === '01-card') {
          broken('The refusal has closed Technical details', refusal.label === 'Technical details' && refusal.detail === null, refusal);
          await run(`document.querySelector('mu-card').shadowRoot.querySelector('summary').click()`);
          refusal = await readBroken();
          broken('The open details have a copy control', refusal.hasCopy, refusal);
          await checkControls(session, sessionId, run, width, broken);
        } else {
          broken('The question remains and the refused reply has no card', refusal.keptQuestion && !refusal.hasCard, refusal);
        }
        broken(`Break it shows the exact refusal at ${width} px`,
          refusal.refused && refusal.notice === spec.notice && refusal.detail === spec.detail, refusal);
        steps.push(...await pageRules(session, sessionId, `${spec.folder} refusal`));
      }
    }
  } finally {
    await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
  }
  return steps;
}

async function onlinePages(work) {
  const resources = new Map();
  const requests = [];
  const cdn = createServer((request, response) => {
    requests.push(request.url);
    if (!resources.has(request.url)) return response.writeHead(404).end();
    return response.writeHead(200, {
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
      'content-type': request.url.endsWith('.css') ? 'text/css' : 'text/javascript',
    }).end(resources.get(request.url));
  });
  try {
    await new Promise((ready, fail) => {
      cdn.once('error', fail);
      cdn.listen(0, '127.0.0.1', ready);
    });
    const origin = `http://127.0.0.1:${cdn.address().port}`;
    const out = join(work, 'assets');
    const built = spawnSync(process.env.PYTHON || 'python3', ['-B', '-c', `
import json
from pathlib import Path
import sys
sys.path.insert(0, 'tools')
import bundle

root = bundle.build.ROOT
files = bundle.assets(root)
bundle.write_assets(Path(sys.argv[1]), files)
checkpoint = (root / bundle.TUTORIAL_CHECKPOINT).read_bytes()
starter = (root / bundle.TUTORIAL_STARTER).read_text(encoding='utf-8')
solution = (root / 'examples/tutorial/01-card/index.html').read_text(encoding='utf-8')
checked = sys.argv[2] + '/checked'
changed = sys.argv[2] + '/changed'
print(json.dumps({
    'starter': bundle.tutorial_page(checked, files, starter, checkpoint),
    'solution': bundle.tutorial_page(checked, files, solution, checkpoint),
    'changed': bundle.tutorial_page(changed, files, solution, checkpoint),
}))
`, out, origin], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(built.status, 0, built.error?.message || built.stderr);
    const pages = JSON.parse(built.stdout);
    const checkpoint = readFileSync(new URL('checkpoint.js', tutorial));
    const checkpointPath = '/examples/tutorial/checkpoint.js';
    const changedPath = '/changed' + checkpointPath;
    resources.set('/checked' + checkpointPath, checkpoint);
    resources.set(changedPath, Buffer.concat([checkpoint,
      Buffer.from("\ndocument.documentElement.dataset.changedCheckpoint = 'ran';\n")]));
    for (const name of ['mugham.js', 'mugham.css']) {
      const data = readFileSync(join(out, name));
      for (const mode of ['checked', 'changed']) resources.set(`/${mode}/dist/${name}`, data);
    }
    const localFile = join(work, 'loan-desk.html');
    writeFileSync(localFile, pages.solution);
    return { cdn, requests, pages, fileURL: pathToFileURL(localFile).href, changedPath, changedURL: origin + changedPath };
  } catch (error) {
    cdn.closeAllConnections();
    cdn.close();
    throw error;
  }
}

async function checkOnline(session, sessionId, base, online, pages) {
  const steps = [];
  const run = (expression) => evaluate(session, sessionId, expression);
  const step = (page, name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  for (const mode of ['starter', 'solution', 'changed']) pages.set(`/online-${mode}.html`, online.pages[mode]);

  const starter = base + '/online-starter.html';
  await open(session, sessionId, starter);
  const incomplete = await run(`(${runCheckpoint})()`);
  step(starter, 'The generated online starter opens and runs its checkpoint',
    incomplete[0] === 'Pass. The page shows the question.' && incomplete[1]?.startsWith('Fail. Put a mu-card'), incomplete);

  for (const url of [base + '/online-solution.html', online.fileURL]) {
    await open(session, sessionId, url);
    const result = await run(`(${runCheckpoint})()`);
    const styles = await run(`getComputedStyle(document.body).margin === '0px'
      && Boolean(getComputedStyle(document.body).getPropertyValue('--mu-color-focus').trim())`);
    step(url, 'The generated page runs the step 1 code and the checked stylesheet and checkpoint',
      styles && result.length === 4 && result.every((line) => line.startsWith('Pass. ')), { styles, result });
  }

  const changed = base + '/online-changed.html';
  await open(session, sessionId, changed);
  const result = await run(`(${runCheckpoint})()`);
  const ran = await run(`document.documentElement.dataset.changedCheckpoint === 'ran'`);
  const requested = online.requests.includes(online.changedPath);
  step(changed, 'The browser requests the changed checkpoint and refuses to run it',
    requested && !ran && result.length === 0, { requested, ran, result });
  return steps;
}

async function main() {
  const work = mkdtempSync(join(tmpdir(), 'mugham-tutorial-'));
  let chrome;
  let server;
  let online;
  let steps = [];
  const problems = [];
  try {
    server = await serve();
    // Serve the edited and generated pages without writing them to the checkout.
    const pages = new Map();
    const [serveFile] = server.listeners('request');
    server.off('request', serveFile);
    server.on('request', (request, response) => {
      if (!pages.has(request.url)) return serveFile(request, response);
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(pages.get(request.url));
    });
    online = await onlinePages(work);
    const started = await startChrome(join(work, 'profile'));
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') {
        const { exceptionDetails } = message.params;
        problems.push(exceptionDetails.exception?.description ?? exceptionDetails.text);
      }
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        const { text, url } = message.params.entry;
        if (!((url === online.changedURL || text.includes(online.changedURL)) && /integrity|digest/i.test(text))) problems.push(text);
      }
      if (message.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(message.params.type)) {
        problems.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
      }
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const base = `http://127.0.0.1:${server.address().port}`;
    steps = await tutorialChecks(session, sessionId, base, pages);
    steps.push(...await checkOnline(session, sessionId, base, online, pages));
  } catch (error) {
    problems.push(String(error.stack ?? error));
  } finally {
    if (chrome) chrome.kill();
    for (const active of [server, online?.cdn]) {
      active?.closeAllConnections();
      active?.close();
    }
    await sleep(200);
    rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  }
  steps.push(...problems.map((detail) => ({ step: 'No browser error', ok: false, detail })));
  const passed = steps.length > 0 && steps.every(({ ok }) => ok);
  process.stdout.write(JSON.stringify({ passed, steps }, null, 2) + '\n', () => process.exit(passed ? 0 : 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
