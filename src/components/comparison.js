// Two to four named choices in a table, with the difference of each value from the base choice (mohanraj00/mugham#349).
// The page gives each value and each difference. The kit calculates nothing.
import { t } from '../locale.js';
import { MuElement } from '../primitives/base.js';
import { authorLine, el, sheet } from '../render/dom.js';
import { BOUND_VALUES } from '../render/bind.js';
import { openLocator, safeLocator } from '../render/locator.js';

// The checks that the contract cannot express. The shown data has the value and the label of each binding.
export function comparisonErrors(data) {
  const errors = [];
  const { choices } = data;
  if (!choices.includes(data.base)) errors.push('data.base: must name a choice');
  if (data.pick !== undefined && !choices.includes(data.pick)) errors.push('data.pick: must name a choice');
  for (const field of ['pick_label', 'pick_reason']) {
    if (data[field] !== undefined && data.pick === undefined) errors.push(`data.${field}: needs a choice in pick`);
  }
  if (data.pick_reason_label !== undefined && data.pick_reason === undefined) errors.push('data.pick_reason_label: needs a reason in pick_reason');
  const base = choices.indexOf(data.base);
  for (const [row, { data: line }] of data.rows.entries()) {
    const at = `data.rows[${row}].data`;
    if (line.cells.length !== choices.length) {
      errors.push(`${at}.cells: must have one cell for each choice, ${choices.length} in all`);
      continue;
    }
    for (const [index, { data: cell }] of line.cells.entries()) {
      const where = `${at}.cells[${index}].data`;
      if (cell.label !== undefined && cell.label !== line.label) errors.push(`${where}.label: must be the label of the row, or absent`);
      if (cell.difference !== undefined && index === base) errors.push(`${where}.difference: the base choice has no difference`);
      if (cell.difference !== undefined && cell.missing !== undefined) errors.push(`${where}.difference: a value that is not known has no difference`);
      if (cell.difference_label !== undefined && cell.difference === undefined) errors.push(`${where}.difference_label: needs a difference`);
    }
  }
  return errors;
}

export class MuComparison extends MuElement {
  static component = 'comparison';
  static styles = [sheet(`
    :host { display: block; container-type: inline-size; color: var(--mu-color-text); font: var(--mu-type-body); }
    .comparison { display: grid; gap: var(--mu-space-2); min-width: 0; }
    [part="title"] { margin: 0; font-weight: var(--mu-type-weight-strong); }
    .pick-line, [part="authorship"] { margin: 0; overflow-wrap: anywhere; }
    [part="authorship"], .muted { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
    [part="pick"], [part="base"] {
      display: inline-block; border: 2px solid var(--mu-color-border); border-radius: var(--mu-radius-2);
      padding: 0 var(--mu-space-1); font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong);
    }
    [part="pick"] { border-color: var(--mu-color-accent); }
    .scroll { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid var(--mu-color-border); padding: var(--mu-space-2); text-align: start; vertical-align: top;
      overflow-wrap: anywhere; }
    th[scope="col"] { font-weight: var(--mu-type-weight-strong); }
    .marks { display: flex; flex-wrap: wrap; gap: var(--mu-space-1); margin-block-start: var(--mu-space-1); }
    [part="value"], [part="difference"], [part="missing"] { display: block; }
    [part="difference"], [part="subject"], [part="unit"] { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
    [part="unit"], [part="subject"] { margin-inline-start: var(--mu-space-1); }
    [part="missing"] { font-style: italic; }
    [part="choice-name"] { display: none; font-weight: var(--mu-type-weight-strong); }
    [part="model-mark"] { color: var(--mu-color-text-muted); font: var(--mu-type-caption); }
    .source { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-1); margin: 0; }
    button { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    /* On a narrow screen, each row is a block and each value shows the name of its choice. */
    @container (max-width: 32rem) {
      table, thead, tbody, tr, th, td { display: block; }
      thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      tr { border: 1px solid var(--mu-color-border); margin-block-end: var(--mu-space-2); }
      th, td { border: 0; }
      th[scope="row"] { border-block-end: 1px solid var(--mu-color-border); }
      [part="choice-name"] { display: block; }
    }
    @media (forced-colors: active) {
      :host, [part="authorship"], .muted, [part="difference"], [part="subject"], [part="unit"], [part="model-mark"] { color: CanvasText; }
      th, td, tr, [part="base"] { border-color: CanvasText; }
      [part="pick"] { border-color: Highlight; }
    }
  `)];

  check(data) {
    return comparisonErrors(data);
  }

  render(data) {
    // In a surface or a mount with bound values, a bound value shows the full binding. Each other text that the
    // model wrote has a caption.
    const bound = this[BOUND_VALUES];
    const marked = (text) => (bound ? [el('span', { part: 'model-mark' }, t('bound.model_text')), ' ', text] : [text]);
    const shown = (path, text) => {
      const binding = bound?.get(path);
      if (!binding) return marked(text);
      return [el('span', { part: 'bound' }, binding.value,
        binding.unit ? el('span', { part: 'unit' }, binding.unit) : null,
        binding.subject ? el('span', { part: 'subject' }, binding.subject) : null),
      binding.citation ? source(binding.citation) : null];
    };
    // The marks of a choice show in its column heading, and on a narrow screen beside the name in each cell.
    const marks = (choice) => (choice === data.base || choice === data.pick ? el('span', { class: 'marks' },
      choice === data.base ? el('span', { part: 'base' }, t('comparison.base')) : null,
      choice === data.pick ? el('span', { part: 'pick' }, data.pick_label ?? t('comparison.pick')) : null) : null);
    const header = el('tr', {}, el('td', {}), ...data.choices.map((choice) => el('th', { scope: 'col', part: 'choice' }, choice, marks(choice))));
    const rows = data.rows.map(({ data: line }, row) => el('tr', {},
      el('th', { scope: 'row', part: 'label' }, line.label),
      ...line.cells.map(({ data: cell }, index) => {
        const at = `data.rows[${row}].data.cells[${index}].data`;
        const choice = data.choices[index];
        const value = cell.missing !== undefined
          ? el('span', { part: 'missing' }, t('comparison.missing', { text: cell.missing }))
          : el('span', { part: 'value' }, ...shown(`${at}.value`, cell.value));
        const difference = cell.difference === undefined ? null : el('span', { part: 'difference' },
          `${cell.difference_label ?? t('comparison.difference', { base: data.base })}: `, ...shown(`${at}.difference`, cell.difference));
        return el('td', { part: 'cell' }, el('span', { part: 'choice-name' }, choice, marks(choice)), value, difference);
      })));
    const pick = data.pick === undefined ? null : el('p', { class: 'pick-line' },
      el('span', { part: 'pick' }, data.pick_label ?? t('comparison.pick')), ' ', ...shown('data.pick', data.pick),
      data.pick_reason === undefined ? null : el('span', { part: 'pick-reason' }, '. ',
        `${data.pick_reason_label ?? t('comparison.reason')}: `, ...shown('data.pick_reason', data.pick_reason)));
    return [el('div', { class: 'comparison', role: 'group', 'aria-labelledby': 'title' },
      el('p', { part: 'title', id: 'title' }, data.title),
      pick,
      el('div', { class: 'scroll' }, el('table', { part: 'table', 'aria-labelledby': 'title' },
        el('thead', {}, header), el('tbody', {}, ...rows))),
      el('p', { part: 'authorship' }, authorLine(this.fill.slots.authorship)))];
  }
}

// The source of a bound value: its name, the address that the button opens, and the button.
function source(citation) {
  const open = el('button', { type: 'button', part: 'open', 'aria-label': t('source.open_name', { source: citation.source }) }, t('source.open'));
  open.addEventListener('click', () => openLocator(open, citation.locator));
  return el('span', { class: 'source', part: 'provenance' },
    el('span', { class: 'muted', part: 'citation' }, t('source.name', { source: citation.source })),
    el('span', { class: 'muted', part: 'locator' }, safeLocator(citation.locator)?.href ?? citation.locator), open);
}
