// The read-only render of a replay record (mohanraj00/mugham#317, docs/contracts/replay.md). The elements are in the
// shadow root of one host. Each component with a source gets the stored rows on a root of its own, so the fetch of
// the page is never called. No action is bound, and only the controls in VIEW_CONTROLS are active.
import { CARD_MESSAGE_ACTOR } from '../components/index.js';
import { BOUND_CONTEXT, isBindValue } from '../render/bind.js';
import { kitMessage, t } from '../locale.js';
import { BASE, EDGE, authorLine, authorType, between, el, sheet } from '../render/dom.js';
import { BRAND, registeredTag } from '../render/registry.js';
import { bindSource } from '../render/source.js';
import { discardResult, onSessionChange, sessionAccepts, sessionOf, sessionStays, sessionToken, watchConnect } from '../session.js';
import { markReplay } from './mark.js';
import { heldOfEntry, NOT_CURRENT_EDGE, stateText } from '../render/freshness.js';
import { freshnessLine, freshnessSheet } from '../render/freshness-view.js';
import { distinct, isFill, missingParts, readReplay, replayFill, sourceSpec, storedContext, valuesAt } from './record.js';

// The host of a replay. It is an element with a connect callback, so the kit sees a move of a replay that has only text.
const TAG = 'mu-replay';

const CONTROLS = 'button, input, select, textarea, a[href], summary, [contenteditable]:not([contenteditable="false"])';
// The controls that change only the view of the stored values, for each component. ANY is for each kit component.
const SOURCE_CONTROLS = '[part="sort"], [part="page-previous"], [part="page-next"]';
const ANY = 'summary, [part="read-more-toggle"]';
const VIEW_CONTROLS = Object.freeze({
  table: `th button, ${SOURCE_CONTROLS}`,
  'data-grid': SOURCE_CONTROLS,
  'card-grid': `[part="expand-all"], [part="collapse-all"], ${SOURCE_CONTROLS}`,
  chart: `[aria-controls="chart-table"], ${SOURCE_CONTROLS}`,
  card: '[part="toggle"]',
  accordion: '[part="toggle"]',
  'run-steps': '[part="toggle"]',
  plan: '[part="toggle"]',
  tabs: '[part="tab"]',
  'service-status': '[part="trigger"]',
});
// These keys move the focus or close a tooltip. They change no value.
const MOVE_KEYS = new Set(['Tab', 'Escape', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const EVENTS = ['click', 'dblclick', 'auxclick', 'beforeinput', 'input', 'change', 'submit', 'reset', 'cut', 'paste', 'dragstart',
  'dragover', 'drop', 'mu-open'];

const CSS = sheet(`
  :host { display: block; }
  .replay { display: grid; gap: var(--mu-space-3); grid-template-columns: minmax(0, 1fr); border: 1px dashed ${EDGE};
    border-radius: var(--mu-radius-2); padding: var(--mu-space-3); }
  p, ul, dl, dd { margin: 0; }
  ul { padding-inline-start: var(--mu-space-4); }
  .label, .text, .notice, .values { overflow-wrap: anywhere; }
  .label strong { font-weight: var(--mu-type-weight-strong); }
  .region { display: grid; gap: var(--mu-space-3); grid-template-columns: minmax(0, 1fr); }
  .region[data-freshness] { border: ${NOT_CURRENT_EDGE}; border-radius: var(--mu-radius-2); padding: var(--mu-space-2); }
  .node { display: grid; grid-template-columns: minmax(0, 1fr); }
  .text { white-space: pre-wrap; }
  .muted, .notice, dt { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
  .values { display: grid; gap: var(--mu-space-2); }
  dd { white-space: pre-wrap; margin-inline-start: var(--mu-space-3); }
  .record > summary { min-block-size: var(--mu-size-control); padding-block: var(--mu-space-2); cursor: pointer; }
  .rows { overflow-x: auto; }
  table { border-collapse: collapse; }
  th, td { text-align: start; padding: var(--mu-space-1) var(--mu-space-2); border-block-end: 1px solid ${EDGE}; }
  @media (forced-colors: active) {
    .replay, th, td { border-color: CanvasText; }
    .muted, .notice, dt { color: CanvasText; }
  }
`);

const who = ({ type, id, name }) => [authorType(type), ` ${id}${name ? ` (${name})` : ''}`];
const plain = (value) => (value === null ? '' : String(value));

// An element with many children. A call with each child as an argument can be too large for the browser.
const elOf = (tag, children) => {
  const node = el(tag);
  for (const child of children) node.append(child);
  return node;
};

// The stored values of a fill as text. A link, an image and markup in a value stay text.
function valueText(value, values) {
  if (isFill(value)) return fillText(value, null, values);
  if (Array.isArray(value)) return elOf('ul', value.map((item) => el('li', {}, valueText(item, values))));
  if (isBindValue(value) && Object.hasOwn(values, value.bind)) return valueText(values[value.bind], {});
  if (value !== null && typeof value === 'object') {
    return elOf('dl', Object.entries(value).flatMap(([key, item]) => [el('dt', {}, key), el('dd', {}, valueText(item, values))]));
  }
  return plain(value);
}

// The raw value of a cell. The currency is a part of the meaning of an amount, so its code comes after the number.
const cellText = (value, { currency }) => (value !== null && currency ? `${value} ${currency}` : plain(value));

function rowsText({ columns, rows }, label) {
  return el('div', { class: 'rows', role: 'group', tabindex: '0', 'aria-label': label },
    el('table', {}, el('thead', {}, el('tr', {}, ...columns.map(({ name }) => el('th', { scope: 'col' }, name)))),
      el('tbody', {}, ...rows.map((row) => el('tr', {}, ...columns.map((column) => el('td', {}, cellText(row[column.name], column))))))));
}

function fillText(fill, entry = null, values = {}) {
  const { source, ...data } = fill.data;
  const author = fill.slots?.authorship;
  return el('div', { class: 'values' }, el('p', { class: 'muted' }, `${fill.component} ${fill.version}`),
    valueText(entry ? data : fill.data, values), entry ? rowsText(entry, t('replay.rows_label', { source: entry.name })) : null,
    fill.slots?.citation ? el('p', { class: 'muted' }, t('source.name_locator', fill.slots.citation)) : null,
    author ? el('p', { class: 'muted' }, authorLine(author)) : null);
}

// The stored values of a layout part as text, then the text of its children in their order. The text of a child in tabs
// comes after the label of its tab. own gives the text of the fill with no children.
function layoutText(fill, children, own) {
  const { tabs, ...data } = fill.data;
  const named = fill.component === 'tabs' && Array.isArray(tabs) && tabs.length === children.length
    && tabs.every((tab) => typeof tab?.label === 'string');
  return el('div', { class: 'values' }, own(named ? { ...fill, data } : fill),
    ...children.map((child, index) => (named ? el('div', { role: 'group', 'aria-label': tabs[index].label }, el('p', {}, tabs[index].label), child) : child)));
}

// True if control only changes the view. The shadow root of control belongs to a kit component, or to the replay.
function isViewControl(control, root) {
  const at = control.getRootNode();
  if (at === root) return control.localName === 'summary';
  const type = at.host?.constructor;
  if (type?.[BRAND] !== true || registeredTag(type.component)) return false;
  return control.matches(ANY) || (Object.hasOwn(VIEW_CONTROLS, type.component) && control.matches(VIEW_CONTROLS[type.component]));
}

// Stop each event of a control that is not a view control before a component gets it.
function guard(root) {
  const active = (event) => {
    const control = event.composedPath().find((node) => node.matches?.(CONTROLS));
    return control !== undefined && isViewControl(control, root);
  };
  for (const type of EVENTS) {
    root.addEventListener(type, (event) => {
      if (type !== 'mu-open' && active(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true });
  }
  root.addEventListener('keydown', (event) => {
    if (!MOVE_KEYS.has(event.key) && !active(event)) event.stopImmediatePropagation();
  }, { capture: true });
}

// Show each control that is not a view control as not active, also after a component makes a new control. Gives a
// function that stops the watch.
function deactivate(root) {
  const watched = new Set();
  const mark = (at) => {
    if (!watched.has(at)) {
      watched.add(at);
      observer.observe(at, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'contenteditable', 'href'] });
    }
    for (const node of at.querySelectorAll('*')) {
      if (node.shadowRoot) mark(node.shadowRoot);
      if (!node.matches(CONTROLS) || isViewControl(node, root)) continue;
      // A set of the same value is also a mutation, so set the attribute only one time.
      if (node.matches('button, input, select, textarea')) node.toggleAttribute('disabled', true);
      else if (node.localName === 'a') node.removeAttribute('href');
      else if (node.localName !== 'summary') {
        // The browser does not let a page cancel the input of an input method, so the node must not be editable.
        node.contentEditable = 'false';
        node.setAttribute('aria-disabled', 'true');
      }
    }
  };
  const observer = new MutationObserver(() => mark(root));
  mark(root);
  return () => observer.disconnect();
}

// The density rules of the page do not reach into the shadow root of a replay. Copy the value of each density token from
// the place of the replay, so that a layout part with a density has the tokens of the theme of the page.
export const DENSITY_TOKENS = Object.freeze(['size-column-medium', 'size-column-narrow', 'size-column-wide', 'size-control', 'size-field',
  'size-icon', 'space-1', 'space-2', 'space-3', 'space-4', 'type-body', 'type-caption'].map((name) => `--mu-${name}`));
function copyDensity(parent, root) {
  const names = new Set([...root.querySelectorAll('[data-mu-density]')].map((node) => node.dataset.muDensity));
  if (!names.size) return;
  const rules = new CSSStyleSheet();
  for (const name of names) {
    const probe = el('div');
    probe.hidden = true;
    probe.dataset.muDensity = name;
    parent.append(probe);
    try {
      const values = getComputedStyle(probe);
      const { style } = rules.cssRules[rules.insertRule(`[data-mu-density="${name}"] {}`)];
      for (const token of DENSITY_TOKENS) style.setProperty(token, values.getPropertyValue(token));
    } finally {
      probe.remove();
    }
  }
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, rules];
}

// The versions of the record, for a person who checks it.
function details({ kit, theme, locale, contracts, sources, producer }) {
  const items = [t('replay.kit', { version: kit }), t('replay.theme', { theme }), ...(locale === undefined ? [] : [t('replay.locale', { locale })]),
    ...distinct(sources.map(({ name, version }) => t('replay.source', { source: name, version }))),
    ...Object.entries(contracts).map(([component, version]) => t('replay.component', { component, version }))];
  if (producer) {
    const { label, model, content, lock, fallback, reason } = producer;
    const parts = [label, model && `${model.name} ${model.version}`, content, lock && t('thread.lock', { lock }),
      fallback && (reason ? t('replay.fallback_reason', { reason }) : t('replay.fallback'))].filter(Boolean);
    items.push(t('thread.producer', { items: between(parts, t('common.separator')) }));
  }
  return el('details', { class: 'record' }, el('summary', {}, t('replay.details')), el('ul', {}, ...items.map((item) => el('li', {}, item))));
}

// Show a record read-only at the end of parent. theme is the name of the theme that the page shows now. With a
// session bound above parent, session is the session value of the call that asked for the record.
// components names the registered components that can show. Gives { errors, state, remove }. state is full, partial,
// refused (only a notice shows) or late (nothing shows). A parent that is not on the page has no session that the kit can
// compare, so nothing shows there.
export function showReplay(parent, value, { theme = 'default', session, components = [] } = {}) {
  const permitted = [...components];
  const nothing = (error, state) => Object.freeze({ errors: Object.freeze([error]), state, remove() {} });
  if (!parent?.isConnected) return nothing('parent: must be on the page', 'refused');
  const late = () => {
    discardResult(parent, token, 'replay');
    return nothing('(replay): the record does not belong to the current session', 'late');
  };
  // Page code can run in each read, in the copy of the record and in the paint. Each of them can move the parent, or bind,
  // change or end a session, so compare the place with the place at the start.
  const token = sessionToken(parent);
  const place = sessionOf(parent);
  const here = () => parent.isConnected && sessionOf(parent) === place && (place?.changed ?? 0) <= token.at;
  if (!sessionAccepts(parent, session)) return late();
  const { errors, record } = readReplay(value);
  if (!customElements.get(TAG)) customElements.define(TAG, watchConnect(class extends HTMLElement {}));
  const host = el(TAG, { role: 'group', 'aria-label': t('replay.label') });
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [BASE, freshnessSheet(), CSS];
  markReplay(host);
  let stopMarks = () => {};
  // The page can keep the host, so it also loses its content.
  const remove = () => {
    stopMarks();
    root.replaceChildren();
    host.remove();
  };
  // The replay is an owner before it has content, so a change during the paint also clears it.
  onSessionChange(host, () => {
    host.dataset.state = 'late';
    remove();
  }, () => root.replaceChildren());
  let reasons = [];
  const label = el('div', { class: 'label' });
  const setLabel = () => {
    if (host.dataset.state === 'late') return;
    const partial = reasons.length > 0;
    host.dataset.state = partial ? 'partial' : 'full';
    label.replaceChildren(el('p', {}, el('strong', {}, partial ? t('replay.partial') : t('replay.full')), ' ',
      t('replay.captured', { time: `${record.captured.slice(0, 10)}, ${record.captured.slice(11, 16)} UTC` })),
    ...(partial ? [el('ul', {}, ...reasons.map((reason) => el('li', {}, reason)))] : []));
  };
  if (errors.length) {
    host.dataset.state = 'refused';
    root.append(el('p', { class: 'replay', role: 'status' }, t('replay.refused')));
  } else {
    const missing = missingParts(record, { theme, components: permitted });
    reasons = missing.reasons;
    const entries = new Map(record.sources.map((entry) => [entry.at, entry]));
    const shown = [];
    const place = (at, fill, onlyText = missing.asText.has(at)) => {
      const entry = entries.get(at) ?? null;
      const box = el('div');
      const bound = valuesAt(record, at);
      // A fill that shows as text keeps the line of its state before the text.
      const text = () => {
        const stored = freshness.get(at);
        const shownText = fillText(fill, entry, bound?.values);
        return stored ? el('div', {}, freshnessLine(heldOfEntry(stored), host), shownText) : shownText;
      };
      if (onlyText) box.append(text());
      else shown.push({ box, entry, fill, bound, text, at });
      if (entry && entry.total > entry.rows.length) {
        box.append(el('p', { class: 'muted' }, t('replay.rows', { stored: entry.rows.length, count: entry.total })));
      }
      return box;
    };
    // The box of a node of a compose tree. The boxes of its children go into the element of the layout part after that
    // element shows its fill. If it does not show, the node and each node below it show as text.
    const node = ({ children, ...fill }, at, onlyText = missing.asText.has(at)) => {
      const each = (text) => children.map((child, index) => node(child, `${at}.children[${index}]`, text));
      const text = () => layoutText(fill, each(true), (value) => place(at, value, true));
      const box = children ? el('div') : place(at, fill, onlyText);
      box.className = 'node';
      if (!children) return box;
      if (onlyText) box.append(text());
      else {
        shown.push({ box, entry: null, fill, bound: valuesAt(record, at), text, fillIn(element) {
          const boxes = each();
          if (fill.component === 'tabs') boxes.forEach((child, index) => { child.slot = fill.data.tabs[index].name; });
          element.append(...boxes);
        } });
      }
      return box;
    };
    // The freshness state of the page when it made the record (docs/contracts/freshness.md).
    const freshness = new Map((record.freshness ?? []).map((entry) => [entry.at, entry]));
    const outer = freshness.has('content') ? heldOfEntry(freshness.get('content')) : null;
    const region = (name, ...items) => el('div', { class: 'region', role: 'group', 'aria-label': name }, ...items);
    const contentRegion = (name, ...items) => {
      const box = region(outer ? `${name}, ${stateText(outer)}` : name, freshnessLine(outer, host), ...items);
      if (outer && outer.state !== 'current') box.dataset.freshness = outer.state;
      return box;
    };
    const { content } = record;
    const body = {
      fill: () => [place('content.fill', content.fill)],
      arrange: () => [contentRegion(content.region, ...content.items.map((fill, index) => place(`content.items[${index}]`, fill)))],
      message: () => [contentRegion(t('replay.message'), el('p', { class: 'muted' }, t('replay.from', { who: who(content.actor) })),
        ...content.parts.map((part, index) => (part.type === 'component' ? place(`content.parts[${index}].fill`, part.fill)
          : el('p', { class: part.type }, part.type === 'notice' ? kitMessage(part.text, 'refusal') : part.text))))],
      compose: () => [contentRegion(content.area, node(content.root, 'content.root'))],
    }[content.kind]();
    root.append(el('div', { class: 'replay' }, label, ...body,
      ...record.fixed.map(({ name, fills }, at) => region(name, ...fills.map((fill, index) => place(`fixed[${at}].fills[${index}]`, fill)))),
      details(record)));
    // Each element is below the marked host before it gets its fill, so it sends no event and reads no page binding.
    // A layout part adds its children to the end of the list, so the loop also shows them.
    for (const each of shown) mountStored(record, { ...each, freshness }, (reason) => {
      reasons = distinct([...reasons, reason]);
      setLabel();
    });
    setLabel();
    guard(root);
    stopMarks = deactivate(root);
  }
  if (here()) {
    parent.append(host);
    try {
      copyDensity(parent, root);
    } catch (error) {
      // The page gets no remove function after an error.
      remove();
      throw error;
    }
  }
  // The last read can also take the host out of the parent.
  if (!host.isConnected || !sessionStays(host, token) || !here() || host.parentNode !== parent) {
    remove();
    return late();
  }
  return Object.freeze({ errors, get state() { return host.dataset.state; }, remove });
}

function mountStored(record, { box, entry, fill, bound, text, fillIn, at, freshness }, fail) {
  const messageActor = record.content.actor;
  const asText = () => {
    box.querySelector(':scope > [data-replay]')?.remove();
    box.prepend(text());
    fail(t('replay.cannot_show', { component: fill.component }));
  };
  const tag = registeredTag(fill.component) ?? `mu-${fill.component}`;
  if (customElements.get(tag)?.component !== fill.component) {
    asText();
    return;
  }
  if (entry) bindSource(box, entry.name, sourceSpec(entry));
  const element = document.createElement(tag);
  element.dataset.replay = '';
  // The page can keep the element after the replay goes.
  markReplay(element);
  box.prepend(element);
  if (messageActor && ['card', 'card-grid'].includes(fill.component)) element[CARD_MESSAGE_ACTOR] = messageActor;
  if (bound) element[BOUND_CONTEXT] = storedContext(record, bound);
  if (fill.slots?.authorship) element.actor = fill.slots.authorship;
  element.fill = entry ? replayFill(fill, entry) : fill;
  const stored = freshness.get(at);
  if (stored) {
    // The setter shows the state unknown for a record with no known state, and it throws for that record.
    const { at: _, ...record } = stored;
    try {
      element.freshness = record;
    } catch {
      // The element shows the state unknown, as the page showed it.
    }
  }
  const refused = () => element.dataset.state === 'refused';
  if (refused()) {
    asText();
    return;
  }
  fillIn?.(element);
  // A component with a source can refuse the stored rows after it opens them.
  const observer = new MutationObserver(() => {
    if (!refused()) return;
    observer.disconnect();
    asText();
  });
  observer.observe(element, { attributes: true, attributeFilter: ['data-state'] });
}
