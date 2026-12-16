// The view of the freshness state (docs/contracts/freshness.md): the line, its style sheet and the line of an area or a
// region. src/render/freshness.js has the rules, and it loads with no DOM.
import { el, sheet } from './dom.js';
import { openLocator } from './locator.js';
import { t } from '../locale.js';
import { LABELS, NOT_CURRENT_EDGE, setFreshness, setPlaceView, stateText } from './freshness.js';

// The style sheets are made at the first use.
let freshnessCss = null;
export const freshnessSheet = () => freshnessCss ??= sheet(`
  [part="freshness"] { margin: 0; font: var(--mu-type-caption); color: var(--mu-color-text); overflow-wrap: anywhere;
    display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--mu-space-1) var(--mu-space-2); }
  [part="freshness"] .freshness-state { font-weight: var(--mu-type-weight-strong); }
  [part="freshness"] button { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control);
    padding: 0 var(--mu-space-2); cursor: pointer; border: 1px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
    background: transparent; color: var(--mu-color-text); }
  @media (forced-colors: active) { [part="freshness"] { color: CanvasText; } [part="freshness"] button { color: ButtonText; border-color: ButtonText; } }
`);

// The line of a holder state, or null for no statement. source sends the mu-open event of the new locator.
export function freshnessLine(held, source, { locatorLabel = 'freshness.new_result' } = {}) {
  if (!held) return null;
  const record = held.record;
  const line = el('p', { part: 'freshness', class: 'freshness', 'data-state': held.state });
  const reason = held.state === 'unknown' ? t('freshness.unknown_reason') : record.reason;
  line.append(el('span', { class: 'freshness-state' }, reason ? t('freshness.state_reason', { state: t(LABELS[held.state]), reason })
    : t(LABELS[held.state])));
  if (record) line.append(el('span', { class: 'freshness-stated' }, t('freshness.stated', { date: record.stated })));
  const replacement = record?.replacement;
  if (replacement?.label) line.append(el('span', { part: 'freshness-replacement' }, t('freshness.new_result', { label: replacement.label })));
  if (replacement?.locator) {
    if (!replacement.label) line.append(el('span', { part: 'freshness-replacement' }, t(locatorLabel, { label: replacement.locator })));
    const open = el('button', { type: 'button', part: 'freshness-open' }, t('freshness.open'));
    open.addEventListener('click', () => openLocator(source, replacement.locator));
    line.append(open);
  }
  return line;
}

// The line of an area or a region of a surface. The kit owns the content of the place, so the line goes before it, in
// its own shadow root. The page owns the name of the place, so the kit gives the state in aria-description.
const LINES = new WeakMap();
const DESCRIPTIONS = new WeakMap();
const WATCHED = new WeakSet();
let placeCss = null;
const placeSheet = () => placeCss ??= sheet(`:host { display: block; border: ${NOT_CURRENT_EDGE}; border-radius: var(--mu-radius-2);
  padding: var(--mu-space-1) var(--mu-space-2); margin-block-end: var(--mu-space-2); }
  :host([data-state="current"]) { border-style: solid; border-width: 1px; }`);

function placeFreshness(place, value, onSession) {
  if (!WATCHED.has(place)) {
    WATCHED.add(place);
    // A statement of the page is about a result of the old session.
    const clear = () => setFreshness(place, null, show);
    onSession(place, () => { clear(); return null; }, clear);
  }
  setFreshness(place, value, show);

  function show(held) {
    LINES.get(place)?.remove();
    LINES.delete(place);
    if (!DESCRIPTIONS.has(place)) DESCRIPTIONS.set(place, place.getAttribute('aria-description'));
    const before = DESCRIPTIONS.get(place);
    if (!held) {
      if (before === null) place.removeAttribute('aria-description');
      else place.setAttribute('aria-description', before);
      DESCRIPTIONS.delete(place);
      return;
    }
    const host = document.createElement('div');
    host.dataset.muFreshness = place.dataset.muRegion ?? '';
    host.dataset.state = held.state;
    const root = host.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [freshnessSheet(), placeSheet()];
    root.append(freshnessLine(held, place));
    place.before(host);
    LINES.set(place, host);
    place.setAttribute('aria-description', before ? `${stateText(held)}. ${before}` : stateText(held));
  }
}

// The line of a place, for a test and for a replay. null if the place has no line.
export const placeLine = (place) => LINES.get(place) ?? null;

setPlaceView(placeFreshness);
