#!/usr/bin/env node
// The offline queue on a phone, from issue #205. The check opens examples/cards/queue.html against its fixture API,
// tools/queue_server.py, at 375 CSS px with mobile emulation: touch, a coarse pointer and a device scale factor of 2.
// Expected results:
// - The service worker controls the page. An offline reload loads the page from the service worker.
// - An action made offline with a tap shows as pending with a cancel, never as done, and the API gets no request.
// - After the device reconnects, the queued action goes to the API one time, and the page shows it as done.
// - At 375 px, the page has no horizontal scroll, and each control of the queue view is 44 by 44 CSS px or more.
// - The check runs in 60 s or less. If no step comes in 20 minutes, the check fails with a clear message.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, newPage, open, pythonServer, sleep, stallWatch, startChrome } from '../../tools/browser_check.mjs';
import { READ, plannedErrors } from './queue.js';

export const PAGE = 'examples/cards/queue.html';
export const PHONE = { width: 375, height: 812, deviceScaleFactor: 2, mobile: true };
export const TOUCH_TARGET = 44;
export const TIME_LIMIT_MS = 60000;
const PENDING_ROW = 'Reserve Ladder|Pending: Waiting for a connection.|Cancel';

// The layout at the phone width: the scroll width, a try to scroll to the right, the device, and the size of each
// control of the queue view. The cancel of a queued action on its card is also a control of the queue.
const LAYOUT = `(() => {
  const root = document.scrollingElement;
  scrollTo(400, scrollY);
  const scrolled = scrollX;
  scrollTo(0, scrollY);
  const size = (where) => (node) => {
    const box = node.getBoundingClientRect();
    return { where, name: node.textContent.trim(), width: box.width, height: box.height };
  };
  const queue = document.querySelector('#main mu-action-queue')?.shadowRoot;
  const cards = [...document.querySelectorAll('#main mu-card mu-action-button')].map((button) => button.shadowRoot);
  return { width: innerWidth, clientWidth: root.clientWidth, scrollWidth: root.scrollWidth, scrolled, scale: devicePixelRatio,
    coarse: matchMedia('(pointer: coarse)').matches, touch: navigator.maxTouchPoints,
    targets: [...(queue?.querySelectorAll('button') ?? [])].map(size('queue view'))
      .concat(cards.flatMap((root) => [...root.querySelectorAll('[part="exit"] button')].map(size('card')))) };
})()`;

// The center of the action button of a card, in the viewport, after the page scrolls it into view.
const CENTER = (name) => `(() => {
  const card = [...document.querySelectorAll('#main mu-card')].find((item) => item.fill.data.title === ${JSON.stringify(name)});
  const button = card.querySelector('mu-action-button').shadowRoot.querySelector('[part="button"]');
  button.scrollIntoView({ block: 'center' });
  const box = button.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
})()`;

const noHorizontalScroll = (layout) => layout && layout.scrollWidth <= layout.clientWidth && layout.scrolled === 0;
const queuedOnly = (state) => state.tools.Ladder?.state === 'pending' && state.tools.Ladder.wait === 'queued'
  && state.tools.Ladder.exits.join(',') === 'Cancel' && state.summary === '1 pending.' && state.rows.join(';') === PENDING_ROW
  && !JSON.stringify(state).includes('Done');

// The steps of the check, from the facts that the flow found. The unit tests give this function changed facts.
export function phoneSteps(found) {
  const step = (name, ok, detail) => ({ page: PAGE, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const { device, online, reload, pending, offlineLog, done, log, layouts, errors, ms } = found;
  const ladder = log.requests.filter((item) => item.tool_id === 'T-01');
  const targets = layouts.flatMap((layout) => layout.targets);
  const small = targets.filter((target) => target.width < TOUCH_TARGET - 0.01 || target.height < TOUCH_TARGET - 0.01);
  return [
    step('the page runs at 375 CSS px with touch, a coarse pointer and a device scale factor of 2', device.width === PHONE.width
      && device.scale === PHONE.deviceScaleFactor && device.coarse && device.touch > 0, device),
    step('online: the service worker controls the page', online.worker === 'ready' && online.controlled, [online.worker, online.controlled]),
    step('offline reload: the page loads from the service worker', reload.document?.fromServiceWorker === true && reload.state.controlled
      && reload.state.online === false && reload.state.ready === 'ready' && reload.state.heading === 'Tool library', [reload.document, reload.state]),
    step('offline tap: the action shows as pending with a cancel, never as done', pending.online === false && queuedOnly(pending), pending),
    step('offline tap: the API got no request', offlineLog.requests.length === 0 && offlineLog.applied.length === 0, offlineLog),
    step('reconnect: the queued action goes to the API one time', log.requests.length === 1 && ladder.length === 1
      && log.applied.length === 1 && log.applied[0] === ladder[0].key, log),
    step('reconnect: the page shows the action as done', done.online === true && done.summary === 'No pending actions.' && done.rows.length === 0
      && done.tools.Ladder?.status === 'Reserved' && done.tools.Ladder.state === 'done' && done.tools.Ladder.text.startsWith('Done:'), done),
    step('at 375 px, the page has no horizontal scroll', layouts.length === 2 && layouts.every(noHorizontalScroll),
      layouts.map(({ width, clientWidth, scrollWidth, scrolled }) => ({ width, clientWidth, scrollWidth, scrolled }))),
    step(`each control of the queue view has a touch target of ${TOUCH_TARGET} by ${TOUCH_TARGET} CSS px or more`,
      targets.some((target) => target.where === 'queue view') && small.length === 0, small.length ? small : targets),
    step('the flow makes only the planned network errors', errors.length === 0, errors),
    step(`the check runs in ${TIME_LIMIT_MS / 1000} s or less`, ms <= TIME_LIMIT_MS, { ms }),
  ];
}

async function main() {
  const start = Date.now();
  const report = { page: PAGE, steps: [], errors: [] };
  const problems = [];
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  let starting = null;
  let api;
  const close = () => {
    chrome?.kill();
    api?.kill();
  };
  const finish = () => {
    report.passed = report.errors.length === 0 && report.steps.length > 0 && report.steps.every((item) => item.ok);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
  };
  const watch = stallWatch(async (message) => {
    report.errors.push(`stall: ${message}`);
    close();
    // If Chrome is still in its start, wait for it, with the start limit of Chrome, and stop it.
    if (!chrome && starting) await Promise.race([starting.then((item) => item.chrome.kill(), () => {}), sleep(12000)]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    finish();
  }, { limit: Number(process.env.MUGHAM_STALL_MS) || undefined });
  try {
    watch.beat('start the fixture API and Chrome');
    const server = await pythonServer('queue_server.py', ['--port', '0']);
    api = server.server;
    const base = server.url.slice(0, server.url.indexOf('/examples/'));
    starting = startChrome(profile);
    const started = await starting;
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    let document = null;
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
      if (message.method === 'Network.responseReceived' && message.params.type === 'Document') {
        document = { url: message.params.response.url, fromServiceWorker: Boolean(message.params.response.fromServiceWorker) };
      }
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setDeviceMetricsOverride', PHONE, sessionId);
    await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, sessionId);

    const call = async (path, body) => (await fetch(`${base}/api${path}`, body === undefined ? undefined
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
    const offline = (value) => session.send('Network.emulateNetworkConditions',
      { offline: value, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, sessionId);
    const until = async (test) => {
      let value = await evaluate(session, sessionId, READ);
      for (let i = 0; i < 100 && !test(value); i += 1) {
        await sleep(50);
        value = await evaluate(session, sessionId, READ);
      }
      return value;
    };
    const tap = async (name) => {
      const { x, y } = await evaluate(session, sessionId, CENTER(name));
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }, sessionId);
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }, sessionId);
    };
    const found = { layouts: [] };

    watch.beat(`open ${PAGE} at ${PHONE.width} px`);
    await open(session, sessionId, `${base}/${PAGE}`);
    found.online = await until((value) => value.ready === 'ready' && value.worker === 'ready' && value.controlled && value.source === 'Ready');
    found.device = await evaluate(session, sessionId, LAYOUT);

    // The service stops, and the device goes offline. The reload must come from the service worker.
    watch.beat('go offline and reload the page');
    await call('/control', { service: 'down' });
    await offline(true);
    document = null;
    await open(session, sessionId, `${base}/${PAGE}`);
    found.reload = { state: await until((value) => value.ready === 'ready' && Object.keys(value.tools).length === 4) };
    found.reload.document = document;

    watch.beat('tap Reserve Ladder offline');
    await tap('Ladder');
    found.pending = await until((value) => value.rows.length === 1);
    found.layouts.push(await evaluate(session, sessionId, LAYOUT));
    // The fixture API drops each request while the service is down. It reads its log after the service is up again,
    // while the device is still offline.
    await call('/control', { service: 'up' });
    found.offlineLog = await call('/log');

    watch.beat('reconnect');
    await offline(false);
    found.done = await until((value) => value.rows.length === 0 && value.tools.Ladder?.state === 'done' && value.source === 'Ready');
    found.layouts.push(await evaluate(session, sessionId, LAYOUT));
    // Wait a short time, so that a second send of the action can come to the API before the check reads its log.
    await sleep(300);
    found.log = await call('/log');
    found.errors = plannedErrors(problems, 0);
    found.ms = Date.now() - start;
    report.steps = phoneSteps(found);
    watch.beat('done');
  } catch (error) {
    report.errors.push(String(error.message || error));
  } finally {
    watch.stop();
    close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  report.ms = Date.now() - start;
  finish();
}

// Run the check only when Node runs this file. The unit tests import phoneSteps.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
