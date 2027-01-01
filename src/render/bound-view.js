// The value that the page bound, next to the control that shows it (docs/contracts/tree.md, "The meaning of a bound
// value"). The unit and the subject always show. The source kind and the citation are about the value of the page, so
// they show only while the control shows that value.
import { t } from '../locale.js';
import { sourceLabel } from '../source-kinds.js';
import { BOUND_CONTEXT, BOUND_VALUES, boundValue, resolveBindings } from './bind.js';
import { el, sheet } from './dom.js';
import { openLocator, safeLocator } from './locator.js';
import { CONTRACTS } from './registry.js';

export const BOUND_CSS = sheet(`
  .bound { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--mu-space-1) var(--mu-space-2); font: var(--mu-type-caption);
    color: var(--mu-color-text-muted); overflow-wrap: anywhere; }
  .bound[hidden], .bound [hidden] { display: none; }
  .bound p { margin: 0; font: inherit; overflow-wrap: anywhere; }
  .bound .origin { flex-basis: 100%; display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--mu-space-1) var(--mu-space-2); }
  @media (forced-colors: none) {
    .bound button { background: transparent; color: var(--mu-color-text); border-color: var(--mu-color-border); }
  }
  @media (forced-colors: active) { .bound { color: CanvasText; } }
`);

// The source of a value or a fill, as text, and the button that opens its locator.
export function citationParts(citation) {
  const open = el('button', { type: 'button', part: 'open', 'aria-label': t('source.open_name', { source: citation.source }) }, t('source.open'));
  open.addEventListener('click', () => openLocator(open, citation.locator));
  // Show the URL that the button opens. Thus a host that is not ASCII shows in its ASCII form (#233).
  const shown = safeLocator(citation.locator)?.href ?? citation.locator;
  return [el('p', { class: 'muted', part: 'citation' }, t('source.name', { source: citation.source })),
    el('p', { class: 'muted', part: 'locator' }, shown), el('div', {}, open)];
}

const same = (first, second) => first === second || (Array.isArray(first) && Array.isArray(second)
  && first.length === second.length && first.every((value, index) => value === second[index]));

class BoundValueView {
  #name;
  #field;
  #binding;
  #value;
  // False after the page or a receipt gave a different value, also if a person types the value of the binding again.
  #live = true;
  // Tells for each earlier base value if it came from the binding. An edit keeps the base value from its start.
  #bases = new Map();
  #shows = false;
  #origin = null;
  node = el('div', { class: 'bound' });

  // found comes from bindingAt. component names the contract with the field value.
  constructor({ name, binding }, component) {
    this.#name = name;
    this.#field = CONTRACTS[component].data.value;
    this.rebind(binding);
  }

  get binding() {
    return this.#binding;
  }

  get value() {
    return this.#value;
  }

  // The newest binding of the page with the same name.
  rebind(binding) {
    this.#binding = binding;
    this.#value = boundValue(binding, this.#field);
    this.#live = true;
    this.#bases.set(JSON.stringify(this.#value), true);
    const { unit, subject, source, citation } = binding;
    this.#origin = [...(source ? [el('span', { part: 'source' }, sourceLabel(source))] : []), ...(citation ? [this.cite(citation)] : [])];
    this.node.replaceChildren(...(unit ? [el('span', { part: 'unit' }, unit)] : []),
      ...(subject ? [el('span', { part: 'subject' }, subject)] : []), ...this.#origin);
    this.paint(this.#value);
  }

  // The value that the page or a receipt gave. A different value is not the value of the binding.
  base(value) {
    if (!same(value, this.#value)) this.#live = false;
    this.#bases.set(JSON.stringify(value), this.#live);
  }

  paint(shown) {
    this.#shows = this.#live && same(shown, this.#value);
    for (const part of this.#origin) part.hidden = !this.#shows;
    const { unit, subject } = this.#binding;
    this.node.hidden = !(unit || subject || (this.#shows && this.#origin.length));
  }

  // The same content as one text, for the description of the control.
  get text() {
    const { unit, subject, source, citation } = this.#binding;
    return [unit, subject, ...(this.#shows ? [source && sourceLabel(source), citation && t('source.name', { source: citation.source })] : [])]
      .filter(Boolean).join(' ');
  }

  // The key of an edit that changed the value of the binding.
  edit(old) {
    return this.#bases.get(JSON.stringify(old)) ? { binding: this.#name } : {};
  }
}

// The binding next to a field: its citation has the button that opens the source.
export class BoundView extends BoundValueView {
  cite(citation) {
    const parts = citationParts(citation);
    return el('div', { class: 'origin', part: 'provenance' }, ...parts);
  }
}

// The binding in a cell of a grid. A cell has one Tab stop, so it names the source and has no button.
export class BoundCellView extends BoundValueView {
  cite(citation) {
    return el('span', { part: 'source' }, t('source.name', { source: citation.source }));
  }
}

// The binding at a path of the fill of an element, as { name, binding }, or null.
export function bindingAt(element, path) {
  const binding = element[BOUND_VALUES]?.get(path);
  if (!binding) return null;
  const { values } = element[BOUND_CONTEXT];
  return { name: Object.keys(values).find((each) => values[each] === binding), binding };
}

// Gives an element its new context, and returns the binding of each path. The element keeps its fields.
export function rebindValues(element, context) {
  element[BOUND_CONTEXT] = context;
  element[BOUND_VALUES] = resolveBindings(element.fill, CONTRACTS, context).bound;
  return element[BOUND_VALUES];
}

// The data of the fill of an element, with the value and the label of each binding.
export function shownData(element) {
  const context = element[BOUND_CONTEXT];
  return context ? resolveBindings(element.fill, CONTRACTS, context).fill.data : element.fill.data;
}
