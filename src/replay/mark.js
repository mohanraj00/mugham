// The mark of a replay (mohanraj00/mugham#317, docs/contracts/replay.md). showReplay marks its root before it makes
// an element below it. An element in a replay sends no mu-* event, and its follow-ups are not active.
const roots = new WeakSet();

// The key of the thread method that gives the part nodes of one message to captureReplay.
export const PART_NODES = Symbol('mugham part nodes');

// The start page of the source of each component that shows a bound source. src/render/source-view.js keeps it here.
const starts = new WeakMap();
export const keepStart = (host, read) => starts.set(host, read);
export const startOf = (host) => starts.get(host)?.() ?? null;

export function markReplay(root) {
  roots.add(root);
}

// True if node is in a replay. The walk goes up the parents, and from a shadow root to its host.
export function inReplay(node) {
  for (let at = node; at; at = at.parentNode ?? at.host ?? null) if (roots.has(at)) return true;
  return false;
}
