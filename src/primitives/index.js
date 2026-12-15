// The primitives: text, button, the fields of src/primitives/fields.js, stack and grid. Each one has a contract in catalog/.
import { MuElement } from './base.js';
import { ReadMoreElement, READ_MORE_CSS } from './read-more.js';
import { t } from '../locale.js';
import { BOUND_VALUES } from '../render/bind.js';
import { el, sheet } from '../render/dom.js';
import { FieldElement, MuChoiceField, MuDateField, MuField, MuLongTextField, MuNumberField, MuToggleField } from './fields.js';
import { MuDateRangeField, MuDateTimeField, MuTimeField } from './date-time-fields.js';
import { MuMultiChoiceField } from './multi-choice-field.js';
import { MuRangeField } from './range-field.js';
import { MuRichTextField } from './rich-text-field.js';
import { MuSelectField } from './select-field.js';
import { MuQuantityField, MuYesNoField } from './typed-fields.js';
import { MuFieldGroup } from './field-group.js';
import { watchConnect } from '../session.js';

export { FieldElement, MuChoiceField, MuDateField, MuField, MuLongTextField, MuMultiChoiceField, MuNumberField, MuRangeField, MuRichTextField, MuSelectField, MuToggleField };
export { MuDateRangeField, MuDateTimeField, MuTimeField };
export { MuQuantityField, MuYesNoField };
export { MuFieldGroup };

export const FIELDS = Object.freeze({
  field: ['mu-field', MuField],
  'rich-text-field': ['mu-rich-text-field', MuRichTextField],
  'long-text-field': ['mu-long-text-field', MuLongTextField],
  'number-field': ['mu-number-field', MuNumberField],
  'date-field': ['mu-date-field', MuDateField],
  'choice-field': ['mu-choice-field', MuChoiceField],
  'toggle-field': ['mu-toggle-field', MuToggleField],
  'range-field': ['mu-range-field', MuRangeField],
  'select-field': ['mu-select-field', MuSelectField],
  'multi-choice-field': ['mu-multi-choice-field', MuMultiChoiceField],
  'date-range-field': ['mu-date-range-field', MuDateRangeField],
  'time-field': ['mu-time-field', MuTimeField],
  'date-time-field': ['mu-date-time-field', MuDateTimeField],
  'quantity-field': ['mu-quantity-field', MuQuantityField],
  'yes-no-field': ['mu-yes-no-field', MuYesNoField],
  'field-group': ['mu-field-group', MuFieldGroup],
});

const GAPS = { small: 'var(--mu-space-1)', medium: 'var(--mu-space-2)', large: 'var(--mu-space-4)' };
const COLUMNS = { narrow: 'var(--mu-size-column-narrow)', medium: 'var(--mu-size-column-medium)', wide: 'var(--mu-size-column-wide)' };

export class MuText extends ReadMoreElement {
  static component = 'text';
  static styles = [READ_MORE_CSS, sheet(`
    :host { display: inline; color: var(--mu-color-text); font: var(--mu-type-body); }
    .strong { font-weight: var(--mu-type-weight-strong); }
    .caption { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    @media (forced-colors: active) { :host, .caption { color: CanvasText; } }
  `)];

  state(data) {
    return data.text === '' ? 'empty' : 'default';
  }

  render(data) {
    return this.readMore(el('span', { part: 'text', class: data.variant ?? 'body' }, data.text), data.clamp);
  }
}

export class MuButton extends MuElement {
  static component = 'button';
  static focus = true;
  static styles = [sheet(`
    :host { display: inline-block; }
    button {
      font: var(--mu-type-body); min-height: var(--mu-size-control); min-width: var(--mu-size-control);
      padding: var(--mu-space-2) var(--mu-space-3); border-radius: var(--mu-radius-2);
      border: 1px solid var(--mu-color-accent); background: var(--mu-color-accent); color: var(--mu-color-on-accent);
      cursor: pointer;
    }
    button.secondary { background: var(--mu-color-surface); color: var(--mu-color-accent); border-color: var(--mu-color-border); }
    @media (forced-colors: active) {
      button, button.secondary { background: ButtonFace; color: ButtonText; border-color: ButtonText; forced-color-adjust: none; }
    }
  `)];

  state(data) {
    return data.disabled ? 'disabled' : 'default';
  }

  render(data) {
    const button = el('button', { type: 'button', part: 'button', class: data.emphasis ?? 'primary' }, data.label);
    button.disabled = Boolean(data.disabled);
    // The button only tells the code that contains it. It never sends an action.
    button.addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('mu-press', { bubbles: true, composed: true }));
    });
    return [button];
  }
}

// Below this width, a layout part shows its children in one column. The kit declares the width, so a fill never
// gives a breakpoint (docs/contracts/composition.md, "Responsive default").
export const ONE_COLUMN_REM = 30;

const CAPTION_CSS = sheet(`
  [part="caption"] { margin: 0 0 var(--mu-space-2); font: var(--mu-type-caption); color: var(--mu-color-text-muted); overflow-wrap: anywhere; }
  [part="model-mark"] { border: 1px dashed var(--mu-color-border); border-radius: var(--mu-radius-2); padding: 0 var(--mu-space-1); }
`);

// A layout part: a stack or a grid. It puts the density of the fill on the host, so that the host and its children
// use the density tokens, and it shows one column below the declared width.
class LayoutElement extends MuElement {
  #observer = null;

  connectedCallback() {
    this.#observe();
  }

  disconnectedCallback() {
    this.#observer?.disconnect();
    this.#observer = null;
  }

  refuse(errors) {
    delete this.dataset.muDensity;
    super.refuse(errors);
  }

  rendered() {
    const density = this.fill?.data?.density;
    if (density) this.dataset.muDensity = density;
    else delete this.dataset.muDensity;
    if (this.isConnected) this.#observe();
    this.#fit();
  }

  // In a surface with bound values, the label is visible model text, with its mark. Else it is only the accessible name.
  caption({ label }) {
    return this[BOUND_VALUES] ? [el('p', { part: 'caption' }, el('span', { part: 'model-mark' }, t('bound.model_text')), ' ', label)] : [];
  }

  #observe() {
    if (this.#observer || typeof ResizeObserver !== 'function') return;
    this.#observer = new ResizeObserver(() => this.#fit());
    this.#observer.observe(this);
  }

  #fit() {
    const layout = this.shadowRoot.querySelector('[part="layout"]');
    if (!layout || !this.isConnected) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const width = this.getBoundingClientRect().width;
    layout.classList.toggle('one-column', width > 0 && width < ONE_COLUMN_REM * rem);
  }
}

export class MuStack extends LayoutElement {
  static component = 'stack';
  static styles = [CAPTION_CSS, sheet(`
    :host { display: block; }
    .layout { display: flex; flex-direction: column; }
    .layout.row { flex-direction: row; flex-wrap: wrap; }
    .layout.row.one-column { display: grid; grid-template-columns: minmax(0, 1fr); }
  `)];

  render(data) {
    const layout = el('div', { role: 'group', 'aria-label': data.label, part: 'layout', class: 'layout ' + (data.direction ?? 'column') },
      document.createElement('slot'));
    layout.style.gap = GAPS[data.gap ?? 'medium'];
    return [...this.caption(data), layout];
  }
}

export class MuGrid extends LayoutElement {
  static component = 'grid';
  static styles = [CAPTION_CSS, sheet(`
    :host { display: block; }
    .layout { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, var(--column)), 1fr)); }
    .layout.one-column { grid-template-columns: minmax(0, 1fr); }
  `)];

  render(data) {
    const layout = el('div', { role: 'group', 'aria-label': data.label, part: 'layout', class: 'layout' },
      document.createElement('slot'));
    layout.style.gap = GAPS[data.gap ?? 'medium'];
    layout.style.setProperty('--column', COLUMNS[data.min_column ?? 'medium']);
    return [...this.caption(data), layout];
  }
}

export function define(registry = customElements) {
  for (const [name, element] of [['mu-text', MuText], ['mu-button', MuButton], ...Object.values(FIELDS),
    ['mu-stack', MuStack], ['mu-grid', MuGrid]]) {
    if (!registry.get(name)) registry.define(name, watchConnect(element));
  }
}
