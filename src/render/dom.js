// The only way the kit makes DOM nodes. Data goes into text nodes and into a short list of attributes.
// No function here parses a string as markup. tests/test_sinks.py refuses markup sinks in src/.
import { KitText, t, textPieces } from '../locale.js';

const ATTRIBUTES = new Set(['id', 'class', 'part', 'role', 'type', 'for', 'name', 'autocomplete', 'tabindex',
  'aria-label', 'aria-describedby', 'aria-invalid', 'aria-live', 'aria-disabled', 'data-state', 'data-icon', 'scope', 'aria-sort', 'aria-hidden',
  'aria-labelledby', 'aria-modal', 'aria-expanded', 'aria-haspopup', 'aria-controls', 'aria-readonly', 'aria-autocomplete',
  'aria-selected', 'aria-pressed', 'aria-multiline', 'aria-required', 'aria-multiselectable', 'aria-current', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'lang', 'dir']);

export function text(value) {
  return document.createTextNode(String(value));
}

// The node of a child. In a locale, a kit text gets its language and its direction, and each value of the page in it is
// isolated and gets no language. With no locale, a kit text is a string.
export function nodeOf(child) {
  if (child instanceof Node) return child;
  if (!(child instanceof KitText)) return text(child);
  return localeNode(child);
}

function localeNode({ pieces, lang, dir }) {
  if (pieces.length === 1 && pieces[0].text !== undefined) return el('span', { lang, dir }, pieces[0].text);
  return el('span', { dir }, ...pieces.flatMap((piece) => (piece.text !== undefined ? [el('span', { lang }, piece.text)]
    : piece.value.map((value) => (value instanceof KitText ? nodeOf(value) : el('bdi', {}, value))))));
}

// The children for a kit text with a value that is a node, for example a name with its own style.
export function textNodes(key, values) {
  const shown = textPieces(key, values);
  return shown.lang ? [localeNode(shown)] : shown.pieces.flatMap(({ text: words, value }) => words ?? value);
}

// Replace the content of a node with a list of texts. Plain texts give one text node.
export function setText(node, ...parts) {
  if (parts.some((part) => part instanceof KitText)) node.replaceChildren(...parts.filter((part) => part !== '').map(nodeOf));
  else node.textContent = parts.join('');
}

// True if a node already shows these texts. The plain text of a locale can have marks that isolate a value, and the node has none.
const MARKS = /[\u2068\u2069]/g;
export const showsText = (node, ...parts) => node.textContent.replace(MARKS, '') === parts.join('').replace(MARKS, '');

export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (!ATTRIBUTES.has(name)) throw new Error('attribute not allowed: ' + name);
    if (value === false || value === null || value === undefined) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    node.append(nodeOf(child));
  }
  return node;
}

// The controls of a shadow root that can have the focus. An element with its own shadow root can hold one.
const CONTROLS = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';
const controlsOf = (root) => [...root.querySelectorAll('*')].filter((node) => node.shadowRoot || node.matches(CONTROLS));

const scopeOf = (root, item) => (item === undefined ? root
  : [...root.querySelectorAll('[data-item]')].find((node) => node.dataset.item === item));

// The place of the focus in the shadow root of host and in each shadow root below it, or null.
function focusPlace(host) {
  const active = host.shadowRoot?.activeElement;
  if (!active) return null;
  const item = active.closest('[data-item]')?.dataset.item;
  // A selection to the end of the text stays one. A caret stays a caret.
  const range = ['INPUT', 'TEXTAREA'].includes(active.tagName) && active.selectionStart !== null
    ? [active.selectionStart, active.selectionEnd > active.selectionStart && active.selectionEnd === active.value.length ? Infinity : active.selectionEnd] : null;
  return { item, index: controlsOf(scopeOf(host.shadowRoot, item)).indexOf(active), range, inner: focusPlace(active) };
}

function restoreFocus(host, { item, index, range, inner }) {
  const scope = scopeOf(host.shadowRoot, item);
  const next = scope && controlsOf(scope)[index];
  if (next && inner && next.shadowRoot) {
    restoreFocus(next, inner);
    return;
  }
  // The item of the focus is gone. The add button takes the focus, so no key changes a different item.
  (next ?? host.shadowRoot.querySelector('[part="add"]') ?? host).focus();
  if (!host.shadowRoot.activeElement) host.focus();
  else if (range && next?.selectionStart !== null && next?.setSelectionRange) next.setSelectionRange(range[0], Math.min(range[1], next.value.length));
}

// A function that puts the focus and the text selection back after a new render of host, or null if the focus is not in it.
// An item with data-item is found by its ID, so the focus never moves to a different item.
export function heldFocus(host) {
  const place = focusPlace(host);
  return place && (() => restoreFocus(host, place));
}

// A label inside a sentence is in lowercase in the plain English page. A translation and its English fallback keep their letters.
export const inText = (label) => (typeof label === 'string' ? label.toLowerCase() : label);

// A list of texts with a separator between them, for el() and setText().
export const between = (texts, separator) => texts.flatMap((item, index) => (index ? [separator, item] : [item]));

const AUTHOR_TYPES = Object.freeze({ human: 'author.human', agent: 'author.agent', system: 'author.system' });
export const authorType = (type) => (Object.hasOwn(AUTHOR_TYPES, type) ? t(AUTHOR_TYPES[type]) : type);

// The author line of a fill, from the authorship slot.
export function authorLine({ type, id, name }) {
  const values = { type: authorType(type), id };
  return name ? t('author.line_name', { ...values, name }) : t('author.line', values);
}

export function sheet(css) {
  const result = new CSSStyleSheet();
  result.replaceSync(css);
  return result;
}

export function setDisclosure(button, panel, expanded) {
  button.setAttribute('aria-expanded', String(expanded));
  panel.hidden = !expanded;
}

export function positionPopup(panel, anchor) {
  const owner = anchor.ownerDocument;
  const view = owner.defaultView;
  const viewport = owner.documentElement;
  const events = new AbortController();
  // Use the space below the control when the panel fits. Otherwise use the side with more space.
  const update = () => {
    const target = anchor.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const inset = 8;
    const height = Math.max(box.height, panel.scrollHeight + panel.offsetHeight - panel.clientHeight);
    const belowStart = Math.max(inset, target.bottom);
    const aboveEnd = Math.min(target.top, viewport.clientHeight - inset);
    const below = Math.max(0, viewport.clientHeight - belowStart - inset);
    const above = Math.max(0, aboveEnd - inset);
    const useBelow = height <= below || below >= above;
    const available = useBelow ? below : above;
    const start = view.getComputedStyle(anchor).direction === 'rtl' ? target.right - box.width : target.left;
    const left = Math.max(inset, Math.min(start, viewport.clientWidth - box.width - inset));
    const top = useBelow ? belowStart : aboveEnd - Math.min(height, available);
    panel.style.setProperty('--popup-left', left + 'px');
    panel.style.setProperty('--popup-top', top + 'px');
    panel.style.setProperty('--popup-height', available + 'px');
  };
  update();
  const observer = new ResizeObserver(update);
  observer.observe(anchor);
  observer.observe(panel);
  // A scroll event in a shadow root does not reach its host.
  const scroll = { capture: true, signal: events.signal };
  for (let node = anchor; node; node = node.assignedSlot ?? node.parentNode ?? node.host) {
    if (node.host) node.addEventListener('scroll', update, scroll);
  }
  owner.addEventListener('scroll', update, scroll);
  view.addEventListener('resize', update, { signal: events.signal });
  return () => { events.abort(); observer.disconnect(); };
}

export const FLOATING_TOOLTIP_CSS = sheet(`
  .floating-tooltip {
    position: fixed; inset: auto; left: var(--popup-left, 8px); top: var(--popup-top, 8px); margin: 0;
    inline-size: max-content; max-inline-size: calc(100% - 16px);
    max-block-size: var(--popup-height, calc(100% - 16px)); overflow: auto; overflow-wrap: anywhere;
    padding: var(--mu-space-1) var(--mu-space-2);
    font: var(--mu-type-caption); color: var(--mu-color-text); background: var(--mu-color-surface);
    border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
  }
  .floating-tooltip[hidden] { display: none !important; }
  .tooltip-fallback { position: fixed; inset: 0; pointer-events: none; z-index: 1; }
  .tooltip-fallback > .floating-tooltip { position: absolute; pointer-events: auto; }
  @media (forced-colors: active) {
    .floating-tooltip { background: Canvas; color: CanvasText; border-color: CanvasText; }
  }
`);

export function floatingTooltip(area, tooltip) {
  const native = typeof tooltip.showPopover === 'function';
  tooltip.setAttribute('class', 'floating-tooltip');
  if (native) tooltip.popover = 'manual';
  // The fixed wrapper keeps the absolute tooltip outside the normal flow and scroll clip.
  const surface = native ? tooltip : el('span', { class: 'tooltip-fallback' }, tooltip);
  tooltip.hidden = surface.hidden = true;
  area.append(surface);
  let stop;
  let target;
  const hide = () => {
    stop?.();
    stop = null;
    target = null;
    if (native && tooltip.matches(':popover-open')) tooltip.hidePopover();
    tooltip.hidden = surface.hidden = true;
  };
  const show = (anchor) => {
    if (anchor === target || !tooltip.isConnected) return;
    stop?.();
    target = anchor;
    tooltip.hidden = surface.hidden = false;
    if (native && !tooltip.matches(':popover-open')) tooltip.showPopover({ source: anchor });
    stop = positionPopup(tooltip, anchor);
  };
  return { show, hide };
}

// The edge and the small shadow of a container that is not a control: a card, a form or a message. They come
// from the border token, so each theme and each contract that declares color.border has them. A control keeps
// the full border color, because its edge needs a contrast of 3:1. Forced colors replaces the two.
export const EDGE = 'color-mix(in srgb, var(--mu-color-border) 45%, transparent)';
export const LIFT = '0 1px 2px color-mix(in srgb, var(--mu-color-border) 25%, transparent)';

// The kit draws each icon as an inline SVG. Each path is a constant of the kit.
// A fill can only select an icon name. The contract enum and the binding check limit the name.
// The icon function refuses a name that is not a key of ICONS.
const ICONS = Object.freeze({
  chevron: 'M3.5 6 8 10.5 12.5 6',
  check: 'M2.5 8.5 6.5 12 13.5 4',
  cross: 'M4 4 12 12 M12 4 4 12',
  edit: 'M3 10 10.5 2.5 13.5 5.5 6 13 2.5 13.5Z M9 4 12 7',
  delete: 'M2.5 4.5h11 M6 4.5V2.5h4v2 M4 4.5l.75 9h6.5l.75-9 M8 7v4',
  send: 'M2 6 14 2 10 14 7 9 2 6Z M7 9 14 2',
  retry: 'M2.5 3v4h4 M2.8 7a5.5 5.5 0 1 1 .6 4',
});
// Only the format toolbar uses these paths.
const FORMAT_ICONS = Object.freeze({
  bullets: 'M6 4h8 M6 8h8 M6 12h8 M2.5 4h.1 M2.5 8h.1 M2.5 12h.1',
  numbers: 'M2 3l1-1v5 M2 7h2 M2 10c0-1.4 2.5-1.4 2.5 0 0 1-1.5 2-2.5 3h2.5 M7 4h7 M7 11h7',
  quote: 'M2.5 8H6v4H2.5V8c0-2 1-3.5 3-4 M9.5 8H13v4H9.5V8c0-2 1-3.5 3-4',
  'code-block': 'M2 3h12v10H2z M5 6l2 2-2 2 M9 10h2',
  strong: 'M4 13.5v-11h4.5a2.75 2.75 0 0 1 0 5.5H4 M8.5 8h1a2.75 2.75 0 0 1 0 5.5H4',
  emphasis: 'M7 2.5h6 M3 13.5h6 M10 2.5 6 13.5',
  code: 'M5 5 2 8l3 3 M11 5l3 3-3 3 M9.5 3l-3 10',
  link: 'M6 9.5 10 5.5 M5.5 6.5l-2 2a2.8 2.8 0 0 0 4 4l2-2 M6.5 5.5l2-2a2.8 2.8 0 0 1 4 4l-2 2',
});
// Only the grid controls and the sort mark of the table use these paths.
const CONTROL_ICONS = Object.freeze({
  'expand-all': 'M3.5 3.5 8 7 12.5 3.5 M3.5 8.5 8 12 12.5 8.5',
  'collapse-all': 'M3.5 7.5 8 4 12.5 7.5 M3.5 12.5 8 9 12.5 12.5',
  'sort-none': 'M5 6 8 3 11 6 M5 10 8 13 11 10',
  'sort-up': 'M8 13V3 M4.5 6.5 8 3l3.5 3.5',
  'sort-down': 'M8 3v10 M4.5 9.5 8 13l3.5-3.5',
});
const SVG = 'http://www.w3.org/2000/svg';

// The key of an event in the reading order of node: with the direction right to left, the left key goes forward.
export function readingKey({ key }, node) {
  if (!['ArrowLeft', 'ArrowRight'].includes(key) || !node.matches(':dir(rtl)')) return key;
  return key === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
}

// An icon is decoration. The control that holds it keeps the accessible name.
export function icon(name) {
  if (!Object.hasOwn(ICONS, name)) throw new Error('icon not known: ' + name);
  const { node, path } = svgIcon();
  node.setAttribute('part', 'icon');
  path.setAttribute('d', ICONS[name]);
  // This icon points forward, so it has a mirror form with the direction right to left.
  if (name === 'send') node.setAttribute('class', 'icon forward');
  return node;
}

export function formatIcon(name) {
  if (!Object.hasOwn(FORMAT_ICONS, name)) throw new Error('format icon not known: ' + name);
  const { node, path } = svgIcon();
  node.setAttribute('part', 'icon');
  path.setAttribute('d', FORMAT_ICONS[name]);
  return node;
}

export function controlIcon(name) {
  if (!Object.hasOwn(CONTROL_ICONS, name)) throw new Error('control icon not known: ' + name);
  const { node, path } = svgIcon();
  node.setAttribute('part', 'icon');
  path.setAttribute('d', CONTROL_ICONS[name]);
  return node;
}

function svgIcon() {
  const node = document.createElementNS(SVG, 'svg');
  for (const [key, value] of [['class', 'icon'], ['viewBox', '0 0 16 16'], ['aria-hidden', 'true'], ['focusable', 'false']]) {
    node.setAttribute(key, value);
  }
  const path = document.createElementNS(SVG, 'path');
  node.append(path);
  return { node, path };
}

export const CONTROL_DISPLAY = 'control-display';

// True if the closest control-display setting of the host or an ancestor is "text". The walk crosses shadow roots.
export function textDisplayOf(host) {
  for (let node = host; node; node = node.assignedSlot ?? node.parentNode ?? node.host) {
    const display = node.getAttribute?.(CONTROL_DISPLAY) ?? null;
    if (display !== null) return display === 'text';
  }
  return false;
}
export const COMPACT_CONTROL_CSS = sheet(`
  button[data-control-display="icon"] {
    display: inline-flex; align-items: center; justify-content: center; flex: none;
    inline-size: var(--mu-size-control); block-size: var(--mu-size-control); min-inline-size: var(--mu-size-control); min-block-size: var(--mu-size-control); padding: 0;
  }
  [data-control-display="icon"] .icon { inline-size: var(--mu-size-icon); block-size: var(--mu-size-icon); }
`);

const openControlTooltip = new WeakMap();

// With passEscape, Escape closes the tooltip and then goes on to the owner of the controls, for example a modal
// that closes with Escape. A person then needs only one Escape to close the modal and its tooltip.
export function compactControls(host, area, tooltip, controls, { passEscape = false } = {}) {
  const layer = floatingTooltip(area, tooltip);
  let textDisplay;
  let hovered;
  let focused;
  let shown;
  let activeDocument;
  const hide = () => {
    if (!activeDocument) return;
    if (openControlTooltip.get(activeDocument) === dismiss) openControlTooltip.delete(activeDocument);
    activeDocument.removeEventListener('keydown', escape, true);
    activeDocument = null;
    shown = null;
    layer.hide();
    tooltip.textContent = '';
  };
  const dismiss = () => {
    hovered = focused = null;
    hide();
  };
  const escape = (event) => {
    if (event.key !== 'Escape' || event.isComposing) return;
    const visible = tooltip.isConnected && tooltip.getClientRects().length > 0;
    dismiss();
    // Stop Escape only when it comes from the controls. Escape from other content still reaches its own handler.
    if (visible && !passEscape && event.composedPath().includes(area)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const refresh = () => {
    if (shown) tooltip.textContent = shown.getAttribute('aria-label');
  };
  const show = (button) => {
    if (!button || textDisplay || !tooltip.isConnected) {
      hide();
      return;
    }
    if (!activeDocument) {
      activeDocument = tooltip.ownerDocument;
      openControlTooltip.get(activeDocument)?.();
      openControlTooltip.set(activeDocument, dismiss);
      activeDocument.addEventListener('keydown', escape, true);
    }
    shown = button;
    refresh();
    layer.show(button);
  };
  // Keep the tooltip open while the pointer moves from the button to its text.
  area.addEventListener('pointerleave', () => {
    hovered = null;
    show(focused);
  });
  for (const { button } of controls) {
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      hovered = button;
      show(button);
    });
    button.addEventListener('focus', () => {
      if (!button.matches(':focus-visible')) return;
      focused = button;
      show(button);
    });
    button.addEventListener('blur', () => {
      focused = null;
      show(hovered);
    });
  }
  const render = () => {
    let display = null;
    for (let node = host; node && display === null; node = node.assignedSlot ?? node.parentNode ?? node.host) {
      display = node.getAttribute?.(CONTROL_DISPLAY) ?? null;
    }
    const next = display === 'text';
    if (next === textDisplay) return;
    textDisplay = next;
    for (const { button, label, graphic, keepIcon } of controls) {
      button.setAttribute('data-control-display', textDisplay ? 'text' : 'icon');
      const content = textDisplay ? (keepIcon ? [label, graphic] : [label]) : [graphic];
      button.replaceChildren(...content.map((item) => (item instanceof KitText ? nodeOf(item) : item)));
    }
    show(focused ?? hovered);
  };
  render();
  return { render, dismiss, refresh };
}

export function refusalDetails(component, errors) {
  const body = el('div');
  body.textContent = (component ? component + ': ' : '') + errors.join('\n');
  return el('details', { part: 'details' }, el('summary', {}, t('refusal.details')), body,
    copyControl(body.textContent, t('copy.details')));
}

// The time in milliseconds that a copy control shows Copied.
export const COPIED_TIME = 2000;

// A control that copies a text to the clipboard after a person presses it. The text is data: it goes only to
// the clipboard. The control shows Copied only after the browser accepts the text, and a status gives the
// result to a screen reader. name is the accessible name, for example Copy reference.
export function copyControl(value, name) {
  const button = el('button', { type: 'button', class: 'copy', part: 'copy', 'aria-label': name }, t('copy.copy'));
  const status = el('span', { class: 'copy-status', role: 'status', 'aria-live': 'polite', part: 'copy-status' });
  let timer = null;
  const show = (label, words) => {
    clearTimeout(timer);
    setText(button, label);
    setText(status, words);
    timer = setTimeout(() => {
      setText(button, t('copy.copy'));
      status.textContent = '';
    }, COPIED_TIME);
  };
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(String(value));
      show(t('copy.copied'), t('copy.copied'));
    } catch {
      show(t('copy.not_copied'), t('copy.not_copied_help'));
    }
  });
  return el('span', { class: 'copy-box' }, button, status);
}

// Shared rules for each primitive: the focus ring, the states of each control, forced colors and reduced motion.
// A control shows hover and pressed with a layer of its own text color, so each theme gives the two states.
export const BASE = sheet(`
  :host { box-sizing: border-box; }
  /* Each control uses size.control as its target size. With a coarse pointer (a touch screen), size.control is the touch size. */
  @media (pointer: coarse) { :host { --mu-size-control: var(--mu-size-control-touch); } }
  :host([hidden]) { display: none; }
  *, *::before, *::after { box-sizing: inherit; }
  :focus-visible { outline: 2px solid var(--mu-color-focus); outline-offset: 2px; }
  button, summary, input, textarea, select {
    transition: background-color var(--mu-motion-fast), border-color var(--mu-motion-fast),
      box-shadow var(--mu-motion-fast), color var(--mu-motion-fast);
  }
  button:hover:not(:disabled, [aria-disabled="true"]), summary:hover {
    box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 8%, transparent);
  }
  button:active:not(:disabled, [aria-disabled="true"]), summary:active {
    box-shadow: inset 0 0 0 100vmax color-mix(in srgb, currentColor 14%, transparent);
  }
  button:disabled, button[aria-disabled="true"] { cursor: not-allowed; opacity: 0.6; }
  button[aria-busy="true"] { cursor: progress; }
  :is(input, textarea, select):hover:not(:disabled, [aria-invalid="true"]) { border-color: currentColor; }
  :is(input, textarea, select):disabled { cursor: not-allowed; opacity: 0.6; }
  .icon { inline-size: 1em; block-size: 1em; flex: none; fill: none; stroke: currentColor; stroke-width: 2;
    stroke-linecap: round; stroke-linejoin: round; transition: transform var(--mu-motion-fast); }
  .icon.forward:dir(rtl) { transform: scaleX(-1); }
  .copy-box { display: inline-flex; align-items: center; }
  .copy {
    font: var(--mu-type-caption); min-height: var(--mu-size-control); min-width: var(--mu-size-control); padding: 0 var(--mu-space-2); cursor: pointer;
    border: 1px solid currentColor; background: transparent; color: inherit;
  }
  .copy-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .refused { font: var(--mu-type-caption); color: var(--mu-color-danger); }
  .refused [part="next"] { display: block; }
  details[part="details"] > summary { min-height: var(--mu-size-control); min-width: var(--mu-size-control); padding-block: 0.625rem; cursor: pointer; }
  details[part="details"]:not([open]) > :not(summary) { display: none; }
  details[part="details"] > div { white-space: pre-wrap; overflow-wrap: anywhere; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { transition: none !important; animation: none !important; }
  }
  @media (forced-colors: active) {
    :focus-visible { outline-color: Highlight; }
    button:hover:not(:disabled, [aria-disabled="true"]) { border-color: Highlight; }
    /* A summary has no border, so its hover shows as an outline. The focus ring has priority. */
    summary:hover:not(:focus-visible) { outline: 1px solid Highlight; }
    button:active:not(:disabled, [aria-disabled="true"]), summary:active {
      background: Highlight; color: HighlightText; border-color: Highlight; forced-color-adjust: none;
    }
    button:disabled, button[aria-disabled="true"], :is(input, textarea, select):disabled { color: GrayText; border-color: GrayText; opacity: 1; }
    :is(input, textarea, select):hover:not(:disabled, [aria-invalid="true"]) { border-color: Highlight; }
    .icon { stroke: currentColor; }
    .copy { color: ButtonText; border-color: ButtonText; background: ButtonFace; }
    .refused { color: CanvasText; }
  }
`);
