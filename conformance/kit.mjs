// The driver of a kit for conformance/run.py. It reads one request on each input line and writes one answer line.
// conformance/README.md gives the format. The first argument is the folder of the kit.
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.argv.length !== 3) {
  console.error('usage: node kit.mjs path/to/kit');
  process.exit(2);
}
const kit = pathToFileURL(resolve(process.argv[2]) + '/');
const load = (path) => import(new URL(path, kit).href);
const { contractErrors, fillErrors } = await load('src/render/validate.js');
const { resolveContract } = await load('src/render/resolve.js');
const { readEnvelope, readStream } = await load('src/envelope/envelope.js');
const { memoryStore, openQueue } = await load('src/offline/queue.js');
const { arrangeErrors } = await load('src/render/arrange.js');

// The full form of a contract, and the errors of the short form. With a catalog, a short form with no error
// gives the errors of its full form.
const resolved = (item, checked) => {
  const { contract, errors } = resolveContract(item.contract);
  if (errors.length) return { resolved: null, errors };
  return { resolved: contract, errors: checked ? contractErrors(contract, item.catalog) : [] };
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
  fill: (item) => ({ errors: fillErrors(item.fill, item.catalog) }),
  contract: (item) => ({ errors: contractErrors(item.contract, item.catalog) }),
  short: (item) => resolved(item, true),
  resolve: (item) => resolved(item, false),
  // The reader uses the catalog of the kit.
  envelope: (item) => ({ result: readEnvelope(item.envelope, undefined, item.options) }),
  stream: (item) => ({ result: readStream(item.events) }),
  record: (item) => recordState(item.record),
  arrange: (item) => ({ errors: arrangeErrors(item.arrange, item.surface, item.catalog) }),
};

for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line.trim()) continue;
  const item = JSON.parse(line);
  if (!Object.hasOwn(ANSWERS, item.kind)) throw new Error(`the driver does not know the kind ${item.kind}`);
  process.stdout.write(JSON.stringify({ id: item.id, ...await ANSWERS[item.kind](item) }) + '\n');
}
