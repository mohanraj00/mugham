// The page of the update helper checks. tests/browser/update.js drives it and reads window.muUpdate.
import { memoryStore, openQueue } from '../../../src/offline/queue.js';
import { watchUpdate } from '../../../src/offline/update.js';

const loads = Number(sessionStorage.getItem('loads') ?? 0) + 1;
sessionStorage.setItem('loads', loads);
const reports = [];
const results = [];
let update = null;
const register = async (version) => {
  const registration = await navigator.serviceWorker.register(`worker.js?version=${version}`);
  update ??= watchUpdate(registration, { onState: ({ state, version: found, reason }) => reports.push([state, found, reason].join()) });
};
const earlier = await navigator.serviceWorker.getRegistration();
if (earlier) await register(new URL((earlier.waiting ?? earlier.active).scriptURL).searchParams.get('version'));

let release = null;
const queue = await openQueue({ principal: 'person-ana', store: memoryStore(), locks: null, online: () => true,
  send: () => new Promise((done) => { release = done; }) });

window.muUpdate = {
  register,
  apply: (options) => { update.apply(options).then((result) => results.push(result)); return true; },
  // An action of a queue that stays in its try until the end.
  send: () => { queue.perform({ id: 'try-1', key: crypto.randomUUID(), tool: 'shop.order', arguments: { item: 'kite' } }); return true; },
  end: () => { release({ ok: true }); return true; },
  read: () => ({ loads, reports: [...reports], results: [...results], sending: queue.entries.some((entry) => entry.state === 'sent'),
    worker: navigator.serviceWorker.controller && new URL(navigator.serviceWorker.controller.scriptURL).searchParams.get('version') }),
};
