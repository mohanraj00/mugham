// A table of text. The application or the service gives each row status. Instead of rows, a fill can name a
// source that the page bound in code. Then a person can sort, filter, group, page and open the rows (mohanraj00/mugham#278).
import { t } from '../locale.js';
import { MuElement } from '../primitives/base.js';
import { EDGE, authorLine, controlIcon, el, setText, sheet } from '../render/dom.js';
import { CONTRACTS } from '../render/registry.js';
import { openLocator, safeLocator } from '../render/locator.js';
import { CELL_CITATIONS, PLACE_ERRORS } from '../render/source.js';
import { SourceView } from '../render/source-view.js';
import { GROUP_VIEW_CSS, groupSelect, sourceViewRows } from '../render/group-view.js';
import { checkFollowUp, followUpButton, refText } from '../render/follow-up-view.js';

const FOLLOW_UP_SOURCE = 'data.follow_up: a table gives a follow-up only with a source that has a key column';

// The check of the follow-up of a table with a source, for the bindings at or above node. A row of a follow-up has the
// shown columns and the key column.
function followUpAt(node, data, key) {
  if (!data.follow_up) return { errors: [], slots: [] };
  return key ? checkFollowUp(node, data.follow_up, [...data.source.columns, key]) : { errors: [FOLLOW_UP_SOURCE], slots: [] };
}

const sorted = (column, order) => (order === 'ascending' ? t('table.sorted_ascending', { column }) : t('table.sorted_descending', { column }));

// The parts of a table. In the row layout, CSS changes the display of the table elements, and a browser can then drop
// their roles. Thus each element states its role. The first cell names its row, and each value has its column name.
function tableParts(byRow) {
  const role = (name) => (byRow ? { role: name } : {});
  return {
    table: (label, headers, body) => {
      if (byRow) body.setAttribute('role', 'rowgroup');
      return el('table', role('table'), el('caption', {}, label),
        el('thead', role('rowgroup'), el('tr', role('row'), ...headers)), body);
    },
    head: (...content) => el('th', { scope: 'col', ...role('columnheader') }, ...content),
    row: (name, ...cells) => el('tr', byRow ? { role: 'row', 'aria-label': name || null } : {}, ...cells),
    cell: (label, first, text, ...more) => {
      if (!byRow) return el('td', {}, text, ...more);
      const value = text === '' ? el('span', { class: 'no-value' }, t('common.no_value')) : text;
      const name = el('span', { part: 'column-name' }, t('table.column_name', { column: label }), ' ');
      return first ? el('th', { scope: 'row', role: 'rowheader' }, name, value, ...more) : el('td', { role: 'cell' }, name, value, ...more);
    },
    control: (attributes, ...content) => el('td', { ...attributes, ...role('cell') }, ...content),
  };
}

export class MuTable extends MuElement {
  static component = 'table';
  static styles = [sheet(`
    :host { display: block; min-width: 0; }
    /* A long table scrolls in this area, and the column headers stay in view. */
    .table { overflow: auto; max-block-size: 30rem; color: var(--mu-color-text); background: var(--mu-color-surface); font: var(--mu-type-body); }
    table { border-collapse: separate; border-spacing: 0; width: max-content; min-width: max(100%, 24rem); }
    /* Each column takes the width of its text, so short cell text stays on one line with each font. A column keeps
       at least half of the narrow column size, and a long text wraps at the wide column size. If the columns need
       more than the element, the table scrolls in the table area, and the page does not scroll to the side. */
    th, td { min-width: calc(var(--mu-size-column-narrow) / 2); max-width: var(--mu-size-column-wide); }
    caption { text-align: start; font-weight: var(--mu-type-weight-strong); padding: var(--mu-space-2) var(--mu-space-3); }
    th, td { text-align: start; vertical-align: top; overflow-wrap: anywhere;
      padding: var(--mu-space-2) var(--mu-space-3); border-bottom: 1px solid ${EDGE}; }
    th { font-weight: var(--mu-type-weight-strong); }
    thead th { position: sticky; inset-block-start: 0; z-index: 1; background: var(--mu-color-surface-subtle);
      font: var(--mu-type-caption); font-weight: var(--mu-type-weight-strong); color: var(--mu-color-text-muted);
      vertical-align: middle; padding-block: var(--mu-space-1); }
    /* The sort control is the header text with a small sort mark. It has no frame.
       Its negative margin puts its padding in the cell padding, so its maximum width includes that margin. */
    thead button { display: inline-flex; align-items: center; gap: var(--mu-space-1); font: inherit; color: inherit;
      background: transparent; border: 0; border-radius: var(--mu-radius-1); margin-inline: calc(-1 * var(--mu-space-1));
      min-height: var(--mu-size-control); min-width: var(--mu-size-control); padding: 0 var(--mu-space-1); cursor: pointer;
      overflow-wrap: anywhere; max-width: calc(100% + 2 * var(--mu-space-1)); text-align: start; }
    thead button:hover { color: var(--mu-color-text); }
    .sort-mark { display: inline-flex; flex: none; opacity: 0.45; }
    .sort-mark .icon { inline-size: calc(var(--mu-size-icon) * 0.875); block-size: calc(var(--mu-size-icon) * 0.875); }
    th[aria-sort] { color: var(--mu-color-text); }
    th[aria-sort] .sort-mark, thead button:hover .sort-mark, thead button:focus-visible .sort-mark { opacity: 1; }
    p { margin: var(--mu-space-2) var(--mu-space-3); overflow-wrap: anywhere; }
    .view-controls { display: flex; flex-wrap: wrap; align-items: center; gap: var(--mu-space-2); padding: var(--mu-space-2) var(--mu-space-3); }
    .view-controls:empty { display: none; }
    .view-control { display: inline-flex; align-items: center; gap: var(--mu-space-1); font: var(--mu-type-caption); }
    .view-controls select, .view-controls button { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    [part="follow-up"] { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    /* The citation of one cell: a button after the cell text, and one area below the table. */
    [part="cite"] { font: var(--mu-type-caption); min-height: var(--mu-size-control); min-width: var(--mu-size-control);
      margin-inline-start: var(--mu-space-1); }
    [part="cite-panel"] { display: flex; flex-direction: column; gap: var(--mu-space-1); padding: var(--mu-space-2) var(--mu-space-3);
      border-block-start: 1px solid var(--mu-color-border); }
    [part="cite-panel"][hidden] { display: none; }
    [part="cite-panel"] p { margin: 0; }
    [part="cite-panel"] .cite-actions { display: flex; flex-wrap: wrap; gap: var(--mu-space-2); }
    [part="cite-panel"] button { font: inherit; min-height: var(--mu-size-control); min-width: var(--mu-size-control); }
    [part="follow-up"][aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
    .view-controls [aria-disabled="true"] { opacity: 0.5; cursor: not-allowed; }
    .muted { font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
    /* The author stays in view at the bottom of the scroll area. */
    [part="authorship"] { position: sticky; inset-block-end: 0; inset-inline-start: 0; margin: 0;
      padding: var(--mu-space-2) var(--mu-space-3); background: var(--mu-color-surface); }
    /* The row layout (data.narrow is rows): below 32rem, each row is a group of column names and values. The header row
       holds the sort controls. A header with no control stays for a screen reader only. */
    [part="column-name"], .no-value { display: none; }
    tbody th { font-weight: inherit; }
    .by-row { container-type: inline-size; }
    @container (max-width: 32rem) {
      .by-row table { width: 100%; min-width: 0; }
      .by-row :is(table, caption, thead, tbody, tr, th, td) { display: block; }
      .by-row :is(th, td) { min-width: 0; max-width: none; border-bottom: 0; }
      .by-row thead tr { display: flex; flex-wrap: wrap; padding-inline: var(--mu-space-3); background: var(--mu-color-surface-subtle); }
      .by-row thead th { position: static; padding: 0 var(--mu-space-2) 0 0; }
      .by-row thead th:not(:has(button)) { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden;
        clip-path: inset(50%); white-space: nowrap; }
      .by-row tbody tr { padding-block: var(--mu-space-2); border-bottom: 1px solid ${EDGE}; }
      .by-row tbody :is(th, td) { padding-block: var(--mu-space-1); }
      .by-row tbody th { font-weight: var(--mu-type-weight-strong); }
      .by-row [part="column-name"] { display: inline; font: var(--mu-type-caption); color: var(--mu-color-text-muted); }
      .by-row .no-value { display: inline; color: var(--mu-color-text-muted); }
    }
    @media (forced-colors: active) {
      .by-row tbody tr { border-color: CanvasText; }
      .by-row [part="column-name"], .by-row .no-value { color: CanvasText; }
      .table, .muted { color: CanvasText; background: Canvas; }
      th, td { border-color: CanvasText; }
      thead th { background: Canvas; }
      thead th { color: CanvasText; }
      thead button { color: ButtonText; background: ButtonFace; }
      /* The sort control has no border, so hover shows a line, as a summary does. */
      thead button:hover:not(:focus-visible) { outline: 1px solid Highlight; outline-offset: -1px; }
      .sort-mark { opacity: 1; }
    }
  `), GROUP_VIEW_CSS];

  static [PLACE_ERRORS](data, place, declared) {
    return declared ? followUpAt(place, data, declared.key).errors : [];
  }

  #source = new SourceView(this, CONTRACTS.table?.data.source?.operations ?? [], {
    show: (result) => this.#showSource(result),
    fail: (errors) => this.refuse(errors),
    wait: () => this.#waitSource(),
    label: (name) => this.#label(name),
    check: (declared) => this.#sourceErrors(declared),
    groupSelect: (...options) => groupSelect(...options),
    showsKey: () => Boolean(this.fill.data.follow_up),
  });
  #paint = null;
  // The key column of the source and the template slots of the follow-up, after the source check.
  #key = null;
  #slots = [];
  #clear = null;

  // The contract format cannot compare a row length, a status or a sort key with another field.
  check(data) {
    if (!data.columns.length) return ['data.columns: at least one column is required'];
    if (data.source) {
      const errors = [];
      if (data.source.columns.length !== data.columns.length) {
        errors.push('data.columns: the column count must equal the count of data.source.columns');
      }
      for (const key of ['sort_key', 'sort_direction', 'status_values']) {
        if (data[key] !== undefined) errors.push(`data.${key}: a table with a source sorts with data.source.view and has no status`);
      }
      return errors;
    }
    if (data.follow_up) return [FOLLOW_UP_SOURCE];
    if (data.sort_key !== undefined && data.sort_key >= data.columns.length) return ['data.sort_key: the column does not exist'];
    if (data.sort_direction !== undefined && data.sort_key === undefined) return ['data.sort_direction: a sort key is required'];
    const statuses = new Set(data.status_values ?? []);
    const errors = [];
    data.rows.forEach((row, index) => {
      if (row.data.cells.length !== data.columns.length) {
        errors.push(`data.rows[${index}].data.cells: the cell count must equal the column count`);
      }
      if (row.data.status !== undefined && !statuses.has(row.data.status)) {
        errors.push(`data.rows[${index}].data.status: the status is not in status_values`);
      }
    });
    return errors;
  }

  state(data) {
    if (data.source) return 'loading';
    return data.rows.length ? 'default' : 'empty';
  }

  connectedCallback() {
    if (this.fill?.data.source) this.#source.open(this.fill.data.source);
  }

  disconnectedCallback() {
    this.#source.suspend();
  }

  rendered() {
    this.#source.open(this.fill?.data.source ?? null);
  }

  refuse(errors) {
    this.#source.close();
    this.#paint = null;
    super.refuse(errors);
  }

  // The binding of the follow-up is above the element.
  #sourceErrors({ key }) {
    this.#key = key ?? null;
    const { errors, slots } = followUpAt(this, this.fill.data, key);
    this.#slots = slots;
    return errors;
  }

  // The label of a source column is the label at the same index in data.columns.
  #label(name) {
    const data = this.fill?.data;
    const index = data?.source?.columns.indexOf(name) ?? -1;
    return index >= 0 ? data.columns[index] : name;
  }

  #waitSource() {
    if (!this.#clear) return;
    this.#clear();
    this.dataset.state = 'loading';
  }

  #showSource(result) {
    if (!this.#paint || !this.fill) return;
    this.dataset.state = result.page.total || result.groups?.length ? 'default' : 'empty';
    this.#paint(result);
  }

  render(data) {
    this.#paint = null;
    this.#clear = null;
    if (data.source) return this.#renderSource(data);
    let key = data.sort_key;
    let direction = data.sort_direction ?? 'ascending';
    const hasStatus = Boolean(data.status_values?.length);
    const byRow = data.narrow === 'rows';
    const parts = tableParts(byRow);
    const body = el('tbody');
    const announcement = el('p', { class: 'muted', role: 'status', 'aria-live': 'polite', part: 'sort-status' });
    const headers = data.columns.map((label, index) => {
      const mark = el('span', { class: 'sort-mark', part: 'sort-mark' });
      const button = el('button', { type: 'button' }, label, mark);
      button.addEventListener('click', () => {
        direction = key === index && direction === 'ascending' ? 'descending' : 'ascending';
        key = index;
        update();
      });
      return parts.head(button);
    });
    // A sort changes only the rows and the sort attributes. The focused header button stays in place.
    const update = () => {
      headers.forEach((header, index) => {
        if (index === key) header.setAttribute('aria-sort', direction);
        else header.removeAttribute('aria-sort');
        const name = index !== key ? 'sort-none' : direction === 'ascending' ? 'sort-up' : 'sort-down';
        header.querySelector('.sort-mark').replaceChildren(controlIcon(name));
      });
      const rows = data.rows.map((row, index) => ({ row, index }));
      if (key !== undefined) rows.sort((a, b) => {
        const left = a.row.data.cells[key];
        const right = b.row.data.cells[key];
        const order = left < right ? -1 : left > right ? 1 : 0;
        return (direction === 'ascending' ? order : -order) || a.index - b.index;
      });
      body.replaceChildren(...rows.map(({ row }) => parts.row(row.data.cells[0],
        ...row.data.cells.map((value, index) => parts.cell(data.columns[index], index === 0, value)),
        hasStatus ? parts.cell(t('table.status'), false, row.data.status ?? '') : null)));
      setText(announcement, key === undefined ? '' : sorted(data.columns[key], direction));
    };
    update();
    return [el('div', { class: byRow ? 'table by-row' : 'table', role: 'group', 'aria-label': data.label, tabindex: '0', part: 'table' },
      parts.table(data.label, [...headers, hasStatus ? parts.head(t('table.status')) : null], body),
      data.rows.length ? null : el('p', { part: 'empty' }, t('table.none')), announcement,
      el('p', { class: 'muted', part: 'authorship' }, authorLine(this.fill.slots.authorship)))];
  }

  // The rows come from the bound source. A header sorts with a view change, and the controls filter and page.
  // A change never calls the model and never fetches again.
  #renderSource(data) {
    const names = data.source.columns;
    const sorts = this.#source.operations.includes('sort');
    const byRow = data.narrow === 'rows';
    const parts = tableParts(byRow);
    const body = el('tbody');
    const empty = el('p', { part: 'empty' }, t('table.none_filter'));
    empty.hidden = true;
    const announcement = el('p', { class: 'muted', role: 'status', 'aria-live': 'polite', part: 'sort-status' });
    const headers = data.columns.map((label, index) => {
      if (!sorts) return parts.head(label);
      const mark = el('span', { class: 'sort-mark', part: 'sort-mark' });
      const button = el('button', { type: 'button' }, label, mark);
      button.addEventListener('click', () => {
        const view = this.#source.view;
        if (!view) return;
        const order = view.sort?.column === names[index] && view.sort.order === 'ascending' ? 'descending' : 'ascending';
        const next = { ...view, sort: { column: names[index], order } };
        if (next.page) next.page = { ...next.page, index: 0 };
        this.#source.change(next);
      });
      return parts.head(button);
    });
    const followUp = data.follow_up;
    const detailsHeader = parts.head(t('table.row_details'));
    const component = refText(data.label);
    // The citation of one cell (docs/guides/adaptive.md, "Cite a cell of a source"). The page gives the entries, so a
    // fill cannot add one. One citation is open at a time, and it stays open after a view change.
    const panel = el('div', { part: 'cite-panel', role: 'region', tabindex: '-1', id: 'cite-panel' });
    panel.hidden = true;
    let opened = null;
    const group = el('div', { class: byRow ? 'table by-row' : 'table', role: 'group', 'aria-label': data.label, tabindex: '0', part: 'table' });
    const closeCitation = (focus) => {
      const button = opened?.button;
      opened = null;
      panel.hidden = true;
      panel.replaceChildren();
      panel.removeAttribute('aria-label');
      button?.setAttribute('aria-expanded', 'false');
      // A view change can remove the row of the button. Then the focus goes to the table, which stays in the page.
      if (focus) (button?.isConnected ? button : group).focus();
    };
    const showCitation = (citation, name, place) => {
      opened?.button.setAttribute('aria-expanded', 'false');
      opened = place;
      place.button.setAttribute('aria-expanded', 'true');
      const open = el('button', { type: 'button', part: 'open', 'aria-label': t('source.open_name', { source: citation.source }) }, t('source.open'));
      open.addEventListener('click', () => openLocator(open, citation.locator));
      const close = el('button', { type: 'button', part: 'cite-close' }, t('table.cite_close'));
      close.addEventListener('click', () => closeCitation(true));
      panel.setAttribute('aria-label', name);
      panel.replaceChildren(el('p', { class: 'muted' }, name), el('p', { part: 'citation' }, t('source.name', { source: citation.source })),
        el('p', { class: 'muted', part: 'locator' }, safeLocator(citation.locator)?.href ?? citation.locator),
        el('div', { class: 'cite-actions' }, open, close));
      panel.hidden = false;
      panel.focus();
    };
    const citeButton = (citation, column, rowKey) => {
      const name = t('table.cite_name', { column: this.#label(column), row: String(this.#source.text(this.#key, rowKey)) });
      const button = el('button', { type: 'button', part: 'cite', 'aria-expanded': 'false', 'aria-controls': 'cite-panel', 'aria-label': name },
        t('table.cite'));
      const place = { key: rowKey, column, button };
      if (opened && opened.key === rowKey && opened.column === column) {
        opened = place;
        button.setAttribute('aria-expanded', 'true');
      }
      button.addEventListener('click', () => {
        if (opened?.button === button) closeCitation(true);
        else showCitation(citation, name, place);
      });
      return button;
    };
    // A view row has the shown columns. The key of the row comes from the keys of the view.
    const cells = (row, rowKey) => {
      const cites = row[CELL_CITATIONS];
      const tds = names.map((column, index) => {
        const cell = parts.cell(data.columns[index], index === 0, this.#source.text(column, row[column]));
        if (cites?.[column]) cell.append(' ', citeButton(cites[column], column, rowKey));
        return cell;
      });
      if (!followUp) return tds;
      const value = { ...Object.fromEntries(names.map((column) => [column, row[column]])), [this.#key]: rowKey };
      // The event has the raw key, and the name of the button has the key as the row shows it.
      tds.push(parts.control({ part: 'follow-up-cell' }, followUpButton(this, followUp, () => this.#slots, value, { component, row: refText(String(rowKey)) },
        refText(String(this.#source.text(this.#key, rowKey))))));
      return tds;
    };
    this.#clear = () => {
      body.replaceChildren();
      empty.hidden = true;
      closeCitation(false);
    };
    this.#paint = (result) => {
      const sort = this.#source.view?.sort;
      if (sorts) headers.forEach((header, index) => {
        const order = sort?.column === names[index] ? sort.order : null;
        if (order) header.setAttribute('aria-sort', order);
        else header.removeAttribute('aria-sort');
        header.querySelector('.sort-mark').replaceChildren(controlIcon(!order ? 'sort-none' : order === 'ascending' ? 'sort-up' : 'sort-down'));
      });
      const canExpand = this.#source.canExpand;
      // In the row layout, the name of the row comes first, so the detail button is the last cell.
      if (!canExpand) detailsHeader.remove();
      else if (byRow) headers[0].parentElement.append(detailsHeader);
      else headers[0].before(detailsHeader);
      const rendered = sourceViewRows(this.#source, result, {
        columns: names.map((name, index) => ({ name, label: data.columns[index] })),
        width: names.length + Number(Boolean(followUp)) + Number(canExpand),
        row: (values, key) => parts.row(this.#source.text(names[0], values[names[0]]), ...cells(values, key)),
        expandCell: canExpand ? (line, cell) => (byRow ? line.append(cell) : line.prepend(cell)) : null,
      });
      // The group rows, the detail rows and the detail buttons come from the shared code of a source view.
      if (byRow) for (const line of rendered.lines) {
        line.setAttribute('role', 'row');
        for (const cell of line.querySelectorAll('td:not([role])')) cell.setAttribute('role', 'cell');
      }
      body.replaceChildren(...rendered.lines);
      rendered.restore();
      empty.hidden = result.page.total > 0 || Boolean(result.groups?.length);
      setText(announcement, sort ? sorted(this.#label(sort.column), sort.order) : '');
    };
    group.append(parts.table(data.label, [...headers, followUp ? parts.head(followUp.label) : null], body),
    panel, empty, this.#source.status, announcement,
    el('p', { class: 'muted', part: 'authorship' }, authorLine(this.fill.slots.authorship)));
    return [this.#source.bar, group];
  }
}
