// Bounded observer core for #399 (docs/contracts/observation.md).
const CODES = Object.freeze({
  render: Object.freeze(['rendered', 'refused', 'failed']),
  validation: Object.freeze(['valid', 'invalid', 'failed']),
  action: Object.freeze(['pending', 'stalled', 'blocked', 'canceled', 'failed']),
  receipt: Object.freeze(['done', 'refused', 'stale', 'ignored', 'absent']),
  update: Object.freeze(['applied', 'deferred', 'stale', 'refused', 'failed']),
  interaction: Object.freeze(['base', 'proposed', 'changed', 'invalid', 'pending', 'stalled', 'refused', 'stale', 'base-changed', 'canceled', 'blocked']),
});

const MAX_RECORDS = 64;
const MAX_ANCESTORS = 128;
const MAX_DURATION = 60000;
const bindings = new WeakMap();
const observationParents = new WeakMap();
let count = 0;
let delivering = false;

function retire(binding) {
  binding.active = false;
  binding.records = [];
  binding.dispatchChecks = [];
}

// Install the observer on a root. The stop function affects this registration only.
export function observeUI(root, observer) {
  if (!root || typeof root !== 'object' || typeof observer !== 'function') throw new TypeError('observeUI: needs a root and an observer function');
  const old = bindings.get(root);
  if (old) retire(old);
  else count += 1;
  const binding = { observer, active: true, records: [], scheduled: false, dispatchChecks: [], dispatchScheduled: false };
  bindings.set(root, binding);
  return () => {
    if (bindings.get(root) !== binding) return;
    bindings.delete(root);
    retire(binding);
    count -= 1;
  };
}

function observerOf(place) {
  for (let at = place, level = 0; at && level < MAX_ANCESTORS; level += 1, at = at.parentNode ?? at.host ?? observationParents.get(at) ?? null) {
    const binding = bindings.get(at);
    if (binding) return binding;
  }
  return null;
}

// A kit mount can fill its element before it connects. Use its intended place only for this call.
export function withUIObservationParent(place, parent, work) {
  if (count === 0 || !parent || delivering) return work();
  const previous = observationParents.get(place);
  observationParents.set(place, parent);
  try {
    return work();
  } finally {
    if (previous) observationParents.set(place, previous);
    else observationParents.delete(place);
  }
}

function deliver(binding) {
  binding.scheduled = false;
  if (!binding.active || !binding.records.length) return;
  const records = Object.freeze(binding.records);
  binding.records = [];
  delivering = true;
  try {
    const observer = binding.observer;
    const result = observer(records);
    if (result !== undefined && result !== null) Promise.resolve(result).catch(() => {});
  } catch {
    // A callback has no part in the outcome or delivery of the UI operation.
  } finally {
    delivering = false;
  }
}

function add(binding, record) {
  if (!binding.active || delivering || binding.records.length >= MAX_RECORDS) return;
  binding.records.push(Object.freeze(record));
  if (binding.scheduled) return;
  binding.scheduled = true;
  try {
    queueMicrotask(() => deliver(binding));
  } catch {
    binding.scheduled = false;
    binding.records = [];
  }
}

function checkDispatches(binding) {
  binding.dispatchScheduled = false;
  const checks = binding.dispatchChecks;
  binding.dispatchChecks = [];
  if (!binding.active) return;
  for (const { finish, waiting } of checks) {
    if (!binding.active) break;
    try {
      if (waiting()) finish('pending');
    } catch {
      // A failed observation check has no effect on the action.
    }
  }
}

function afterDispatch(binding, finish, waiting) {
  if (!binding.active || delivering || binding.dispatchChecks.length >= MAX_RECORDS) return;
  binding.dispatchChecks.push({ finish, waiting });
  if (binding.dispatchScheduled) return;
  binding.dispatchScheduled = true;
  try {
    queueMicrotask(() => checkDispatches(binding));
  } catch {
    binding.dispatchScheduled = false;
    binding.dispatchChecks = [];
  }
}

// The operation calls the returned function one time, with a closed result code. No callback runs here.
// With no observer, the operation does not read the clock or allocate a record.
export function beginUIObservation(place, phase) {
  if (count === 0 || delivering || typeof phase !== 'string' || !Object.hasOwn(CODES, phase)) return undefined;
  try {
    const binding = observerOf(place);
    if (!binding) return undefined;
    const start = performance.now();
    if (!Number.isFinite(start)) return undefined;
    let finished = false;
    const finish = (code) => {
      if (finished) return;
      finished = true;
      if (!binding.active || !CODES[phase].includes(code)) return;
      try {
        const elapsed = performance.now() - start;
        if (!Number.isFinite(elapsed) || elapsed < 0) return;
        add(binding, { phase, code, duration_ms: Math.min(MAX_DURATION, Math.ceil(elapsed)) });
      } catch {
        // A clock or observation failure cannot alter the operation.
      }
    };
    if (phase === 'action') finish.afterDispatch = (waiting) => afterDispatch(binding, finish, waiting);
    return finish;
  } catch {
    return undefined;
  }
}
