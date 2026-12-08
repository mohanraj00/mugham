// Group the filtered and sorted rows in order of first occurrence.
export const groupValue = (value) => value === '' || value === undefined ? null : value;

export function groupRows(rows, { column, collapsed }) {
  const closed = new Set(collapsed?.map(groupValue));
  const groups = new Map();
  for (const row of rows) {
    const value = groupValue(row[column]);
    if (!groups.has(value)) groups.set(value, { value, collapsed: closed.has(value), rows: [] });
    groups.get(value).rows.push(row);
  }
  return [...groups.values()];
}

// The key of the stored groups in the spec of a replay (src/replay/record.js). It is not an export of the kit.
export const STORED_GROUPS = Symbol('mugham stored groups');

// The groups of a replay: the stored headers in their order, each with its stored rows. A closed group has no stored row.
export const storedGroups = (groups, rows, { column }) => groups.map((group) => (
  { ...group, rows: group.collapsed ? [] : rows.filter((row) => groupValue(row[column]) === group.value) }));

// Count only open rows. Put a closed header on the page of the next open row,
// or the last page if no open row follows it.
export function pageGroups(groups, { index, size, count }) {
  const start = index * size;
  const end = start + size;
  let offset = 0;
  const page = [];
  for (const group of groups) {
    const { value, collapsed, rows } = group;
    const countRows = rows.length;
    if (collapsed) {
      if (Math.min(Math.floor(offset / size), count - 1) === index) {
        page.push({ value, collapsed, count: countRows, rows: [] });
      }
      continue;
    }
    if (offset < end && offset + countRows > start) {
      page.push({ value, collapsed, count: countRows, rows: rows.slice(Math.max(0, start - offset), end - offset) });
    }
    offset += countRows;
  }
  return page;
}
