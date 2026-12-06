// The session of a page part (mohanraj00/mugham#314, docs/contracts/session.md).
// The page binds an opaque session value on a root. On a change or a sign-out, the kit discards each late result of
// the old session below that root: stream events and snapshots, source rows, receipts and follow-ups. The kit does
// not read the parts of the value. A page that binds no session works as in release 1.2.0.

const MAX_VALUE = 128;
const KEYS = ['value', 'read'];
const VALUE_ERROR = 'must be a text of 1 to 128 characters';

// The binding of each root: { root, value, read, at, changed }. at is the switch count of the last bind, change or end.
// changed is the switch count of the last change or end, or 0.
const sessions = new WeakMap();
// The count of all binds, changes and ends in this page. A result keeps the count of its start.
let switches = 0;

// The reset functions of each node. The map holds no node alive, and refs holds only weak references.
const resets = new WeakMap();
const refs = new Set();
const gone = new FinalizationRegistry((ref) => refs.delete(ref));

const isObject = (value) => value !== null && (typeof value === 'object' || typeof value === 'function');

function valueErrors(value, path) {
  // A long text fails before the count of its characters.
  if (typeof value !== 'string' || value === '' || value.length > MAX_VALUE * 2 || [...value].length > MAX_VALUE) {
    return [`${path}: ${VALUE_ERROR}`];
  }
  return [];
}

// The nearest binding at or above node, or null. The walk goes up the parents, and from a shadow root to its host,
// as the walk of a bound source does.
export function sessionOf(node) {
  for (let at = node; isObject(at); at = at.parentNode ?? at.host ?? null) {
    const binding = sessions.get(at);
    if (binding) return binding;
  }
  return null;
}

// Bind a session on root. options is { value, read }. read is an optional function that gives the current session
// value of the origin, for example from a record that all tabs share. Gives { errors, session }. If the errors list
// is empty, the session is bound. session.change(next) gives a list of errors. session.end() signs out.
export function bindSession(root, options) {
  const fail = (error) => Object.freeze({ errors: Object.freeze([error]), session: null });
  if (!isObject(root)) return fail('root: must be an object, for example the page element');
  if (sessions.has(root)) return fail('root: a session is already bound on this root');
  if (!isObject(options) || Array.isArray(options)) return fail('options: must be an object');
  const unknown = Object.keys(options).find((key) => !KEYS.includes(key));
  if (unknown !== undefined) return fail(`options: unknown key ${JSON.stringify(unknown.slice(0, 40))}`);
  // Read each field one time.
  const { value, read } = options;
  const [error] = valueErrors(value, 'value');
  if (error) return fail(error);
  if (read !== undefined && typeof read !== 'function') return fail('read: must be a function');
  const binding = { root, value, read: read ?? null, at: ++switches, changed: 0 };
  sessions.set(root, binding);
  const session = Object.freeze({
    get value() {
      return binding.value;
    },
    change(next) {
      const errors = valueErrors(next, 'next');
      if (errors.length) return Object.freeze(errors);
      if (next !== binding.value) switchTo(binding, next);
      return Object.freeze([]);
    },
    end() {
      if (binding.value !== null) switchTo(binding, null);
    },
  });
  return Object.freeze({ errors: Object.freeze([]), session });
}

// Set the new value, then call each reset of a node that this binding governs. A reset that throws does not stop
// the others. The browser reports its error.
function switchTo(binding, next) {
  binding.value = next;
  binding.at = binding.changed = ++switches;
  for (const ref of [...refs]) {
    const node = ref.deref();
    if (!node) {
      refs.delete(ref);
      continue;
    }
    if (sessionOf(node) !== binding) continue;
    for (const reset of [...(resets.get(node) ?? [])]) {
      try {
        reset();
      } catch (error) {
        globalThis.reportError?.(error);
      }
    }
  }
}

// Call reset when the session that governs node changes or ends. Gives a function that removes the reset.
export function onSessionChange(node, reset) {
  let own = resets.get(node);
  if (!own) {
    resets.set(node, own = new Set());
    const ref = new WeakRef(node);
    refs.add(ref);
    gone.register(node, ref);
  }
  own.add(reset);
  return () => own.delete(reset);
}

// The session of a result at its start. Keep it with the call that starts the result.
export function sessionToken(node) {
  const binding = sessionOf(node);
  return Object.freeze({ binding, value: binding?.value ?? null, at: switches });
}

// True if the page reads the same session value in each tab. A read that throws gives false.
function originAgrees(binding) {
  if (!binding.read) return true;
  try {
    return binding.read() === binding.value;
  } catch {
    return false;
  }
}

// True if a result that started with token can show at node. With no session at the start and none now, the result
// shows, as in release 1.2.0. A bind, a change or an end after the start makes the result late, so a missing value
// counts as a different value. A sign-out lets no result show.
export function sessionCurrent(node, token) {
  const now = sessionOf(node);
  if (!now) return token?.binding === null;
  if (!token || (token.binding !== null && token.binding !== now) || now.at > token.at || now.value === null) return false;
  if (token.binding !== null && token.value !== now.value) return false;
  return originAgrees(now);
}

// True if data that the page gave at the switch count at can show at node. A change or an end after that count makes
// it data of an old session. The first bind of a session does not.
export function sessionKeeps(node, at) {
  const now = sessionOf(node);
  return !now || (now.value !== null && now.changed <= at && originAgrees(now));
}

// True if the page can show a result with the session value value at node. With no session at node, each result
// shows. With a session, a missing value or a different value is refused.
export function sessionAccepts(node, value) {
  const now = sessionOf(node);
  if (!now) return true;
  return typeof value === 'string' && now.value !== null && value === now.value && originAgrees(now);
}

// Send one mu-session-discard event with the kind of the discarded result and no data of it. The event goes to
// the session root of node, or to the session root of the start when node left the page.
export function discardResult(node, token, kind) {
  const target = sessionOf(node)?.root ?? token?.binding?.root ?? node;
  if (typeof target?.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
  target.dispatchEvent(new CustomEvent('mu-session-discard', { bubbles: true, composed: true, detail: { kind } }));
}
