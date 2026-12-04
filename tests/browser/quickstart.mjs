#!/usr/bin/env node
// The browser check of the README quickstart, from issue #111. It starts the file server that the
// quickstart names, tools/serve.py, and opens each page of examples/ in headless Chrome.
// Expected results: the README names the command. The server prints the URL of the index page. On each
// page, each request for a file of src/, catalog/ or examples/ gets its file. A dropped connection, a
// status other than 200 or a request with no end fails the check.
// Issue #288: the same server mounts each fixture API below /api/. On each page that needs an API, the page asks
// the API, and each API request gets an answer with no connection error and no error status. A stream of events
// can stay open. Then the check opens each step of the guided tour, examples/tour/, and its live example.
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, evaluate, newPage, open, pythonServer, sleep, startChrome } from '../../tools/browser_check.mjs';

const COMMAND = 'python3 tools/serve.py';
const SERVED = ['/src/', '/catalog/', '/examples/'];
// A page is complete when no request is open and no network event came for this time.
const QUIET = 300;
const LIMIT = 15000;
const LIST = JSON.parse(readFileSync(join(ROOT, 'examples', 'examples.json'), 'utf8'));
const TOUR = JSON.parse(readFileSync(join(ROOT, 'examples', 'tour', 'tour.json'), 'utf8'));
// The file of each example page that needs a fixture API, as a path from the repository root.
const NEEDS = new Set(LIST.groups.flatMap((group) => group.examples).filter((example) => example.needs)
  .map((example) => 'examples/' + example.path + (example.path.endsWith('/') ? 'index.html' : '')));
const STEP = `(() => {
  const frame = document.querySelector('iframe.tour-live');
  let live = null;
  try {
    const doc = frame.contentDocument;
    live = { path: doc.location.pathname, ready: doc.readyState, main: Boolean(doc.querySelector('body > :is(main, mu-app-shell)')) };
  } catch (error) {
    live = { error: String(error) };
  }
  return { title: document.getElementById('step-title')?.textContent, current: document.querySelector('[aria-current="step"]')?.textContent,
    fill: document.querySelector('.tour-fill code')?.textContent.length ?? 0, links: document.querySelectorAll('.tour-links a').length, live };
})()`;

// Each HTML page below a folder, as a path from the repository root.
function pages(folder) {
  return readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    return entry.isDirectory() ? pages(path) : entry.name.endsWith('.html') ? [path] : [];
  }).sort();
}

// Opens a page and gives each request of the page, with its status or its error. If the caller gives `until`, the
// quiet time counts only after until(requests) is true. A page can do work with no network event before its first
// API call: for example, the queue page waits until its service worker caches its files, and those requests are
// not events of the page session.
async function load(session, sessionId, url, until = () => true) {
  const requests = new Map();
  let last = Date.now();
  const listener = (message) => {
    if (message.sessionId !== sessionId || !message.method.startsWith('Network.')) return;
    last = Date.now();
    const { requestId } = message.params;
    if (message.method === 'Network.requestWillBeSent') requests.set(requestId, { url: message.params.request.url, open: true });
    const request = requests.get(requestId);
    if (!request) return;
    if (message.method === 'Network.responseReceived') Object.assign(request, { status: message.params.response.status, type: message.params.response.mimeType });
    if (message.method === 'Network.loadingFinished') request.open = false;
    if (message.method === 'Network.loadingFailed') Object.assign(request, { open: false, error: message.params.errorText });
  };
  session.listeners.push(listener);
  try {
    await open(session, sessionId, url);
    const start = Date.now();
    while (Date.now() - start < LIMIT) {
      const values = [...requests.values()];
      if (Date.now() - last > QUIET && !values.some((request) => request.open) && until(values)) break;
      await sleep(50);
    }
  } finally {
    session.listeners = session.listeners.filter((item) => item !== listener);
  }
  return [...requests.values()];
}

async function main() {
  const steps = [];
  const step = (page, name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  let api;
  try {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
    step('README.md', 'the quickstart names the server command', readme.includes('```sh\n' + COMMAND + '\n```') && !readme.includes('http.server'), COMMAND);

    api = await pythonServer('serve.py', ['--port', '0']);
    const origin = new URL(api.url).origin;
    const file = (url) => url.startsWith(origin + '/') && SERVED.some((folder) => new URL(url).pathname.startsWith(folder));
    const apiCall = (url) => url.startsWith(origin + '/api/');
    // An API request fails with a connection error or an error status. A stream that is open after the time limit
    // has its status, so it does not fail. The page closes a stream of events at its end event, and the browser
    // then gives ERR_ABORTED for a stream that got the status 200. That close is not a connection error.
    const closed = (request) => request.error === 'net::ERR_ABORTED' && request.status === 200 && request.type === 'text/event-stream';
    const apiFailed = (requests) => requests.filter((request) => (request.error && !closed(request)) || !request.status || request.status >= 400)
      .map((request) => `${new URL(request.url).pathname}: ${request.error || request.status || 'no answer'}`);
    const list = pages('examples');
    step('tools/serve.py', 'the server prints the URL of the index page', new URL(api.url).pathname === '/examples/' && list.includes('examples/index.html'), api.url);

    const started = await startChrome(profile);
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    for (const method of ['Page.enable', 'Runtime.enable', 'Network.enable']) await session.send(method, {}, sessionId);
    // Each page asks for each file again, as on a first visit.
    await session.send('Network.setCacheDisabled', { cacheDisabled: true }, sessionId);
    let total = 0;
    for (const page of list) {
      const asks = (requests) => requests.some((request) => apiCall(request.url));
      const requests = await load(session, sessionId, `${origin}/${page}`, NEEDS.has(page) ? asks : undefined);
      const files = requests.filter((request) => file(request.url));
      if (NEEDS.has(page)) {
        const calls = requests.filter((request) => apiCall(request.url));
        step(page, 'the page reaches its fixture API on the same origin', calls.length > 0 && apiFailed(calls).length === 0,
          { requests: calls.length, failed: apiFailed(calls) });
      }
      // A request that is open after the time limit did not get its file.
      const failed = files.filter((request) => request.open || request.error || request.status !== 200)
        .map((request) => `${new URL(request.url).pathname}: ${request.open ? 'no end' : request.error || request.status || 'no answer'}`);
      total += files.length;
      step(page, 'each file request gets its file', files.length > 0 && failed.length === 0, { requests: files.length, failed });
    }
    step('examples/', 'the pages ask for files', list.length > 0 && total > list.length, { pages: list.length, requests: total });
    step('examples/', 'each page with a fixture API is a page of the list', [...NEEDS].every((page) => list.includes(page)), [...NEEDS]);

    // Each step of the tour shows its title, its live example, its fill and its links.
    for (const [position, item] of TOUR.steps.entries()) {
      const where = `examples/tour/?step=${item.id}`;
      const requests = await load(session, sessionId, `${origin}/examples/tour/?step=${encodeURIComponent(item.id)}`);
      const shown = await evaluate(session, sessionId, STEP);
      const path = '/examples/' + item.page;
      const failed = [...requests.filter((request) => file(request.url) && (request.open || request.error || request.status !== 200))
        .map((request) => `${new URL(request.url).pathname}: ${request.open ? 'no end' : request.error || request.status || 'no answer'}`),
      ...apiFailed(requests.filter((request) => apiCall(request.url)))];
      step(where, `step ${position + 1} shows its live example`, shown.title === item.title && shown.current === item.title
        && shown.live.path === path && shown.live.ready === 'complete' && shown.live.main && shown.fill > 0 && shown.links === 3 && failed.length === 0, { shown, failed });
    }
  } catch (error) {
    step('quickstart', 'the check runs', false, String(error.message || error));
  } finally {
    if (chrome) chrome.kill();
    if (api) api.server.kill();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  const report = { passed: steps.every((item) => item.ok), check: 'the README quickstart server', steps };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
}

main();
