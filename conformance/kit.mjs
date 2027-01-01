// The driver of a kit for conformance/run.py. It reads one request on each input line and writes one answer line.
// conformance/README.md gives the format. The first argument is the folder of the kit.
import { lstatSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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
const { memoryStore, openQueue } = await load('src/offline/queue.js');

// A kit before release 1.2.0 has no arrange level, and a kit before release 1.3.0 has no compose level. Run such a
// kit with --since. If the module is there but does not load, also as a broken link, the error stops the driver.
const loadLater = (path) => bundled || lstatSync(new URL(path, kit), { throwIfNoEntry: false }) ? load(path) : {};
const { arrangeDiagnostics, arrangeErrors } = await loadLater('src/render/arrange.js');
const { composeDiagnostics } = await loadLater('src/render/compose.js');

// A kit before release 1.6.0 has no digest of its catalog.
const { catalogDigest, digestOf } = await loadLater('src/render/digest.js');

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

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line.trim()) continue;
  const item = JSON.parse(line);
  if (!Object.hasOwn(ANSWERS, item.kind)) throw new Error(`the driver does not know the kind ${item.kind}`);
  process.stdout.write(JSON.stringify({ id: item.id, ...await ANSWERS[item.kind](item) }) + '\n');
}
