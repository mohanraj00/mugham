// The time that a try waits for its receipt before the element offers a retry and a cancel.
export const PATIENCE = 30000;

export function patienceOf(value) {
  if (!(Number.isFinite(value) && value >= 1 && value <= 3600000)) throw new TypeError('patience: a number of milliseconds from 1 to 3600000');
  return value;
}

export class ReceiptTimer {
  #id = null;

  clear() {
    clearTimeout(this.#id);
    this.#id = null;
  }

  // The timer runs only while a try is in flight. An update of the same wait does not restart it.
  watch(wait, patience, stalled) {
    if (wait !== 'sent') this.clear();
    else if (this.#id === null) {
      this.#id = setTimeout(() => {
        this.#id = null;
        stalled();
      }, patience);
    }
  }
}

// A component that owns an action button names its controls, gets its state and blocks it with these keys.
export const APPROVAL_CONTROL = Symbol('approval control');
export const BLOCK_ACTION = Symbol('block action');

// The view of a decision with two buttons, from the last report of each button: { kind: { state, words, outcome } }. Each
// button also reports a change that is not its own, for example of the freshness, so the order of the reports does not count.
// An open step, a pending decision and a result come first. Then comes the refused decision, and last is the kind of the
// newest one. The reason that holds the other button follows the words, one time.
export function decisionView(reports, last) {
  const kinds = Object.keys(reports);
  const active = kinds.find((kind) => ['confirm', 'pending', 'done'].includes(reports[kind].state));
  if (active) return { kind: active, ...reports[active] };
  const main = [last, ...kinds].find((kind) => reports[kind]?.state === 'error') ?? kinds[0];
  const words = [...reports[main].words];
  for (const kind of kinds) {
    const more = reports[kind].state === 'default' ? reports[kind].words : [];
    if (more.length && !words.join('').includes(more.join(''))) words.push(...(words.length ? [' '] : []), ...more);
  }
  return { kind: main, ...reports[main], words };
}
