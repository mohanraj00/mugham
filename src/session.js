// The session of a page part (mohanraj00/mugham#314, docs/contracts/session.md).
// The page binds an opaque session value on a root. On a change or a sign-out, the kit discards each late result of
// the old session below that root: stream events and snapshots, source rows, receipts and follow-ups. The kit does
// not read the parts of the value. A page that binds no session works as in release 1.2.0.

import { beginUIObservation } from './observation.js';

const MAX_VALUE = 128;
const KEYS = ['value', 'read'];
const VALUE_ERROR = 'must be a text of 1 to 128 characters';

// The binding of each root: { root, value, read, at, changed }. at is the switch count of the last bind, change or end.
// changed is the switch count of the last change or end, or 0.
const sessions = new WeakMap();
// The count of all binds, changes and ends in this page. A result keeps the count of its start.
let switches = 0;

// An owner is a node that keeps content of a session or of a person: a thread, a bound source view, a region, a queue
// root, or a kit element with a fill. resets has the { reset, blank } entries of each owner. The
// map holds no node alive, and refs holds only weak references.
const resets = new WeakMap();
const refs = new Set();
const gone = new FinalizationRegistry((ref) => { refs.delete(ref); rowRefs.delete(ref); });
// The session of the content of each owner. An owner keeps it off the page, so a change also clears an owner that the
// kit or the page holds and puts back later.
const last = new WeakMap();
// The switch count of the last clear of each owner. What the page gave it before that count does not show again.
const cleared = new WeakMap();
// The root of the fixed rows that an owner shows, as { root, ref }. It can be above the session of the owner. Its clear clears
// the owner. rowRefs has only these owners, so a clear does not visit each owner of the page.
const rowRoots = new WeakMap();
const rowRefs = new Set();
// Keep root as the root of the fixed rows that host shows. With no root, host shows no fixed rows.
export function showRows(host, root = null) {
  const old = rowRoots.get(host);
  if (old?.root === (root ?? undefined)) return;
  if (old) {
    rowRoots.delete(host);
    rowRefs.delete(old.ref);
    gone.unregister(old.ref);
  }
  if (!root) return;
  const ref = new WeakRef(host);
  rowRoots.set(host, { root, ref });
  rowRefs.add(ref);
  gone.register(host, ref, ref);
}

// The later calls and the errors of a clear while it removes the content of the owners, or null. The browser can send
// change, blur and focusout when a focused control goes. An element must not save or send the text of the old person then.
let work = null;
export const sessionClearing = () => work !== null;

// The key of the element method that clears the text, the files and the action state that a person gave.
export const PERSON = Symbol('mugham person state');

// The key of the session token of the fill of an element. A new render of the same fill keeps it. The element is an owner, so
// sessionHolds tells if the fill still belongs to the first session that governed the element.
export const GIVEN = Symbol('mugham fill session');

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

// The session token of each request or follow-up at its start.
const starts = new WeakMap();

// Send the event with the request or the follow-up of a person from element. waiting tells if the same try still waits
// for its receipt. An event with no such state, for example a follow-up, has no observation.
export function sendAction(element, event, waiting = event.type === 'mu-action'
  ? () => element.action?.isWaitingFor?.(event.detail) : undefined) {
  const observation = waiting ? beginUIObservation(element, 'action') : undefined;
  try {
    starts.set(event.detail, sessionToken(element));
    element.dispatchEvent(event);
  } catch (error) {
    observation?.('failed');
    throw error;
  }
  // A local refusal can run during dispatch or in its microtask. It must not report a pending try.
  observation?.afterDispatch(waiting);
}

// False if the session of a request changed or ended after its start, for example in a listener, or does not agree with read.
export function actionStays(request) {
  const { binding, at } = starts.get(request) ?? {};
  return !binding || (binding.changed <= at && originAgrees(binding));
}

// The nearest binding at the start of an event. A listener can move the element before the event comes to the root.
export function sessionOfEvent(event) {
  const path = event.composedPath?.() ?? [];
  return path.length ? sessions.get(path.find((node) => sessions.has(node))) ?? null : sessionOf(event.target);
}

// The session token of a follow-up event: of its press, or of the place where a component of the page sent it.
export function followUpToken(event) {
  const binding = sessionOfEvent(event);
  return starts.get(event.detail) ?? Object.freeze({ binding, value: binding?.value ?? null, at: switches });
}

// The binding that governs node: the nearest one, or the last one of an owner that has none above it now. A check does
// not give the content of one session to another session. Only adopt and the compare at a connect or a bind do that.
function governs(node) {
  const now = sessionOf(node);
  if (now && resets.has(node) && !last.has(node)) last.set(node, now);
  return now ?? last.get(node) ?? null;
}

// Remove content of another session before an owner takes content of the session above it. True if it cleared the owner.
function adopt(node) {
  if (!resets.has(node) || (node.isConnected === false && !sessionOf(node)) || !moved(node)) return false;
  clear([node]);
  return true;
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
  // Content of a session above root is not content of the new session.
  clear([...refs].map((ref) => ref.deref()).filter((node) => node && sessionOf(node) === binding && moved(node)));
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

// True if a change of binding ends the content of node: the binding is above node now, or it is the last session of
// node. An owner off the page with no known session can have content of any session, so each change ends it.
function ends(binding, node) {
  const now = sessionOf(node);
  return now === binding || last.get(node) === binding || (!now && !last.has(node) && node.isConnected === false);
}

// Record the session that governs an owner now. True if its content is of another session.
function moved(node) {
  const before = last.get(node) ?? null;
  const now = sessionOf(node);
  if (now) last.set(node, now);
  else last.delete(node);
  return before !== null && before !== now;
}

// The callbacks that watchConnect made. A class can come again, for example with a second registry.
const watched = new WeakSet();

// Give the class of a kit element or of a page component before its definition. At each connect, the owners at and above
// the element compare their session before the callback of the class runs, because a page node has no callback. In a
// page that bound no session, the compare does nothing. A class with a fixed callback stays as it is.
export function watchConnect(type) {
  const { connectedCallback } = type.prototype;
  if (connectedCallback && watched.has(connectedCallback)) return type;
  const value = function connected() {
    const owners = [];
    for (let at = switches && this.isConnected ? this : null; isObject(at); at = at.parentNode ?? at.host ?? null) {
      if (resets.has(at) && moved(at)) owners.push(at);
    }
    if (owners.length) clear(owners);
    connectedCallback?.call(this);
  };
  watched.add(value);
  Reflect.defineProperty(type.prototype, 'connectedCallback', { value, writable: true, configurable: true });
  return type;
}

function switchTo(binding, next) {
  binding.value = next;
  binding.at = binding.changed = ++switches;
  clear([...refs].map((ref) => ref.deref()).filter((node) => node && ends(binding, node)));
}

// Clear each owner of the list and, at each level, each owner that shows fixed rows of one of them. Only then call the functions that
// the resets gave, because they show page content and call page code. An owner that throws does not stop the others. It
// shows no content, and the browser reports its error. A change in a reset adds its calls to the clear that runs.
function clear(owners) {
  const outer = work;
  work ??= { later: [], errors: [] };
  const { later, errors } = work;
  const run = (call, blank) => {
    try {
      return call();
    } catch (error) {
      errors.push(error);
      blank?.();
      return null;
    }
  };
  const nodes = [...rowRefs].map((ref) => ref.deref()).filter((node) => node && resets.has(node));
  const all = new Set(owners);
  for (const root of all) for (const node of nodes) if (rowRoots.get(node)?.root === root) all.add(node);
  for (const node of all) {
    cleared.set(node, ++switches);
    for (const { reset, blank } of [...resets.get(node)]) {
      const after = run(reset, blank);
      if (typeof after === 'function') later.push([after, blank]);
    }
  }
  if (outer) return;
  work = null;
  for (const [after, blank] of later) run(after, blank);
  for (const error of errors) globalThis.reportError?.(error);
}

// Make node an owner. reset clears its content when its session changes or ends. It can give a function that shows the
// page content again. blank removes all content if one of the two throws. Gives a function that removes the reset.
export function onSessionChange(node, reset, blank = null) {
  sessionGiven(node);
  const entry = { reset, blank };
  resets.get(node).add(entry);
  return () => resets.get(node).delete(entry);
}

// The session token of values, rows or a queue that the page gives to node now. Node becomes an owner.
export function sessionGiven(node) {
  if (!resets.has(node)) {
    resets.set(node, new Set());
    const ref = new WeakRef(node);
    refs.add(ref);
    gone.register(node, ref);
  }
  adopt(node);
  return sessionToken(node);
}

// The session of a result at its start. Keep it with the call that starts the result.
export function sessionToken(node) {
  const binding = governs(node);
  return Object.freeze({ binding, value: binding?.value ?? null, at: switches });
}

// True if the page reads the same session value in each tab. A read that throws or that changes the session gives false.
function originAgrees(binding) {
  if (!binding.read) return true;
  const { value, at } = binding;
  try {
    return binding.read() === value && binding.at === at;
  } catch {
    return false;
  }
}

// True if a result that started with token can show at node. With no session at the start and none now, the result
// shows, as in release 1.2.0. A bind, a change or an end after the start makes the result late, so a missing value
// counts as a different value. A sign-out lets no result show.
export function sessionCurrent(node, token) {
  const now = governs(node);
  if (!now) return token?.binding === null;
  if (!token || (token.binding !== null && token.binding !== now) || now.at > token.at || now.value === null) return false;
  if (token.binding !== null && token.value !== now.value) return false;
  return originAgrees(now);
}

// True if data that the page gave at the switch count at can show at node. A change or an end after that count makes
// it data of an old session. The first bind of a session does not.
export function sessionKeeps(node, at) {
  return sessionShows(node) && (governs(node)?.changed ?? 0) <= at;
}

// True if node can paint content of its session now. Call it before each paint in a later task than the check of the result.
export function sessionShows(node) {
  const now = governs(node);
  return !now || (now.value !== null && originAgrees(now));
}

// The session of the place of node, or the last one of an owner that is off the page with no session above it.
const placeOf = (node) => sessionOf(node) ?? (node.isConnected === false ? last.get(node) : null) ?? null;

// True if node has the session value of target, or no session. Call it after sessionSame, which records the session of node.
export function sessionFits(node, target) {
  const own = placeOf(node);
  return !own || own.value === placeOf(target)?.value;
}

// True if the page moved an owner to a place of another session, and the kit did not compare yet, for example off the page.
export const sessionLeft = (node) => last.has(node) && last.get(node) !== placeOf(node);

// True if the owner node still has the session of token, with no change, end or clear after it. The first bind of a
// session is no change. A page node can be at a new place with no compare yet, so its last session also counts.
export function sessionSame(node, token) {
  const own = governs(node) && last.get(node);
  return (own ?? null) === placeOf(node) && Math.max(own?.changed ?? 0, cleared.get(node) ?? 0) <= token.at;
}

// True if the owner node has the session of token and can show its content now. The read of the page can change the session
// or move node, so compare again after it.
export const sessionHolds = (node, token) => sessionSame(node, token) && sessionShows(node) && sessionSame(node, token);

// Call it after an owner shows content, if page code can run during the paint. If the session of token ended, is not the
// session of node now or does not agree with read, the owner is clear again, and the result is false.
export function sessionStays(node, token) {
  if (sessionHolds(node, token)) return true;
  clear([node]);
  return false;
}

// True if the page can show a result with the session value value at node. With no session at node, each result
// shows. With a session, a missing value or a different value is refused, and each value while a clear runs.
export function sessionAccepts(node, value) {
  const now = governs(node);
  if (!now) return true;
  if (work || typeof value !== 'string' || value !== now.value || !originAgrees(now)) return false;
  // The clear can call page code, so compare again after it.
  return !adopt(node) || sessionAccepts(node, value);
}

// Send one mu-session-discard event with the kind of the discarded result and no data of it. The event goes to
// the session root of node, or to the session root of the start when node left the page.
export function discardResult(node, token, kind) {
  const target = (sessionOf(node) ?? token?.binding ?? last.get(node))?.root ?? node;
  if (typeof target?.dispatchEvent !== 'function' || typeof CustomEvent !== 'function') return;
  target.dispatchEvent(new CustomEvent('mu-session-discard', { bubbles: true, composed: true, detail: { kind } }));
}
