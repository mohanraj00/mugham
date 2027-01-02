// The page part of a controlled reload after an update of the application files.
// docs/contracts/offline-queue.md, "The update helper", is the contract. src/offline/worker.js answers the messages.
import { isActive } from './queue.js';

const VERSION_TIME = 1000;
const CONTROL_TIME = 10000;
const result = (reason) => Object.freeze({ ok: reason === '', reason });

// The version of a waiting worker, or an empty text if the worker does not answer.
function versionOf(worker) {
  return new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    const end = (value) => {
      clearTimeout(timer);
      port1.close();
      done(typeof value === 'string' ? value : '');
    };
    const timer = setTimeout(end, VERSION_TIME);
    port1.addEventListener('message', ({ data }) => end(data?.version));
    port1.start();
    worker.postMessage({ type: 'mugham-version' }, [port2]);
  });
}

// Runs the guard of the contract. Gives the reason to refuse, or an empty text.
async function refusal(check) {
  if (isActive()) return 'active';
  try {
    if (check !== undefined && await check() !== true) return 'check';
  } catch {
    return 'check';
  }
  // A queue can start a try while the check runs.
  return isActive() ? 'active' : '';
}

export function watchUpdate(registration, { onState, reload = () => globalThis.location.reload(), container = globalThis.navigator?.serviceWorker } = {}) {
  if (typeof registration?.addEventListener !== 'function') throw new TypeError('registration: the registration of a service worker is necessary');
  if (typeof onState !== 'function') throw new TypeError('onState: a function is necessary');
  if (typeof reload !== 'function') throw new TypeError('reload: a function');
  if (typeof container?.addEventListener !== 'function') throw new TypeError('container: the page has no service workers');

  const ending = new AbortController();
  const { signal } = ending;
  const versions = new Map();
  let now = { state: 'none', version: '', reason: '' };
  // The worker that this page knows as its own. A page with no earlier worker has no update at its first one.
  let current = container.controller ?? registration.active ?? null;
  // True after a new worker took control. The page still has the old files.
  let outdated = false;
  // The worker of the last report.
  let found = null;
  let running = false;
  // Ends the wait of apply() for the control of the new worker.
  let settle = null;

  const set = (state, version, reason = '') => {
    if (signal.aborted) return;
    now = { state, version, reason };
    onState(Object.freeze({ ...now }));
  };
  const askVersion = (worker) => {
    if (!versions.has(worker)) versions.set(worker, versionOf(worker));
    return versions.get(worker);
  };

  // Reports a waiting worker one time. While apply() runs, its result comes first, and then it calls this again.
  const look = async () => {
    const worker = registration.waiting;
    if (running || !worker || worker === found || !current) return;
    found = worker;
    const version = await askVersion(worker);
    if (!running && worker === registration.waiting) set('waiting', version);
  };

  const follow = (worker) => worker?.addEventListener('statechange', () => {
    if (worker.state === 'installed') look();
  }, { signal });

  registration.addEventListener('updatefound', () => follow(registration.installing), { signal });
  container.addEventListener('controllerchange', async () => {
    const worker = container.controller;
    if (!worker || worker === current) return;
    const first = current === null;
    current = worker;
    if (first) return;
    outdated = true;
    if (settle) settle('');
    else if (!running) {
      const version = await askVersion(worker);
      if (!running && worker === current) set('replaced', version);
    }
  }, { signal });
  follow(registration.installing);
  look();

  // Asks a waiting worker to take control. Gives an empty text after it did, or the reason of the end of the wait.
  const activate = (worker) => new Promise((done) => {
    const wait = new AbortController();
    const timer = setTimeout(() => settle('timeout'), CONTROL_TIME);
    settle = (reason) => {
      clearTimeout(timer);
      wait.abort();
      settle = null;
      done(reason);
    };
    worker.addEventListener('statechange', () => { if (worker.state === 'redundant') settle?.('superseded'); }, { signal: wait.signal });
    worker.postMessage({ type: 'mugham-activate' });
  });

  // Gives an empty text after the reload, or the reason to refuse.
  async function update(check) {
    const worker = registration.waiting;
    if (!worker && !outdated) return 'none';
    const refused = await refusal(check);
    if (refused) return refused;
    if (worker) {
      found = worker;
      const version = await askVersion(worker);
      if (signal.aborted) return 'closed';
      // A newer worker can replace this one while the check runs or while the helper waits for the version.
      if (worker.state === 'redundant') return 'superseded';
      set('applying', version);
      // A different tab can apply the update while the check runs.
      const failed = worker === current ? '' : await activate(worker);
      if (failed) return failed;
      const late = await refusal(check);
      if (late) return late;
    }
    if (signal.aborted) return 'closed';
    reload();
    return '';
  }

  return Object.freeze({
    get state() { return now.state; },
    get version() { return now.version; },
    get reason() { return now.reason; },
    async apply({ check } = {}) {
      if (check !== undefined && typeof check !== 'function') throw new TypeError('check: a function');
      if (signal.aborted) return result('closed');
      if (running) return result('applying');
      running = true;
      let reason;
      try {
        reason = await update(check);
      } finally {
        running = false;
      }
      if (reason && reason !== 'none' && reason !== 'closed') {
        // After the new worker took control, the page waits only for its reload, if no newer worker waits.
        const worker = registration.waiting ?? (outdated ? current : found);
        set('refused', worker ? await askVersion(worker) : '', reason);
      }
      look();
      return result(reason);
    },
    close() {
      ending.abort();
      settle?.('closed');
    },
  });
}
