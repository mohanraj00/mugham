// Bound data sources and the view engine (mohanraj00/mugham#278).
// The page binds each source in code. A fill names a source, its shown columns and a view state.
// The view state can only narrow the rows that the page resolved. It never contains code.

export const COLUMN_TYPES = Object.freeze(['text', 'number', 'date', 'boolean', 'enum']);
export const VIEW_OPERATIONS = Object.freeze(['sort', 'filter', 'group', 'expand', 'page']);
export const FILTER_OPERATORS = Object.freeze(['equals', 'not-equals', 'one-of', 'at-least', 'at-most', 'contains']);
export const SORT_ORDERS = Object.freeze(['ascending', 'descending']);

const NAME = /^[a-z][a-z0-9_]{0,63}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_COLUMNS = 64;
const MAX_ROWS = 10000;
const MAX_CELL = 10000;
const MAX_VALUE = 200;
const MAX_FILTERS = 8;
const MAX_CHOICES = 20;
const MAX_ENUM = 100;
const MAX_PAGE_SIZE = 100;
const MAX_PAGE_INDEX = 10000;
const MAX_DEPTH = 6;
const MAX_ITEMS = 500;
const MAX_ERRORS = 20;
const ERRORS_FULL = 'more errors are not shown';
const ORDER_OF = new Map([['ascending', 1], ['descending', -1]]);
const COMPARES = new Set(['number', 'date']);

// Text that looks like an expression, a formula, a template or a function name.
const CODE = [
  /^\s*[=+\-@]/,
  /[A-Za-z_$][\w$]*\(/,
  /=>|\$\{|\{\{|\}\}|<%|%>|<script|javascript\s*:/i,
  /&&|\|\||==|!=|<=|>=/,
  /\bfunction\s*[\w$]*\s*\(|\bnew\s+[A-Z][\w$]*\s*\(/,
  /^\s*(eval|function|constructor|prototype|__proto__|globalThis|window|document|self)\s*$/,
  /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)+$/,
];

const registry = new WeakMap();

function isPlain(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function shown(value) {
  const text = typeof value === 'string' ? value : String(value);
  return JSON.stringify(text.length > 40 ? `${text.slice(0, 40)}...` : text);
}

function isDate(value) {
  const match = typeof value === 'string' && DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

// An enum value must be one of the values that the page declares for the column.
function ofType(type, value, longest, choices) {
  if (type === 'text') return typeof value === 'string' && value.length <= longest;
  if (type === 'number') return Number.isFinite(value);
  if (type === 'date') return isDate(value);
  if (type === 'enum') return typeof value === 'string' && choices.includes(value);
  return typeof value === 'boolean';
}

const TYPE_TEXT = {
  text: (longest) => `text of ${longest} characters at most`,
  number: () => 'a finite number',
  date: () => 'a date in the form YYYY-MM-DD',
  boolean: () => 'true or false',
  enum: () => 'one of the values that the column declares',
};

export function looksLikeCode(text) {
  return typeof text === 'string' && CODE.some((pattern) => pattern.test(text));
}

function adder(errors) {
  return (error) => {
    if (errors.length < MAX_ERRORS) errors.push(error);
    else if (errors[errors.length - 1] !== ERRORS_FULL) errors.push(ERRORS_FULL);
  };
}

function columnsOf(columns) {
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > MAX_COLUMNS) {
    throw new TypeError(`columns: must be a list of 1 to ${MAX_COLUMNS} columns`);
  }
  const result = new Map();
  const choices = new Map();
  columns.forEach((column, index) => {
    const path = `columns[${index}]`;
    if (!isPlain(column)) throw new TypeError(`${path}: must be an object`);
    for (const key of Object.keys(column)) {
      if (key !== 'name' && key !== 'type' && !(key === 'values' && column.type === 'enum')) {
        throw new TypeError(`${path}.${shown(key)}: unknown key`);
      }
    }
    if (typeof column.name !== 'string' || !NAME.test(column.name)) {
      throw new TypeError(`${path}.name: must be a lowercase name of 1 to 64 characters`);
    }
    if (result.has(column.name)) throw new TypeError(`${path}.name: two columns have the name ${column.name}`);
    if (!COLUMN_TYPES.includes(column.type)) {
      throw new TypeError(`${path}.type: must be one of ${COLUMN_TYPES.join(', ')}`);
    }
    if (column.type === 'enum') {
      const values = column.values;
      if (!Array.isArray(values) || values.length < 1 || values.length > MAX_ENUM
        || !values.every((value) => typeof value === 'string' && value.length >= 1 && value.length <= MAX_VALUE)
        || new Set(values).size !== values.length) {
        throw new TypeError(`${path}.values: must be a list of 1 to ${MAX_ENUM} unique texts of 1 to ${MAX_VALUE} characters`);
      }
      choices.set(column.name, Object.freeze([...values]));
    }
    result.set(column.name, column.type);
  });
  return { types: result, choices };
}

// Give the problems of a list of rows. Each row has each declared column, and only those.
// A cell is a value of the column type or null. A key cell is never null and is unique.
export function rowErrors(source, rows) {
  const errors = [];
  const add = adder(errors);
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) {
    add(`rows: must be a list of ${MAX_ROWS} rows at most`);
    return errors;
  }
  const keys = new Set();
  rows.forEach((row, index) => {
    const path = `rows[${index}]`;
    if (!isPlain(row)) return add(`${path}: must be an object`);
    for (const name of Object.keys(row)) {
      if (!source.types.has(name)) add(`${path}.${shown(name)}: the source has no such column`);
    }
    for (const [name, type] of source.types) {
      if (!Object.hasOwn(row, name)) add(`${path}.${name}: the cell is missing`);
      else if (row[name] === null) {
        if (name === source.key) add(`${path}.${name}: the key cell cannot be null`);
      } else if (!ofType(type, row[name], MAX_CELL, source.choices.get(name))) add(`${path}.${name}: must be ${TYPE_TEXT[type](MAX_CELL)} or null`);
      else if (name === source.key) {
        if (keys.has(row[name])) add(`${path}.${name}: two rows have the key ${shown(row[name])}`);
        keys.add(row[name]);
      }
    }
  });
  return errors;
}

function frozenRows(source, rows) {
  return Object.freeze(rows.map((row) => Object.freeze(Object.fromEntries(
    [...source.types.keys()].map((name) => [name, row[name]])))));
}

function sourcesOf(root) {
  if (root === null || (typeof root !== 'object' && typeof root !== 'function')) {
    throw new TypeError('root: must be an object, for example the page element');
  }
  let sources = registry.get(root);
  if (!sources) registry.set(root, sources = new Map());
  return sources;
}

// Bind a source to a root in code. Give the rows, or an async fetch that gives the rows.
// The kit checks each row against the columns. A second bind of the same name on the same root is refused.
export function bindSource(root, name, spec) {
  const sources = sourcesOf(root);
  if (typeof name !== 'string' || !NAME.test(name)) throw new TypeError('name: must be a lowercase name of 1 to 64 characters');
  if (sources.has(name)) throw new TypeError(`name: the source ${name} is already bound on this root`);
  if (!isPlain(spec)) throw new TypeError('spec: must be an object');
  for (const key of Object.keys(spec)) {
    if (!['columns', 'key', 'rows', 'fetch'].includes(key)) throw new TypeError(`spec.${shown(key)}: unknown key`);
  }
  const { types, choices } = columnsOf(spec.columns);
  if (Object.hasOwn(spec, 'key') && !(typeof spec.key === 'string' && types.has(spec.key)
    && ['text', 'number', 'date'].includes(types.get(spec.key)))) {
    throw new TypeError('key: must name a declared column of type text, number or date');
  }
  const hasRows = Object.hasOwn(spec, 'rows');
  if (hasRows === Object.hasOwn(spec, 'fetch')) throw new TypeError('spec: give rows or fetch, and not both');
  if (!hasRows && typeof spec.fetch !== 'function') throw new TypeError('fetch: must be a function that gives a promise of rows');
  const source = {
    name,
    key: spec.key ?? null,
    types,
    choices,
    columns: Object.freeze([...types].map(([column, type]) => Object.freeze(
      choices.has(column) ? { name: column, type, values: choices.get(column) } : { name: column, type }))),
  };
  if (hasRows) {
    const errors = rowErrors(source, spec.rows);
    if (errors.length) throw new TypeError(`source ${name}: ${errors.join('; ')}`);
    source.rows = frozenRows(source, spec.rows);
  } else {
    source.fetch = spec.fetch;
  }
  sources.set(name, Object.freeze(source));
  return Object.freeze({ name, key: source.key, columns: source.columns });
}

function bound(root, name) {
  const sources = root !== null && (typeof root === 'object' || typeof root === 'function') ? registry.get(root) : undefined;
  return (typeof name === 'string' && sources?.get(name)) || null;
}

// Give the frozen rows of a bound source. A fetch result gets the same check as bound rows.
export async function resolveSource(root, name) {
  const source = bound(root, name);
  if (!source) throw new TypeError(`source: no source with the name ${shown(name)} is bound on this root`);
  if (source.rows) return source.rows;
  let rows;
  try {
    rows = await source.fetch();
  } catch (cause) {
    throw new Error(`source ${name}: the fetch failed`, { cause });
  }
  const errors = rowErrors(source, rows);
  if (errors.length) throw new TypeError(`source ${name}: ${errors.join('; ')}`);
  return frozenRows(source, rows);
}

function operationsOf(operations) {
  if (!Array.isArray(operations) || !operations.every((item) => VIEW_OPERATIONS.includes(item))
    || new Set(operations).size !== operations.length) {
    throw new TypeError(`operations: must be a list of unique names from ${VIEW_OPERATIONS.join(', ')}`);
  }
  return new Set(operations);
}

// Refuse values that are not plain data, and text that looks like code, at any depth.
function dataErrors(value, path, add, state = { count: 0 }, depth = 0) {
  if ((state.count += 1) > MAX_ITEMS) {
    if (state.count === MAX_ITEMS + 1) add(`${path}: the value has more than ${MAX_ITEMS} items`);
    return;
  }
  if (depth > MAX_DEPTH) return add(`${path}: the value is deeper than ${MAX_DEPTH} levels`);
  if (typeof value === 'string') {
    if (looksLikeCode(value)) add(`${path}: looks like an expression, a formula or a function name, which a view cannot contain`);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => dataErrors(item, `${path}[${index}]`, add, state, depth + 1));
  } else if (isPlain(value)) {
    for (const key of Object.keys(value)) {
      if (looksLikeCode(key)) add(`${path}.${shown(key)}: looks like an expression, a formula or a function name, which a view cannot contain`);
      else dataErrors(value[key], `${path}.${key}`, add, state, depth + 1);
    }
  } else if (!(value === null || typeof value === 'boolean' || Number.isFinite(value))) {
    add(`${path}: must be plain data: text, a finite number, true, false, null, a list or an object`);
  }
}

function exactKeys(value, keys, path, add) {
  if (!isPlain(value)) {
    add(`${path}: must be an object`);
    return false;
  }
  let good = true;
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) {
      add(`${path}.${shown(key)}: unknown key`);
      good = false;
    }
  }
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) {
      add(`${path}.${key}: is missing`);
      good = false;
    }
  }
  return good;
}

function columnError(source, column, path, add) {
  if (typeof column !== 'string' || !source.types.has(column)) {
    add(`${path}: the source ${source.name} has no column ${shown(column)}`);
    return null;
  }
  return source.types.get(column);
}

function valueError(type, value, path, add, choices) {
  if (!ofType(type, value, MAX_VALUE, choices)) add(`${path}: must be ${TYPE_TEXT[type](MAX_VALUE)}, as the column type is ${type}`);
}

function filterErrors(source, filter, path, add) {
  if (!isPlain(filter)) return add(`${path}: must be an object`);
  const operators = Object.keys(filter).filter((key) => key !== 'column');
  for (const key of operators) if (!FILTER_OPERATORS.includes(key)) add(`${path}.${shown(key)}: unknown operator`);
  const type = columnError(source, filter.column, `${path}.column`, add);
  const known = operators.filter((key) => FILTER_OPERATORS.includes(key));
  if (known.length !== 1) return add(`${path}: give exactly one operator from ${FILTER_OPERATORS.join(', ')}`);
  if (!type) return;
  const [operator] = known;
  const choices = source.choices.get(filter.column);
  const at = `${path}.${operator}`;
  const value = filter[operator];
  if (operator === 'one-of') {
    if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CHOICES) {
      return add(`${at}: must be a list of 1 to ${MAX_CHOICES} values`);
    }
    value.forEach((item, index) => valueError(type, item, `${at}[${index}]`, add, choices));
  } else if (operator === 'contains') {
    if (type !== 'text') add(`${at}: works only on a text column, and ${filter.column} is ${type}`);
    else valueError(type, value, at, add, choices);
  } else if (operator === 'at-least' || operator === 'at-most') {
    if (!COMPARES.has(type)) add(`${at}: works only on a number or date column, and ${filter.column} is ${type}`);
    else valueError(type, value, at, add, choices);
  } else {
    valueError(type, value, at, add, choices);
  }
}

const OPERATION_CHECKS = {
  sort(source, sort, path, add) {
    if (!exactKeys(sort, ['column', 'order'], path, add)) return;
    columnError(source, sort.column, `${path}.column`, add);
    if (!SORT_ORDERS.includes(sort.order)) add(`${path}.order: must be ascending or descending`);
  },
  filter(source, filter, path, add) {
    if (!Array.isArray(filter)) return filterErrors(source, filter, path, add);
    if (filter.length < 1 || filter.length > MAX_FILTERS) return add(`${path}: must be one filter or a list of 1 to ${MAX_FILTERS} filters`);
    filter.forEach((item, index) => filterErrors(source, item, `${path}[${index}]`, add));
  },
  group(source, group, path, add) {
    if (exactKeys(group, ['column'], path, add)) columnError(source, group.column, `${path}.column`, add);
  },
  expand(source, expand, path, add) {
    if (!exactKeys(expand, ['key'], path, add)) return;
    if (!source.key) return add(`${path}: the source ${source.name} declares no key column, so a row cannot expand`);
    valueError(source.types.get(source.key), expand.key, `${path}.key`, add);
  },
  page(source, page, path, add) {
    if (!exactKeys(page, ['size', 'index'], path, add)) return;
    if (!Number.isInteger(page.size) || page.size < 1 || page.size > MAX_PAGE_SIZE) {
      add(`${path}.size: must be an integer from 1 to ${MAX_PAGE_SIZE}`);
    }
    if (!Number.isInteger(page.index) || page.index < 0 || page.index > MAX_PAGE_INDEX) {
      add(`${path}.index: must be an integer from 0 to ${MAX_PAGE_INDEX}`);
    }
  },
};

// Check a fill value { source, columns, view } against the sources bound on root and the
// operations that the component declares. Give a list of error texts. An empty list means valid.
// An operations list that is not valid is an error of the page, so it throws a TypeError.
export function checkView(root, value, operations) {
  const declared = operationsOf(operations);
  const errors = [];
  const add = adder(errors);
  dataErrors(value, 'value', add);
  if (errors.length) return errors;
  if (!isPlain(value)) return ['value: must be an object'];
  for (const key of Object.keys(value)) {
    if (!['source', 'columns', 'view'].includes(key)) add(`value.${shown(key)}: unknown key`);
  }
  const source = bound(root, value.source);
  if (!source) {
    add(`value.source: no source with the name ${shown(value.source)} is bound on this page`);
    return errors;
  }
  const columns = value.columns;
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > MAX_COLUMNS) {
    add(`value.columns: must be a list of 1 to ${MAX_COLUMNS} column names`);
  } else {
    const seen = new Set();
    columns.forEach((column, index) => {
      if (columnError(source, column, `value.columns[${index}]`, add) && seen.has(column)) {
        add(`value.columns[${index}]: the column ${column} is in the list two times`);
      }
      seen.add(column);
    });
  }
  if (!Object.hasOwn(value, 'view')) return errors;
  if (!isPlain(value.view)) {
    add('value.view: must be an object');
    return errors;
  }
  for (const [operation, state] of Object.entries(value.view)) {
    const path = `value.view.${shown(operation)}`;
    if (!VIEW_OPERATIONS.includes(operation)) add(`${path}: unknown view operation`);
    else if (!declared.has(operation)) add(`value.view.${operation}: the component does not declare the operation ${operation}`);
    else OPERATION_CHECKS[operation](source, state, `value.view.${operation}`, add);
  }
  return errors;
}

function matches(filter, cell) {
  if (cell === null) return false;
  if (Object.hasOwn(filter, 'equals')) return cell === filter.equals;
  if (Object.hasOwn(filter, 'not-equals')) return cell !== filter['not-equals'];
  if (Object.hasOwn(filter, 'one-of')) return filter['one-of'].includes(cell);
  if (Object.hasOwn(filter, 'at-least')) return cell >= filter['at-least'];
  if (Object.hasOwn(filter, 'at-most')) return cell <= filter['at-most'];
  return cell.toLowerCase().includes(filter.contains.toLowerCase());
}

// The order of the code units, so the result is the same in each runtime. A null cell is always last.
function compare(first, second, order) {
  if (first === second) return 0;
  if (first === null) return 1;
  if (second === null) return -1;
  return (first < second ? -1 : 1) * order;
}

function project(row, columns) {
  return Object.freeze(Object.fromEntries(columns.map((name) => [name, row[name]])));
}

function applyChecked(source, rows, value) {
  const view = value.view ?? {};
  const filters = view.filter === undefined ? [] : [view.filter].flat();
  let result = rows.filter((row) => filters.every((filter) => matches(filter, row[filter.column])));
  if (view.sort) {
    const order = ORDER_OF.get(view.sort.order);
    // An enum column sorts in the order of its declared values.
    const choices = source.choices.get(view.sort.column);
    const rank = choices ? (cell) => (cell === null ? null : choices.indexOf(cell)) : (cell) => cell;
    result = result.slice().sort((first, second) => compare(rank(first[view.sort.column]), rank(second[view.sort.column]), order));
  }
  const total = result.length;
  const size = view.page ? view.page.size : Math.max(total, 1);
  const count = Math.max(Math.ceil(total / size), 1);
  const index = Math.min(view.page ? view.page.index : 0, count - 1);
  const shownRows = result.slice(index * size, (index + 1) * size);
  const groups = view.group ? [] : null;
  if (groups) {
    const byValue = new Map();
    for (const row of shownRows) {
      const key = row[view.group.column];
      if (!byValue.has(key)) groups.push({ value: key, rows: byValue.set(key, []).get(key) });
      byValue.get(key).push(project(row, value.columns));
    }
    groups.forEach((group, at) => { groups[at] = Object.freeze({ value: group.value, rows: Object.freeze(group.rows) }); });
  }
  const expanded = view.expand ? result.find((row) => row[source.key] === view.expand.key) ?? null : null;
  return Object.freeze({
    rows: Object.freeze(shownRows.map((row) => project(row, value.columns))),
    keys: source.key ? Object.freeze(shownRows.map((row) => row[source.key])) : null,
    groups: groups && Object.freeze(groups),
    page: Object.freeze({ index, size, count, total }),
    expanded,
  });
}

// Apply a checked view to the resolved rows of a source. The result has only rows of the
// resolved rows, with only the shown columns. An expanded row shows each column of the source.
export function applyView(root, rows, value, operations) {
  const errors = checkView(root, value, operations);
  if (errors.length) throw new TypeError(errors.join('; '));
  const source = bound(root, value.source);
  const rowProblems = rowErrors(source, rows);
  if (rowProblems.length) throw new TypeError(`source ${source.name}: ${rowProblems.join('; ')}`);
  return applyChecked(source, frozenRows(source, rows), value);
}

// Resolve the source one time, then apply each view change of the person to those rows.
// A change never calls the model and never fetches again.
export async function openView(root, value, operations) {
  const errors = checkView(root, value, operations);
  if (errors.length) throw new TypeError(errors.join('; '));
  const source = bound(root, value.source);
  const rows = await resolveSource(root, value.source);
  const base = { source: value.source, columns: Object.freeze([...value.columns]) };
  let current = Object.freeze({ ...base, ...(value.view === undefined ? {} : { view: structuredClone(value.view) }) });
  let result = applyChecked(source, rows, current);
  return Object.freeze({
    value: () => structuredClone(current),
    result: () => result,
    // Give a list of error texts. If the list is empty, the new view state is in use.
    change(view) {
      const next = { ...base, view };
      const problems = checkView(root, next, operations);
      if (problems.length) return problems;
      current = Object.freeze({ ...base, view: structuredClone(view) });
      result = applyChecked(source, rows, current);
      return [];
    },
  });
}
