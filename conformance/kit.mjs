// The driver of a kit for conformance/run.py. It reads one request on each input line and writes one answer line.
// conformance/README.md gives the format. The first argument is the folder of the kit.
import { spawn } from 'node:child_process';
import { lstatSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { modelSteps, trace } from './action.js';

if (process.argv.length < 3 || process.argv.length > 4) {
  console.error('usage: node kit.mjs path/to/kit [path/to/test-bundle.mjs]');
  process.exit(2);
}
const kit = pathToFileURL(resolve(process.argv[2]) + '/');
let bundled;
if (process.argv[3]) {
  // The cases use the validators and queue. They do not render elements or apply styles.
  globalThis.HTMLElement ??= class HTMLElement {};
  globalThis.CSSStyleSheet ??= class CSSStyleSheet { replaceSync() {} };
  bundled = await import(pathToFileURL(resolve(process.argv[3])).href);
}
const load = async (path) => bundled ?? import(new URL(path, kit).href);
const { contractDiagnostics, contractErrors, fillDiagnostics, fillErrors } = await load('src/render/validate.js');
const { resolveContract, resolveContractDiagnostics } = await load('src/render/resolve.js');
const { readEnvelope, readStream } = await load('src/envelope/envelope.js');
const { memoryStore, openQueue, typedEditsError } = await load('src/offline/queue.js');

// A kit before release 1.2.0 has no arrange level, and a kit before release 1.3.0 has no compose level. Run such a
// kit with --since. If the module is there but does not load, also as a broken link, the error stops the driver.
const loadLater = (path) => bundled || lstatSync(new URL(path, kit), { throwIfNoEntry: false }) ? load(path) : {};
const { arrangeDiagnostics, arrangeErrors } = await loadLater('src/render/arrange.js');
const { composeDiagnostics } = await loadLater('src/render/compose.js');

// A kit before release 1.6.0 has no digest of its catalog.
const { catalogDigest, digestOf } = await loadLater('src/render/digest.js');

// A run with --since 1.5.0 or earlier has no case of the kind action, so a bundle for it can omit this class.
const { ActionState } = await loadLater('src/actions/action.js');

// The cases of elements.json need a page. MUGHAM_BROWSER names the browser, and run.py sets it from --browser. The driver
// serves the kit to one page on this computer. The page gets all these cases and posts all their answers.
const TYPES = { '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Action cases</title><script type="module">
import { elementSteps, trace } from '/driver/action.js';
import { define } from '/kit/src/components/index.js';
define();
const answers = [];
for (const item of await (await fetch('/cases')).json()) {
  const node = document.body.appendChild(document.createElement('mu-' + item.fill.component));
  try {
    answers.push({ id: item.id, ...trace(item.events, elementSteps(node, item)) });
  } catch (error) {
    answers.push({ id: item.id, requests: null, states: null, problem: String(error) });
  }
  node.remove();
}
await fetch('/answers', { method: 'POST', body: JSON.stringify(answers) });
</script><body></body></html>`;

async function pageAnswers(items) {
  const roots = { kit: fileURLToPath(kit), driver: fileURLToPath(new URL('.', import.meta.url)) };
  const profile = await mkdtemp(join(tmpdir(), 'mugham-action-'));
  let posted;
  let failed;
  const answers = new Promise((done, fail) => { posted = done; failed = fail; });
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    const reply = (status, type, body) => response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
    if (pathname === '/') return reply(200, 'text/html', PAGE);
    if (pathname === '/cases') return reply(200, TYPES['.json'], JSON.stringify(items));
    if (pathname === '/answers' && request.method === 'POST') {
      const parts = [];
      for await (const part of request) parts.push(part);
      reply(204, 'text/plain');
      try {
        return posted(JSON.parse(Buffer.concat(parts).toString('utf8')));
      } catch (error) {
        return failed(error);
      }
    }
    const [, name, path] = /^\/(kit|driver)\/(.+)$/.exec(decodeURIComponent(pathname)) ?? [];
    const file = name && resolve(roots[name], path);
    const inside = file?.startsWith(resolve(roots[name]) + sep) && TYPES[extname(file)];
    const body = inside ? await readFile(file).catch(() => null) : null;
    return body ? reply(200, TYPES[extname(file)], body) : reply(404, 'text/plain', 'not found');
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  // Chrome does not start its sandbox for the root user.
  const browser = spawn(process.env.MUGHAM_BROWSER, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
    `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
  // The page gives no answer if a module of the kit does not load. Stop before the time limit of run.py, so that the browser also stops.
  const timer = setTimeout(() => failed(new Error('the page gave no answer in 60 seconds')), 60000);
  const ended = new Promise((done) => { browser.once('close', done); browser.once('error', done); });
  ended.then((why) => failed(new Error(`the browser stopped before the page gave its answers: ${why?.message ?? why}`)));
  try {
    return await answers;
  } finally {
    clearTimeout(timer);
    browser.kill();
    await ended;
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const action = (item) => {
  if (item.request) return { accepted: typedEditsError(item.request.edits, item.request.arguments) === '' };
  return trace(item.events, modelSteps(new ActionState(), item.binding));
};

const coded = (issues) => ({
  errors: issues.map(({ message }) => message),
  errorCodes: issues.map(({ code }) => code),
});
const answerFor = (diagnostics, texts, ...args) => diagnostics ? coded(diagnostics(...args)) : { errors: texts(...args) };

// The full form of a contract, and the errors of the short form. With a catalog, a short form with no error
// gives the errors of its full form.
const resolved = (item, checked) => {
  const resolve = resolveContractDiagnostics ?? resolveContract;
  const { contract, errors } = resolve(item.contract);
  if (errors.length) return { resolved: null, ...(resolveContractDiagnostics ? coded(errors) : { errors }) };
  if (checked) return { resolved: contract, ...answerFor(contractDiagnostics, contractErrors, contract, item.catalog) };
  return { resolved: contract, ...(resolveContractDiagnostics ? coded([]) : { errors: [] }) };
};

// The state of the entry that the queue shows for one stored record. The queue has no connection, so it sends
// nothing.
const recordState = async (record) => {
  const store = memoryStore();
  await store.put(record);
  const queue = await openQueue({ send: async () => undefined, principal: record?.principal, store, online: () => false,
    events: new EventTarget(), locks: null });
  const states = queue.entries.map((entry) => entry.state);
  queue.close();
  return { state: states.length === 1 ? states[0] : null };
};

const ANSWERS = {
  action,
  fill: (item) => answerFor(fillDiagnostics, fillErrors, item.fill, item.catalog),
  contract: (item) => answerFor(contractDiagnostics, contractErrors, item.contract, item.catalog),
  short: (item) => resolved(item, true),
  resolve: (item) => resolved(item, false),
  // The reader uses the catalog of the kit.
  envelope: (item) => ({ result: readEnvelope(item.envelope, undefined, item.options) }),
  stream: (item) => ({ result: readStream(item.events) }),
  record: (item) => recordState(item.record),
  arrange: (item) => answerFor(arrangeDiagnostics, arrangeErrors, item.arrange, item.surface, item.catalog),
  // With no contracts, the kit gives the digest of its own catalog.
  catalog: async (item) => ({ digest: item.contracts ? await digestOf(item.contracts) : (await catalogDigest()).catalog }),
  compose: (item) => coded(composeDiagnostics(item.compose, item.surface, item.catalog)),
};

const inPage = [];
const write = (answer) => process.stdout.write(JSON.stringify(answer) + '\n');
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line.trim()) continue;
  const item = JSON.parse(line);
  if (item.kind === 'action' && item.events && item.fill) {
    inPage.push(item);
    continue;
  }
  if (!Object.hasOwn(ANSWERS, item.kind)) throw new Error(`the driver does not know the kind ${item.kind}`);
  write({ id: item.id, ...await ANSWERS[item.kind](item) });
}
for (const { problem, ...answer } of inPage.length ? await pageAnswers(inPage) : []) {
  if (problem) console.error(`${answer.id}: ${problem}`);
  write(answer);
}
