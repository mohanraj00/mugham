// The shared parts of an update of a mounted form or grid (catalog/README.md, "Updates of a mounted form").
import { t } from '../locale.js';
import { el, setText, sheet } from '../render/dom.js';
import { isRevision } from '../offline/queue.js';
import { isSourceKind } from '../source-kinds.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const MAX_SHOWN = 40;

export const CHOICES_CSS = sheet(`
  .base-choices { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-2); }
  .base-choices[hidden] { display: none; }
  @media (forced-colors: none) {
    .base-choices button { background: transparent; color: var(--mu-color-text); border-color: var(--mu-color-border); }
  }
`);

// The entries of a map of updates as a list of [name, entry], or null if it is not an object.
export const updateEntries = (values) => (isObject(values) ? Object.entries(values) : null);

// The first error of the shape of one update { value, revision, source }, or ''. editable tells if a person can edit the field.
export function updateError(entry, editable) {
  if (!isObject(entry) || !own(entry, 'value') || Object.keys(entry).some((key) => !['value', 'revision', 'source'].includes(key))) {
    return 'must be an object with the key value and the optional keys revision and source';
  }
  if (own(entry, 'source') && !isSourceKind(entry.source)) return 'source must be a source kind that the page declared';
  if (!own(entry, 'revision')) return '';
  if (!editable) return 'a field that a person cannot edit has no revision';
  return isRevision(entry.revision) ? '' : 'revision must be a text of 1 to 128 characters';
}

// The two choices for a draft whose base value changed. text is the new value as the field shows it.
export class BaseChoices {
  #line = el('span', {});
  #keep = el('button', { type: 'button', part: 'base-keep' });
  #use = el('button', { type: 'button', part: 'base-use' });
  node = el('div', { role: 'group', part: 'base-choices', class: 'base-choices' }, this.#line, this.#keep, this.#use);

  constructor(keep, use) {
    this.node.hidden = true;
    this.#keep.addEventListener('click', keep);
    this.#use.addEventListener('click', use);
  }

  // line is a text before the buttons, for choices that are not next to their value.
  show(label, text, line = []) {
    setText(this.#line, ...line);
    this.#line.hidden = !line.length;
    const words = String(text).length <= MAX_SHOWN && !String(text).includes('\n')
      ? t('field.use_value', { value: text }) : t('field.use_new');
    setText(this.#keep, t('field.keep_choice'));
    setText(this.#use, words);
    this.node.setAttribute('aria-label', `${label}: ${t('field.state_base_changed')}`);
    this.node.hidden = false;
  }

  hide() {
    this.node.hidden = true;
  }

  focus() {
    this.#keep.focus();
  }
}
