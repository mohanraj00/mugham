// Shared controls and rows for a table and a read-only grid backed by a source.
import { t } from '../locale.js';
import { el, sheet } from './dom.js';

export const GROUP_VIEW_CSS = sheet(`
  [part="group"] { max-inline-size: 100%; }
  [part="group-toggle"], [part="expand"] {
    min-block-size: var(--mu-size-control); min-inline-size: var(--mu-size-control);
    padding-inline: var(--mu-space-2); border: 1px solid var(--mu-color-border);
    border-radius: var(--mu-radius-1); color: var(--mu-color-text); background: var(--mu-color-surface);
    font: inherit; text-align: start; overflow-wrap: anywhere; cursor: pointer;
  }
  [part="group-toggle"] { max-inline-size: min(100%, 16rem); font-weight: var(--mu-type-weight-strong); }
  [part="group-toggle"] > span { margin-inline-end: var(--mu-space-1); }
  [part="group-toggle"]:dir(rtl) > [aria-hidden="true"] { display: inline-block; transform: scaleX(-1); }
  [part="group"] { scroll-margin-block: var(--mu-space-2); }
  [part="expand"], [part="group-toggle"] { scroll-margin-block: calc(var(--mu-size-control) + var(--mu-space-3)); }
  .group-row > td, .row-details > td { background: var(--mu-color-surface-subtle); }
  .row-details dl { margin: 0; max-inline-size: min(100%, 16rem); overflow-wrap: anywhere; }
  .row-details dt { font-weight: var(--mu-type-weight-strong); }
  .row-details dd { margin: 0 0 var(--mu-space-1); }
  .row-details dd:last-child { margin-block-end: 0; }
  @media (forced-colors: active) {
    [part="group-toggle"], [part="expand"] { background: ButtonFace; color: ButtonText; border-color: ButtonText; }
    :is([part="group-toggle"], [part="expand"]):hover { border-color: Highlight; }
    .group-row > td, .row-details > td { background: Canvas; }
  }
`);

const controlIds = new WeakMap();

// The Group by select of a component that declares the operation group.
export function groupSelect(...options) {
  return el('select', { part: 'group', 'aria-label': t('table.group_by') }, ...options);
}

function wideCell(columnCount, child) {
  const cell = el('td', {}, child);
  cell.colSpan = columnCount;
  return cell;
}

function groupHeader(source, group, width, control) {
  const { value, count, collapsed } = group;
  const label = t('table.group', { value: value === null ? t('common.no_value') : source.text(source.view.group.column, value), count });
  const expanded = String(!collapsed);
  const button = control(value, { part: 'group-toggle', 'aria-label': label, 'aria-expanded': expanded }, () => {
    const view = source.view;
    const values = new Set((view.group.collapsed ?? []).map((item) => item === '' ? null : item));
    if (collapsed) values.delete(value);
    else values.add(value);
    source.change({ ...view, group: { column: view.group.column, collapsed: [...values] } });
  }, el('span', { 'aria-hidden': 'true' }, collapsed ? '▸' : '▾'), label);
  return el('tr', { class: 'group-row', 'aria-label': label, 'aria-expanded': expanded }, wideCell(width, button));
}

// Insert full-width headers and detail rows among the normal rows. The renderer gives each
// row in result order. After the caller mounts the rows, restore focus by group value or row key.
export function sourceViewRows(source, result, { columns, width, row, expandCell }) {
  const active = source.bar.getRootNode().activeElement;
  const before = controlIds.get(active);
  const group = source.bar.querySelector('[part="group"]');
  const current = () => source.bar.contains(group);
  let nextFocus;
  const control = (id, attributes, press, ...content) => {
    const { part } = attributes;
    const button = el('button', { type: 'button', ...attributes }, ...content);
    // A replay has only the rows of the start page, so its Group by select is disabled, and these controls also.
    button.disabled = group?.disabled === true;
    controlIds.set(button, { part, id });
    if (before?.part === part && before.id === id) nextFocus = button;
    button.addEventListener('click', () => {
      if (button.isConnected && current()) press();
    });
    return button;
  };

  const view = source.view;
  const lines = [];
  let index = 0;
  const append = () => {
    const values = result.rows[index];
    const key = result.keys?.[index];
    const line = row(values, key, index);
    lines.push(line);
    if (expandCell) {
      const open = result.expanded !== null && view.expand?.key === key;
      const id = `row-details-${index}`;
      const name = source.text(source.columns.key, key);
      const button = control(key, { part: 'expand', 'aria-label': name ? t('table.details_name', { key: name }) : t('table.details_empty'),
        'aria-expanded': String(open), 'aria-controls': open ? id : null }, () => {
        const { expand, ...rest } = source.view;
        source.change(open ? rest : { ...rest, expand: { key } });
      }, t('table.details'));
      expandCell(line, el('td', {}, button));
      if (open) {
        const fields = columns.filter(({ name }) => name !== source.columns.key);
        const detail = fields.length ? el('dl', { id }, ...fields.flatMap(({ name, label }) =>
          [el('dt', {}, label), el('dd', {}, source.text(name, result.expanded[name]) || t('common.no_value'))])) : el('p', { id }, t('table.no_columns'));
        lines.push(el('tr', { class: 'row-details' }, wideCell(width, detail)));
      }
    }
    index += 1;
  };
  if (result.groups) {
    for (const group of result.groups) {
      lines.push(groupHeader(source, group, width, control));
      for (const _ of group.rows) append();
    }
  } else {
    for (const _ of result.rows) append();
  }
  return { lines, restore: () => {
    if (before && current()) (nextFocus ?? group).focus();
  } };
}
