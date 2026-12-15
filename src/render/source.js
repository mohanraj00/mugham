// Bound data sources and the view engine (mohanraj00/mugham#278).
// The page binds each source in code. A fill names a source, its shown columns and a view state.
// The view state can only narrow the rows that the page resolved. It never contains code.

import { FORMATS, formatProblem } from '../format.js';
import { discardResult, sessionCurrent, sessionGiven, sessionKeeps, sessionSame, sessionToken, showRows } from '../session.js';
import { countHint, diagnostic, errorTexts } from './diagnostics.js';
import { STORED_GROUPS, groupRows, groupValue, pageGroups, storedGroups } from './group.js';
import FILL_SCHEMA from '../../catalog/schema/fill.schema.json' with { type: 'json' };

export const COLUMN_TYPES = Object.freeze(['text', 'number', 'date', 'boolean', 'enum']);
export const VIEW_OPERATIONS = Object.freeze(['sort', 'filter', 'group', 'expand', 'page']);
export const FILTER_OPERATORS = Object.freeze(['equals', 'not-equals', 'one-of', 'at-least', 'at-most', 'contains']);
export const SORT_ORDERS = Object.freeze(['ascending', 'descending']);
// The citations of the shown cells of a view row (docs/guides/adaptive.md, "Cite a cell of a source"). The key is a
// symbol, so the citations are not a field of the row, and a copy or a replay record of the row has none.
export const CELL_CITATIONS = Symbol('mugham cell citations');
const ENTRY_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const MAX_CITATIONS = 1000;
// The rules of the citation slot (catalog/schema/fill.schema.json). The check of the fill (src/render/locator.js)
// imports this module, so this module reads the same schema and does not import that check.
const CITATION = FILL_SCHEMA.properties.slots.properties.citation.properties;
const CITATION_LOCATOR = new RegExp(CITATION.locator.pattern, 'u');
const VIEW_KEYS = new Set(['source', 'columns', 'view', 'column', 'order', 'key', 'size', 'index', 'collapsed',
  ...VIEW_OPERATIONS, ...FILTER_OPERATORS]);

const NAME = /^[a-z][a-z0-9_]{0,63}$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MAX_COLUMNS = 64;
export const SOURCE_LIMITS = Object.freeze({ rows: 10000, text: 10000 });
const { rows: MAX_SOURCE_ROWS, text: MAX_SOURCE_TEXT_LENGTH } = SOURCE_LIMITS;
const MAX_VALUE = 200;
const MAX_FILTERS = 8;
const MAX_CHOICES = 20;
const MAX_ENUM = 100;
const MAX_PAGE_SIZE = 100;
// The most fetch calls of one bound source at the same time. A later open waits for a free place.
const MAX_FETCHES = 4;
const MAX_PAGE_INDEX = 10000;
const MAX_DEPTH = 6;
const MAX_ITEMS = 500;
const MAX_ERRORS = 20;
const ERRORS_FULL = 'more errors are not shown';
const ORDER_OF = new Map([['ascending', 1], ['descending', -1]]);
const COMPARES = new Set(['number', 'date']);

// Text that looks like an expression, a formula, a template or a function name. The time of each pattern is
// linear in the length of the text. A test checks this with long texts.
const CODE = [
  /^\s*[=+\-@]/,
  /=>|\$\{|\{\{|\}\}|<%|%>|<script|javascript\s*:/i,
  /&&|\|\||==|!=|<=|>=/,
  /\bfunction(?:\s*[\w$]+)?\s*\(|\bnew\s+[A-Z][\w$]*\s*\(/,
  /^\s*(eval|function|constructor|prototype|__proto__|globalThis|window|document|self)\s*$/,
  /^[A-Za-z_$][\w$]*(\.[A-Za-z_$][\w$]*)+$/,
];

const registry = new WeakMap();

function isPlain(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

// Copy an input one time. Each later step reads only this copy. Thus a change of the input during a
// fetch, or a getter that gives a different value at each read, cannot change a state that passed the check.
function snapshot(value) {
  let copy;
  try {
    copy = structuredClone(value);
  } catch {
    return null;
  }
  return { copy: freezeAll(copy, new WeakSet()) };
}

// Copy a view value with the item limit and the depth limit of dataErrors. Read each input one time, and
// stop at the first item over the limit, before the copy takes more time or memory. Thus a large value gets
// its error and no full copy. Give { copy, errors }, or null for a value that cannot be copied, as
// structuredClone does for a function, a symbol, a getter that throws or a revoked proxy.
function boundedCopy(value, path = 'value') {
  const errors = [];
  // copies keeps the copy of each object that the kit read. An object that occurs again gets the same copy,
  // as with structuredClone, so each object is read one time.
  const state = { count: 0, copies: new Map(), collapsed: path + '.view.group.collapsed' };
  let copy;
  try {
    copy = copyItem(value, path, path, errors, state, 0);
  } catch (error) {
    if (error !== ITEM_LIMIT) return null;
  }
  return errors.length ? { copy: null, errors } : { copy: freezeAll(copy, new WeakSet()), errors };
}

const ITEM_LIMIT = Symbol('item limit');

function valueLimit(path, correctionPath) {
  return diagnostic(path, 'too-many', `the value has more than ${MAX_ITEMS} items`,
    { correctionPath, hint: `Use at most ${MAX_ITEMS} items in the value.` });
}

function depthLimit(path, correctionPath) {
  return diagnostic(path, 'too-deep', `the value is deeper than ${MAX_DEPTH} levels`,
    { correctionPath, hint: `Use at most ${MAX_DEPTH} levels in the value.` });
}

function safeChild(path, safePath, key) {
  return path === safePath && VIEW_KEYS.has(key) ? `${safePath}.${key}` : safePath;
}

function safeIndex(path, safePath, index) {
  return path === safePath ? `${safePath}[${index}]` : safePath;
}

function copyItem(value, path, correctionPath, errors, state, depth) {
  if ((state.count += 1) > MAX_ITEMS) {
    errors.push(valueLimit(path, correctionPath));
    throw ITEM_LIMIT;
  }
  // structuredClone throws for a function and a symbol, so the full value cannot be copied.
  const primitive = value === null || typeof value !== 'object' ? structuredClone(value) : null;
  if (depth > MAX_DEPTH) {
    errors.push(depthLimit(path, correctionPath));
    return null;
  }
  if (value === null || typeof value !== 'object') return primitive;
  // The collapse list has one scalar per group and its own limit. Copy only
  // scalar entries so an invalid object cannot hide an unbounded tree here.
  if (path === state.collapsed && path === correctionPath && Array.isArray(value)) {
    if (value.length > MAX_SOURCE_ROWS) {
      errors.push(tooManyCollapsed(path));
      throw ITEM_LIMIT;
    }
    const copy = new Array(value.length);
    for (let index = 0; index < copy.length; index += 1) {
      if (Object.hasOwn(value, index)) {
        const item = value[index];
        copy[index] = item === null || ['string', 'number', 'boolean'].includes(typeof item) ? item : undefined;
      }
    }
    return copy;
  }
  if (state.copies.has(value)) return state.copies.get(value);
  if (Array.isArray(value)) {
    const length = value.length;
    if (length > MAX_ITEMS) {
      errors.push(valueLimit(path, correctionPath));
      throw ITEM_LIMIT;
    }
    // An empty place stays empty, so that dataErrors can refuse it.
    const copy = new Array(length);
    state.copies.set(value, copy);
    for (let index = 0; index < length; index += 1) {
      if (Object.hasOwn(value, index)) {
        copy[index] = copyItem(value[index], `${path}[${index}]`, safeIndex(path, correctionPath, index), errors, state, depth + 1);
      }
    }
    return copy;
  }
  if (!isPlain(value)) {
    errors.push(diagnostic(path, 'invalid-data', NOT_DATA, { correctionPath }));
    return null;
  }
  const keys = Object.keys(value);
  if (keys.length > MAX_ITEMS) {
    errors.push(valueLimit(path, correctionPath));
    throw ITEM_LIMIT;
  }
  const copy = {};
  state.copies.set(value, copy);
  for (const key of keys) {
    // defineProperty keeps a key such as __proto__ as data, as structuredClone does.
    Object.defineProperty(copy, key, {
      value: copyItem(value[key], `${path}.${key}`, safeChild(path, correctionPath, key), errors, state, depth + 1),
      enumerable: true, writable: true, configurable: true,
    });
  }
  return copy;
}

function freezeAll(value, seen) {
  if (value !== null && typeof value === 'object' && !seen.has(value)) {
    seen.add(value);
    for (const key of Object.keys(value)) freezeAll(value[key], seen);
    Object.freeze(value);
  }
  return value;
}

const NOT_DATA = 'must be plain data: text, a finite number, true, false, null, a list or an object';
const EMPTY_PLACE = 'a list cannot have an empty place';

// An error that the kit writes. Only the text of this error goes into an error list.
export class SourceError extends TypeError {}

// No public function throws. Each one gives error texts, or a rejected promise with a text.
// An error that the kit did not write gives a fixed text, because its text can come from the input.
function failText(error, path) {
  return error instanceof SourceError ? error.message : `${path}: ${NOT_DATA}`;
}

// Give a short text for an error. Never convert an object to text, because that runs the code of the object.
export function shown(value) {
  if (typeof value === 'string') return JSON.stringify(value.length > 40 ? `${value.slice(0, 40)}...` : value);
  if (value === null || (typeof value !== 'object' && typeof value !== 'function')) return String(value);
  return `a value of type ${typeof value}`;
}

function isDate(value) {
  const match = typeof value === 'string' && DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  // Date.UTC changes a year from 0 to 99 to 1900 to 1999. setUTCFullYear keeps the year.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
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

// A name before "(", for example "sum(" or "a1(". The scan reads each name one time, so the time is linear in
// the length of the text. An unanchored pattern such as /[A-Za-z_$][\w$]*\(/ starts again at each character
// of a long name, and its time is quadratic.
const WORD = /[\w$]+/g;
const WORD_LETTER = /[A-Za-z_$]/;

function callsAName(text) {
  for (const match of text.matchAll(WORD)) {
    if (text[match.index + match[0].length] === '(' && WORD_LETTER.test(match[0])) return true;
  }
  return false;
}

export function looksLikeCode(text) {
  return typeof text === 'string' && (callsAName(text) || CODE.some((pattern) => pattern.test(text)));
}

function adder(errors, stop = () => ERRORS_FULL) {
  return (error) => {
    if (errors.length < MAX_ERRORS) errors.push(error);
    else if (errors.length === MAX_ERRORS) errors.push(stop());
  };
}

// Give the index of the first empty place of a sparse list, for example new Array(2), or -1. forEach and every
// skip an empty place, so each check of a list calls this first. Call it only after a length limit.
function emptyPlace(list) {
  for (let index = 0; index < list.length; index += 1) if (!Object.hasOwn(list, index)) return index;
  return -1;
}

function columnsOf(columns) {
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > MAX_COLUMNS) {
    throw new SourceError(`columns: must be a list of 1 to ${MAX_COLUMNS} columns`);
  }
  const empty = emptyPlace(columns);
  if (empty >= 0) throw new SourceError(`columns[${empty}]: ${EMPTY_PLACE}`);
  const result = new Map();
  const choices = new Map();
  const formats = new Map();
  columns.forEach((column, index) => {
    const path = `columns[${index}]`;
    if (!isPlain(column)) throw new SourceError(`${path}: must be an object`);
    for (const key of Object.keys(column)) {
      if (key !== 'name' && key !== 'type' && key !== 'citation' && !(key === 'values' && column.type === 'enum')
        && !((key === 'format' || key === 'currency') && Object.hasOwn(FORMATS, column.type))) {
        throw new SourceError(`${path}: unknown key ${shown(key)}`);
      }
    }
    if (typeof column.name !== 'string' || !NAME.test(column.name)) {
      throw new SourceError(`${path}.name: must be a lowercase name of 1 to 64 characters`);
    }
    if (result.has(column.name)) throw new SourceError(`${path}.name: two columns have the name ${column.name}`);
    if (!COLUMN_TYPES.includes(column.type)) {
      throw new SourceError(`${path}.type: must be one of ${COLUMN_TYPES.join(', ')}`);
    }
    if (column.type === 'enum') {
      const values = column.values;
      if (!Array.isArray(values) || values.length < 1 || values.length > MAX_ENUM || emptyPlace(values) >= 0
        || !values.every((value) => typeof value === 'string' && value.length >= 1 && value.length <= MAX_VALUE)
        || new Set(values).size !== values.length) {
        throw new SourceError(`${path}.values: must be a list of 1 to ${MAX_ENUM} unique texts of 1 to ${MAX_VALUE} characters`);
      }
      choices.set(column.name, Object.freeze([...values]));
    }
    // The format changes only the shown text. Each operation of a view uses the raw value.
    const { format, currency } = column;
    const problem = Object.hasOwn(FORMATS, column.type) ? formatProblem(column, FORMATS[column.type]) : null;
    if (problem) throw new SourceError(`${path}.${problem.key}: ${problem.detail}`);
    formats.set(column.name, { ...(format === undefined ? {} : { format }), ...(currency === undefined ? {} : { currency }) });
    result.set(column.name, column.type);
  });
  // A cited column names a different text column of the source. Each cell of that column is an entry ID or null.
  const cites = new Map();
  columns.forEach((column, index) => {
    if (!Object.hasOwn(column, 'citation')) return;
    if (column.citation === column.name || result.get(column.citation) !== 'text') {
      throw new SourceError(`columns[${index}].citation: must name a different text column of the source`);
    }
    cites.set(column.name, column.citation);
  });
  return { types: result, choices, formats, cites };
}

// True if the locator parses as an https: address with no user name, as the check of the provenance needs.
function httpsAddress(locator) {
  try {
    const url = new URL(locator);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}

// Check and copy the citation entries of a spec: 1 to 1000 entry IDs, each with a citation { source, locator }.
function citationsOf(entries) {
  const list = isPlain(entries) ? Object.entries(entries) : [];
  if (list.length < 1 || list.length > MAX_CITATIONS || !list.every(([id]) => ENTRY_ID.test(id))) {
    throw new SourceError(`citations: must map 1 to ${MAX_CITATIONS} entry IDs to their citations`);
  }
  const result = Object.create(null);
  for (const [id, citation] of list) {
    const path = `citations.${id}`;
    if (!isPlain(citation) || Object.keys(citation).length !== 2 || !Object.hasOwn(citation, 'source') || !Object.hasOwn(citation, 'locator')) {
      throw new SourceError(`${path}: must have only the keys source and locator`);
    }
    const { source, locator } = citation;
    const count = typeof source === 'string' ? [...source].length : 0;
    if (count < CITATION.source.minLength || count > CITATION.source.maxLength) {
      throw new SourceError(`${path}.source: must be a text of ${CITATION.source.minLength} to ${CITATION.source.maxLength} characters`);
    }
    if (typeof locator !== 'string' || [...locator].length > CITATION.locator.maxLength || !CITATION_LOCATOR.test(locator) || !httpsAddress(locator)) {
      throw new SourceError(`${path}.locator: must be an https: address of ${CITATION.locator.maxLength} characters at most, with no user name`);
    }
    result[id] = Object.freeze({ source, locator });
  }
  return Object.freeze(result);
}

// Give the problems of a list of rows. Each row has each declared column, and only those.
// A cell is a value of the column type or null. A key cell is never null and is unique.
export function rowErrors(source, rows) {
  try {
    return checkRows(source, rows);
  } catch (error) {
    return [failText(error, 'rows')];
  }
}

function checkRows(source, rows) {
  const errors = [];
  const add = adder(errors);
  if (!Array.isArray(rows) || rows.length > MAX_SOURCE_ROWS) {
    add(`rows: must be a list of ${MAX_SOURCE_ROWS} rows at most`);
    return errors;
  }
  const empty = emptyPlace(rows);
  if (empty >= 0) {
    add(`rows[${empty}]: ${EMPTY_PLACE}`);
    return errors;
  }
  const keys = new Set();
  const references = new Set(source.cites?.values() ?? []);
  rows.forEach((row, index) => {
    const path = `rows[${index}]`;
    if (!isPlain(row)) return add(`${path}: must be an object`);
    for (const name of Object.keys(row)) {
      if (!source.types.has(name)) add(`${path}: the source has no column ${shown(name)}`);
    }
    for (const [name, type] of source.types) {
      if (!Object.hasOwn(row, name)) add(`${path}.${name}: the cell is missing`);
      else if (row[name] === null) {
        if (name === source.key) add(`${path}.${name}: the key cell cannot be null`);
      } else if (!ofType(type, row[name], MAX_SOURCE_TEXT_LENGTH, source.choices.get(name))) {
        add(`${path}.${name}: must be ${TYPE_TEXT[type](MAX_SOURCE_TEXT_LENGTH)} or null`);
      } else if (references.has(name) && !Object.hasOwn(source.citations, row[name])) {
        add(`${path}.${name}: the source has no citation ${shown(row[name])}`);
      } else if (name === source.key) {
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

// Copy the rows, check the copy, and give the frozen copy.
function checkedRows(source, rows) {
  const copy = snapshot(rows);
  const errors = copy ? checkRows(source, copy.copy) : [`rows: ${NOT_DATA}`];
  if (errors.length) throw new SourceError(`source ${source.name}: ${errors.join('; ')}`);
  return frozenRows(source, copy.copy);
}

function sourcesOf(root) {
  if (root === null || (typeof root !== 'object' && typeof root !== 'function')) {
    throw new SourceError('root: must be an object, for example the page element');
  }
  let sources = registry.get(root);
  if (!sources) registry.set(root, sources = new Map());
  return sources;
}

// Bind a source to a root in code. Give the rows, or an async fetch that gives the rows.
// The kit checks each row against the columns. A second bind of the same name on the same root is refused.
// Give { errors, source }. If the errors list is empty, the source is bound.
export function bindSource(root, name, spec) {
  try {
    return Object.freeze({ errors: Object.freeze([]), source: bind(root, name, spec) });
  } catch (error) {
    return Object.freeze({ errors: Object.freeze([failText(error, 'spec')]), source: null });
  }
}

// True if fixed rows can show at host. Rows that the page bound in a session do not move with root to another session.
// The check of host comes first, because it calls read, and read can change the session of root.
const keepsRows = (source, root, host) => sessionKeeps(host, source.given.at) && sessionSame(root, source.given);

function bind(root, name, spec) {
  const sources = sourcesOf(root);
  if (typeof name !== 'string' || !NAME.test(name)) throw new SourceError('name: must be a lowercase name of 1 to 64 characters');
  // After a session change, the page can bind the rows of the new session in place of the rows of the old session.
  const earlier = sources.get(name);
  if (earlier && !(earlier.rows && !sessionSame(root, earlier.given))) {
    throw new SourceError(`name: the source ${name} is already bound on this root`);
  }
  if (!isPlain(spec)) throw new SourceError('spec: must be an object');
  for (const key of Object.keys(spec)) {
    if (!['columns', 'key', 'rows', 'fetch', 'citations'].includes(key)) throw new SourceError(`spec: unknown key ${shown(key)}`);
  }
  // Read each field one time, and check only copies of the data.
  const hasKey = Object.hasOwn(spec, 'key');
  const hasRows = Object.hasOwn(spec, 'rows');
  const hasFetch = Object.hasOwn(spec, 'fetch');
  const fields = { columns: spec.columns, key: hasKey ? spec.key : null, rows: hasRows ? spec.rows : null };
  const fetch = hasFetch ? spec.fetch : null;
  const hasCitations = Object.hasOwn(spec, 'citations');
  const entries = hasCitations ? snapshot(spec.citations) : null;
  const columns = snapshot(fields.columns);
  if (!columns) throw new SourceError(`columns: ${NOT_DATA}`);
  const { types, choices, formats, cites } = columnsOf(columns.copy);
  const key = fields.key;
  if (hasKey && !(typeof key === 'string' && types.has(key) && ['text', 'number', 'date'].includes(types.get(key)))) {
    throw new SourceError('key: must name a declared column of type text, number or date');
  }
  let citations = null;
  if (hasCitations) {
    if (!entries) throw new SourceError(`citations: must map 1 to ${MAX_CITATIONS} entry IDs to their citations`);
    citations = citationsOf(entries.copy);
    if (!hasKey) throw new SourceError('citations: a spec with citations has a key column');
  } else if (cites.size) {
    const index = columns.copy.findIndex((column) => Object.hasOwn(column, 'citation'));
    throw new SourceError(`columns[${index}].citation: the spec has no citations`);
  }
  if (hasRows === hasFetch) throw new SourceError('spec: give rows or fetch, and not both');
  if (!hasRows && typeof fetch !== 'function') throw new SourceError('fetch: must be a function that gives a promise of rows');
  const source = {
    name,
    key: hasKey ? key : null,
    types,
    choices,
    cites,
    citations,
    columns: Object.freeze([...types].map(([column, type]) => Object.freeze(
      choices.has(column) ? { name: column, type, values: choices.get(column) } : { name: column, type, ...formats.get(column) }))),
  };
  if (hasRows) {
    source.rows = checkedRows(source, fields.rows);
    source.groups = spec[STORED_GROUPS] ?? null;
    source.given = sessionGiven(root);
  } else {
    source.fetch = fetch;
  }
  sources.set(name, Object.freeze(source));
  return Object.freeze({ name, key: source.key, columns: source.columns });
}

function bound(root, name) {
  const sources = root !== null && (typeof root === 'object' || typeof root === 'function') ? registry.get(root) : undefined;
  return (typeof name === 'string' && sources?.get(name)) || null;
}

// Give the nearest node at or above node where a source with this name is bound, or null. The walk goes up the
// parents, and from a shadow root to its host. Thus a component finds a source that its page bound above it, and
// a source that the page bound on another root is not visible to it.
export function sourceRoot(node, name) {
  for (let at = node; at; at = at.parentNode ?? at.host ?? null) {
    if (bound(at, name)) return at;
  }
  return null;
}

// Give the declared columns and the key column of a bound source: { key, columns }, or null. Each column is
// { name, type } with the values of an enum column. A component reads them to make its view controls.
export function sourceColumns(root, name) {
  const source = bound(root, name);
  return source ? Object.freeze({ key: source.key, columns: source.columns }) : null;
}

// The key of a static method of an element class: (data, place, declared) gives the error texts of fill data for the
// bindings at or above place. declared is { key, columns } of the source of the fill, or null. The element makes the same
// checks when it connects.
export const PLACE_ERRORS = Symbol('mugham place errors');

// Check a valid source value { source, columns, view } for a component that is not at place yet, with the checks that the
// component makes when it connects. Give { errors, declared }. A missing binding, a missing column and rows of an earlier
// session have the code page-state, because the page makes the binding.
export function sourceAt(place, value, operations, path) {
  const wait = (detail) => ({ errors: [diagnostic(path, 'page-state', detail)], declared: null });
  const name = value.source;
  const root = sourceRoot(place, name);
  if (!root) return wait(`no source with the name ${name} is bound above the area`);
  const source = bound(root, name);
  if (source.rows && !keepsRows(source, root, place)) return wait(`the bound rows of the source ${name} belong to an earlier session`);
  // The check with no page accepts the keys of the value, so an unknown field is a column here.
  const errors = viewDiagnostics(root, value, operationsOf(operations), path).map((error) => (error.code === 'unknown-field'
    ? diagnostic(error.path, 'page-state', `the bound source ${name} does not have this column`) : error));
  return { errors, declared: sourceColumns(root, name) };
}

// The fetch places of each bound source: { active, waiting }. An entry of waiting is the start function of an open.
const places = new WeakMap();

// Take a free fetch place of source, or give a promise that resolves when an earlier open gives its place. An
// abort of signal removes the open from the queue, and the promise rejects.
function takePlace(source, signal) {
  let place = places.get(source);
  if (!place) places.set(source, place = { active: 0, waiting: [] });
  if (place.active < MAX_FETCHES) {
    place.active += 1;
    return null;
  }
  return new Promise((resolve, reject) => {
    const start = () => {
      signal.removeEventListener('abort', leave);
      resolve();
    };
    const leave = () => {
      place.waiting.splice(place.waiting.indexOf(start), 1);
      reject(new Error('cancelled'));
    };
    place.waiting.push(start);
    signal.addEventListener('abort', leave, { once: true });
  });
}

// Give the place to the first open that waits, or free it.
function givePlace(source) {
  const place = places.get(source);
  const next = place.waiting.shift();
  if (next) next();
  else place.active -= 1;
}

// Give the frozen rows of a bound source. A fetch result gets the same check as bound rows. Each open calls the
// fetch of the page with its own signal, so the page checks the session at each call, and no open gets the rows of
// another open. When the signal aborts, the open stops at once with an error and gives no rows. A source has at
// most MAX_FETCHES calls at the same time. A later open waits until a call settles. An abort stops the open at
// once, but its call keeps the place until the fetch of the page settles, so the bound holds for each page fetch.
// The open keeps the session of its start (src/session.js). If the session changes before the rows come, the open
// gives no rows, and a fetch that settles with rows sends one rows discard. host is the element that shows the rows.
// Its nearest session governs, because the page can bind the source above the root of the session.
export async function resolveSource(root, name, { signal, host = root } = {}) {
  const source = bound(root, name);
  if (!source) throw new SourceError(`source: no source with the name ${shown(name)} is bound on this root`);
  if (source.rows) {
    if (!keepsRows(source, root, host)) throw new SourceError(`source ${source.name}: the bound rows belong to an earlier session`);
    if (host) showRows(host, root);
    return source.rows;
  }
  const session = sessionToken(host);
  const cancelled = () => new Error(`source ${source.name}: the open was cancelled`);
  if (signal?.aborted) throw cancelled();
  const own = signal ?? new AbortController().signal;
  const wait = takePlace(source, own);
  if (wait) {
    try {
      await wait;
    } catch {
      throw cancelled();
    }
  }
  let held = true;
  const free = () => {
    if (!held) return;
    held = false;
    givePlace(source);
  };
  if (own.aborted || (wait && !sessionCurrent(host, session))) {
    free();
    throw cancelled();
  }
  // An abort stops the open at once. The call keeps its place until the fetch of the page settles, so a fetch that
  // ignores the abort still counts in MAX_FETCHES. The open removes its abort listener when it ends, so a signal
  // that many opens use keeps no listener.
  let onAbort;
  const stop = new Promise((_, reject) => {
    onAbort = () => reject(cancelled());
    own.addEventListener('abort', onAbort, { once: true });
  });
  stop.catch(() => {});
  let rows;
  try {
    let call;
    try {
      call = Promise.resolve(source.fetch({ signal: own }));
    } catch (error) {
      call = Promise.reject(error);
    }
    call.then(free, free);
    call.then(() => {
      if (!sessionCurrent(host, session)) discardResult(host, session, 'rows');
    }, () => {});
    rows = await Promise.race([call, stop]);
  } catch (cause) {
    if (own.aborted) throw cancelled();
    throw new Error(`source ${source.name}: the fetch failed`, { cause });
  } finally {
    own.removeEventListener('abort', onAbort);
  }
  if (own.aborted || !sessionCurrent(host, session)) throw cancelled();
  return checkedRows(source, rows);
}

function operationsOf(input) {
  const operations = snapshot(input)?.copy;
  if (!Array.isArray(operations) || !operations.every((item) => VIEW_OPERATIONS.includes(item))
    || new Set(operations).size !== operations.length) {
    throw new SourceError(`operations: must be a list of unique names from ${VIEW_OPERATIONS.join(', ')}`);
  }
  return new Set(operations);
}

// Refuse values that are not plain data, and text that looks like code, at any depth.
function dataErrors(value, path, add, state, depth = 0, correctionPath = path) {
  if ((state.count += 1) > MAX_ITEMS) {
    if (state.count === MAX_ITEMS + 1) add(valueLimit(path, correctionPath));
    return;
  }
  if (depth > MAX_DEPTH) return add(depthLimit(path, correctionPath));
  if (typeof value === 'string') {
    if (!(path === state.rowKey && path === correctionPath) && looksLikeCode(value)) {
      add(diagnostic(path, 'invalid-data', 'looks like an expression, a formula or a function name, which a view cannot contain',
        { correctionPath, hint: 'Give plain text without an expression, formula or function.' }));
    }
  } else if (Array.isArray(value)) {
    if (path === state.collapsed && path === correctionPath) return;
    if (value.length > MAX_ITEMS) return add(valueLimit(path, correctionPath));
    const empty = emptyPlace(value);
    if (empty >= 0) add(diagnostic(`${path}[${empty}]`, 'missing-required', EMPTY_PLACE,
      { correctionPath: safeIndex(path, correctionPath, empty) }));
    value.forEach((item, index) => dataErrors(item, `${path}[${index}]`, add, state, depth + 1, safeIndex(path, correctionPath, index)));
  } else if (isPlain(value)) {
    for (const key of Object.keys(value)) {
      if (looksLikeCode(key)) {
        add(diagnostic(path, 'invalid-data', `the key ${shown(key)} looks like an expression, a formula or a function name, which a view cannot contain`,
          { correctionPath, hint: 'Use only declared keys.' }));
      } else dataErrors(value[key], `${path}.${key}`, add, state, depth + 1, safeChild(path, correctionPath, key));
    }
  } else if (!(value === null || typeof value === 'boolean' || Number.isFinite(value))) {
    add(diagnostic(path, 'invalid-data', NOT_DATA, { correctionPath }));
  }
}

function exactKeys(value, keys, path, add, optional = []) {
  if (!isPlain(value)) {
    add(diagnostic(path, 'type-mismatch', 'must be an object', { hint: 'Give an object.' }));
    return false;
  }
  let good = true;
  for (const key of Object.keys(value)) {
    if (!keys.includes(key) && !optional.includes(key)) {
      add(diagnostic(path, 'unknown-field', `unknown key ${shown(key)}`));
      good = false;
    }
  }
  for (const key of keys) {
    if (!Object.hasOwn(value, key)) {
      add(diagnostic(`${path}.${key}`, 'missing-required', 'is missing'));
      good = false;
    }
  }
  return good;
}

// A stand-in source for the shape check of a fill with no page. It accepts each column name, and each value that
// is a short text, a finite number, true or false. The page check reads the bound source later.
const ANY_SOURCE = Object.freeze({ shape: true });
const anyValue = (longest) => `a text of ${longest} characters at most, a finite number, true or false`;

function columnError(source, column, path, add) {
  if (source.shape) {
    if (typeof column === 'string' && NAME.test(column)) return 'any';
    add(diagnostic(path, 'invalid-format', 'must be a column name, a lowercase name of 1 to 64 characters',
      { hint: 'Give a lowercase column name of 1 to 64 characters.' }));
    return null;
  }
  if (typeof column !== 'string' || !source.types.has(column)) {
    add(diagnostic(path, 'unknown-field', `the source ${source.name} has no column ${shown(column)}`));
    return null;
  }
  return source.types.get(column);
}

function valueError(type, value, path, add, choices, longest = MAX_VALUE) {
  if (type === 'any') {
    if ((typeof value === 'string' && value.length <= longest) || Number.isFinite(value) || typeof value === 'boolean') return true;
    add(diagnostic(path, typeof value === 'string' ? 'too-long' : 'type-mismatch', `must be ${anyValue(longest)}`,
      { hint: `Give ${anyValue(longest)}.` }));
    return false;
  }
  if (ofType(type, value, longest, choices)) return true;
  add(diagnostic(path, 'type-mismatch', `must be ${TYPE_TEXT[type](longest)}, as the column type is ${type}`));
  return false;
}

function listProblem(value) {
  if (!Array.isArray(value)) return 'type-mismatch';
  return value.length === 0 ? 'too-few' : 'too-many';
}

function filterErrors(source, filter, path, add) {
  if (!isPlain(filter)) return add(diagnostic(path, 'type-mismatch', 'must be an object', { hint: 'Give an object.' }));
  const operators = Object.keys(filter).filter((key) => key !== 'column');
  for (const key of operators) {
    if (!FILTER_OPERATORS.includes(key)) add(diagnostic(path, 'unknown-field', `unknown operator ${shown(key)}`,
      { hint: `Use only declared operators: ${FILTER_OPERATORS.join(', ')}.` }));
  }
  const type = columnError(source, filter.column, `${path}.column`, add);
  const known = operators.filter((key) => FILTER_OPERATORS.includes(key));
  if (known.length !== 1) return add(diagnostic(path, 'conflicting-fields', `give exactly one operator from ${FILTER_OPERATORS.join(', ')}`,
    { hint: `Give exactly one operator from ${FILTER_OPERATORS.join(', ')}.` }));
  if (!type) return;
  const [operator] = known;
  const choices = source.shape ? undefined : source.choices.get(filter.column);
  const at = `${path}.${operator}`;
  const value = filter[operator];
  if (operator === 'one-of') {
    if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CHOICES) {
      return add(diagnostic(at, listProblem(value), `must be a list of 1 to ${MAX_CHOICES} values`,
        { hint: countHint(1, MAX_CHOICES, 'values') }));
    }
    value.forEach((item, index) => valueError(type, item, `${at}[${index}]`, add, choices));
  } else if (operator === 'contains') {
    if (type !== 'text' && type !== 'any') {
      add(diagnostic(at, 'not-allowed-value', `works only on a text column, and ${filter.column} is ${type}`));
    }
    else valueError(type, value, at, add, choices);
  } else if (operator === 'at-least' || operator === 'at-most') {
    if (!COMPARES.has(type) && type !== 'any') {
      add(diagnostic(at, 'not-allowed-value', `works only on a number or date column, and ${filter.column} is ${type}`));
    }
    else valueError(type, value, at, add, choices);
  } else {
    valueError(type, value, at, add, choices);
  }
}

function tooManyCollapsed(path) {
  return diagnostic(path, 'too-many', `must be a list of ${MAX_SOURCE_ROWS} values at most`);
}

// Check the values without reading rows. A valid value with no matching group
// has no effect and stays in the view.
function collapsedErrors(source, group, type, path, add) {
  const values = group.collapsed;
  if (!Array.isArray(values)) return add(diagnostic(path, 'type-mismatch', 'must be a list'));
  const empty = emptyPlace(values);
  if (empty >= 0) return add(diagnostic(`${path}[${empty}]`, 'missing-required', EMPTY_PLACE));
  const choices = source.shape ? undefined : source.choices.get(group.column);
  const seen = new Set();
  for (const [index, item] of values.entries()) {
    const at = `${path}[${index}]`;
    const value = item === '' ? null : item;
    if (value !== null && !valueError(type, value, at, add, choices, MAX_SOURCE_TEXT_LENGTH)) continue;
    if (seen.has(value)) add(diagnostic(at, 'duplicate-value', 'the group value is in the list two times'));
    seen.add(value);
  }
}

const OPERATION_CHECKS = {
  sort(source, sort, path, add) {
    if (!exactKeys(sort, ['column', 'order'], path, add)) return;
    columnError(source, sort.column, `${path}.column`, add);
    if (!SORT_ORDERS.includes(sort.order)) add(diagnostic(path + '.order', 'not-allowed-value', 'must be ascending or descending',
      { hint: 'Give ascending or descending.' }));
  },
  filter(source, filter, path, add) {
    if (!Array.isArray(filter)) return filterErrors(source, filter, path, add);
    if (filter.length < 1 || filter.length > MAX_FILTERS) {
      return add(diagnostic(path, listProblem(filter), `must be one filter or a list of 1 to ${MAX_FILTERS} filters`,
        { hint: countHint(1, MAX_FILTERS, 'filters') }));
    }
    filter.forEach((item, index) => filterErrors(source, item, `${path}[${index}]`, add));
  },
  group(source, group, path, add) {
    if (!exactKeys(group, ['column'], path, add, ['collapsed'])) return;
    const type = columnError(source, group.column, `${path}.column`, add);
    if (type && Object.hasOwn(group, 'collapsed')) collapsedErrors(source, group, type, `${path}.collapsed`, add);
  },
  expand(source, expand, path, add) {
    if (!exactKeys(expand, ['key'], path, add)) return;
    if (source.shape) return valueError('any', expand.key, `${path}.key`, add, undefined, MAX_SOURCE_TEXT_LENGTH);
    if (!source.key) return add(diagnostic(path, 'not-allowed-value', `the source ${source.name} declares no key column, so a row cannot expand`));
    valueError(source.types.get(source.key), expand.key, `${path}.key`, add, undefined, MAX_SOURCE_TEXT_LENGTH);
  },
  page(source, page, path, add) {
    if (!exactKeys(page, ['size', 'index'], path, add)) return;
    if (!Number.isInteger(page.size) || page.size < 1 || page.size > MAX_PAGE_SIZE) {
      add(diagnostic(path + '.size', Number.isInteger(page.size) ? 'out-of-range' : 'type-mismatch', `must be an integer from 1 to ${MAX_PAGE_SIZE}`,
        { hint: `Give an integer from 1 to ${MAX_PAGE_SIZE}.` }));
    }
    if (!Number.isInteger(page.index) || page.index < 0 || page.index > MAX_PAGE_INDEX) {
      add(diagnostic(path + '.index', Number.isInteger(page.index) ? 'out-of-range' : 'type-mismatch', `must be an integer from 0 to ${MAX_PAGE_INDEX}`,
        { hint: `Give an integer from 0 to ${MAX_PAGE_INDEX}.` }));
    }
  },
};

// Check a fill value { source, columns, view } against the sources bound on root and the
// operations that the component declares. Give a list of error texts. An empty list means valid.
// An operations list that is not valid is an error of the page. It also gives an error text.
export function checkView(root, value, operations) {
  return checkedCopy(root, value, operations).errors;
}

// Give the errors and the copy that the check used. Use only this copy after the check.
function checkedCopy(root, value, operations) {
  try {
    const declared = operationsOf(operations);
    const copy = boundedCopy(value);
    // A value that cannot be copied, for example a function or a symbol, is not plain data.
    // The kit does not read the input again to find the path, because each read can run code.
    if (!copy) return { errors: [`value: ${NOT_DATA}`], value: null };
    if (copy.errors.length) return { errors: errorTexts(copy.errors.slice(0, MAX_ERRORS)), value: null };
    return { errors: errorTexts(viewDiagnostics(root, copy.copy, declared)), value: copy.copy };
  } catch (error) {
    return { errors: [failText(error, 'value')], value: null };
  }
}

// Check a copied value. The root ANY_SOURCE checks only the shape, with no page. base is the path of the value.
function viewDiagnostics(root, value, declared, base = 'value') {
  const errors = [];
  const add = adder(errors, () => diagnostic(base, 'too-many-errors', ERRORS_FULL, { message: ERRORS_FULL }));
  dataErrors(value, base, add, { count: 0, collapsed: base + '.view.group.collapsed', rowKey: base + '.view.expand.key' });
  if (errors.length) return errors;
  if (!isPlain(value)) return [diagnostic(base, 'type-mismatch', 'must be an object', { hint: 'Give an object.' })];
  for (const key of Object.keys(value)) {
    if (!['source', 'columns', 'view'].includes(key)) add(diagnostic(base, 'unknown-field', `unknown key ${shown(key)}`));
  }
  let source;
  if (root === ANY_SOURCE) {
    source = ANY_SOURCE;
    if (typeof value.source !== 'string' || !NAME.test(value.source)) {
      const code = Object.hasOwn(value, 'source') ? 'invalid-format' : 'missing-required';
      add(diagnostic(base + '.source', code, 'must be a source name, a lowercase name of 1 to 64 characters',
        { hint: 'Give a lowercase source name of 1 to 64 characters.' }));
    }
  } else {
    source = bound(root, value.source);
    if (!source) {
      add(diagnostic(base + '.source', 'not-allowed-value', `no source with the name ${shown(value.source)} is bound on this page`));
      return errors;
    }
  }
  const columns = value.columns;
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > MAX_COLUMNS) {
    const code = Object.hasOwn(value, 'columns') ? listProblem(columns) : 'missing-required';
    add(diagnostic(base + '.columns', code, `must be a list of 1 to ${MAX_COLUMNS} column names`,
      { hint: countHint(1, MAX_COLUMNS, 'column names') }));
  } else {
    const seen = new Set();
    columns.forEach((column, index) => {
      if (columnError(source, column, `${base}.columns[${index}]`, add) && seen.has(column)) {
        add(diagnostic(`${base}.columns[${index}]`, 'duplicate-value', `the column ${column} is in the list two times`));
      }
      seen.add(column);
    });
  }
  if (!Object.hasOwn(value, 'view')) return errors;
  if (!isPlain(value.view)) {
    add(diagnostic(base + '.view', 'type-mismatch', 'must be an object', { hint: 'Give an object.' }));
    return errors;
  }
  for (const [operation, state] of Object.entries(value.view)) {
    if (!VIEW_OPERATIONS.includes(operation)) {
      add(diagnostic(base + '.view', 'unknown-field', `unknown view operation ${shown(operation)}`));
    } else if (!declared.has(operation)) {
      add(diagnostic(`${base}.view.${operation}`, 'not-allowed-value', `the component does not declare the operation ${operation}`,
        { hint: declared.size ? `Use only these view operations: ${[...declared].join(', ')}.` : 'Omit the view operation.' }));
    }
    else OPERATION_CHECKS[operation](source, state, `${base}.view.${operation}`, add);
  }
  return errors;
}

// Check the shape of a fill value { source, columns, view } with no page: the keys, the names, the declared
// operations, the operators and the plain values, and no text that looks like code. The page check, checkView,
// also reads the bound source. Give a list of error texts that start with path. The fill check calls it for a
// field of the type source.
export function sourceShapeErrors(value, operations, path) {
  return errorTexts(sourceShapeDiagnostics(value, operations, path));
}

export function sourceShapeDiagnostics(value, operations, path) {
  try {
    const declared = operationsOf(operations);
    const copy = boundedCopy(value, path);
    if (!copy) return [diagnostic(path, 'invalid-data', NOT_DATA)];
    if (copy.errors.length) return copy.errors.slice(0, MAX_ERRORS);
    return viewDiagnostics(ANY_SOURCE, copy.copy, declared, path);
  } catch (error) {
    return error instanceof SourceError
      ? [diagnostic('operations', 'not-allowed-value', null, { message: error.message, correctionPath: path })]
      : [diagnostic(path, 'invalid-data', NOT_DATA)];
  }
}

export function matches(filter, cell) {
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

function project(source, row, columns) {
  const result = Object.fromEntries(columns.map((name) => [name, row[name]]));
  const cited = source.cites.size ? columns.filter((name) => source.cites.has(name) && row[source.cites.get(name)] !== null) : [];
  if (cited.length) {
    const value = Object.freeze(Object.fromEntries(cited.map((name) => [name, source.citations[row[source.cites.get(name)]]])));
    Object.defineProperty(result, CELL_CITATIONS, { value });
  }
  return Object.freeze(result);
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
  const stored = view.group ? source.groups : null;
  const grouped = stored ? storedGroups(stored, result, view.group) : view.group ? groupRows(result, view.group) : null;
  const total = grouped ? grouped.reduce((sum, group) => sum + (group.collapsed ? 0 : group.rows.length), 0) : result.length;
  const size = view.page ? view.page.size : Math.max(total, 1);
  const count = Math.max(Math.ceil(total / size), 1);
  const index = Math.min(view.page ? view.page.index : 0, count - 1);
  const page = { index, size, count, total };
  const groups = stored ? grouped : grouped && pageGroups(grouped, page);
  const shownRows = groups ? groups.flatMap((group) => group.rows) : result.slice(index * size, (index + 1) * size);
  const expanded = view.expand ? shownRows.find((row) => row[source.key] === view.expand.key) ?? null : null;

  return Object.freeze({
    rows: Object.freeze(shownRows.map((row) => project(source, row, value.columns))),
    keys: source.key ? Object.freeze(shownRows.map((row) => row[source.key])) : null,
    groups: groups && Object.freeze(groups.map((group) => Object.freeze({
      ...group, rows: Object.freeze(group.rows.map((row) => project(source, row, value.columns))),
    }))),
    page: Object.freeze(page),
    expanded: expanded && project(source, expanded, value.columns),
  });
}

// Apply a checked view to the resolved rows of a source. The result has only rows of the
// resolved rows, with only the shown columns, also in the detail of an expanded row.
// Give { errors, result }. If the errors list is empty, result has the view of the rows.
export function applyView(root, rows, value, operations) {
  const failed = (errors) => Object.freeze({ errors: Object.freeze(errors), result: null });
  const checked = checkedCopy(root, value, operations);
  if (checked.errors.length) return failed(checked.errors);
  try {
    const source = bound(root, checked.value.source);
    return Object.freeze({ errors: Object.freeze([]), result: applyChecked(source, checkedRows(source, rows), checked.value) });
  } catch (error) {
    return failed([failText(error, 'rows')]);
  }
}

// The first screen shows the columns of the value, the group column in each header, the key if keyed is true, and the
// equals filter of an enum column in its select. No control shows another filter. The rows are in their order, so a sort by
// a hidden column is not necessary.
function startPage(source, rows, { columns, view = {} }, operations, keyed) {
  const needed = new Set([...columns, ...[view.group?.column, keyed ? source.key : null].filter(Boolean)]);
  const filters = [view.filter ?? []].flat().filter((each) => operations.includes('filter') && Object.hasOwn(each, 'equals') && source.choices.has(each.column));
  for (const { column } of filters) needed.add(column);
  const page = applyChecked(source, rows, { columns: [...needed], view });
  const { sort, filter, expand, group, ...rest } = view;
  const closed = new Set(page.groups?.filter((each) => each.collapsed).map((each) => each.value));
  const collapsed = group?.collapsed?.filter((value) => closed.has(groupValue(value))) ?? [];
  if (group) rest.group = { column: group.column, ...(collapsed.length ? { collapsed } : {}) };
  const start = { ...(sort && needed.has(sort.column) ? { sort } : {}), ...(filters.length ? { filter: filters } : {}), ...rest, ...(page.expanded ? { expand } : {}) };
  return { ...(needed.has(source.key) ? { key: source.key } : {}), columns: source.columns.filter(({ name }) => needed.has(name)), view: start,
    rows: page.rows, ...(page.groups ? { groups: page.groups.map(({ value, collapsed, count }) => ({ value, collapsed, count })) } : {}),
    total: page.page.total };
}

// Resolve the source one time, then apply each view change of the person to those rows.
// A change never calls the model and never fetches again.
export async function openView(root, value, operations, { signal, host } = {}) {
  // Copy the operations and the value before the fetch. After the fetch, use only these frozen copies.
  const declared = Object.freeze([...operationsOf(operations)]);
  const checked = checkedCopy(root, value, declared);
  if (checked.errors.length) throw new SourceError(checked.errors.join('; '));
  const start = checked.value;
  const source = bound(root, start.source);
  const rows = await resolveSource(root, start.source, { signal, host });
  const base = { source: start.source, columns: start.columns };
  let current = Object.freeze(start.view === undefined ? base : { ...base, view: start.view });
  let result = applyChecked(source, rows, current);
  current = groupPage(current, result.page);
  return Object.freeze({
    value: () => structuredClone(current),
    result: () => result,
    // The start page for a replay record (src/replay/record.js): the rows before a change of the person, with only what shows.
    start: (keyed) => startPage(source, rows, start, declared, keyed),
    // Give a list of error texts. If the list is empty, the new view state is in use.
    change(view) {
      const next = checkedCopy(root, { ...base, view }, declared);
      if (next.errors.length) return next.errors;
      try {
        const state = Object.freeze({ ...base, view: next.value.view });
        result = applyChecked(source, rows, state);
        current = groupPage(state, result.page);
      } catch (error) {
        return [failText(error, 'value.view')];
      }
      return [];
    },
  });
}

function groupPage(value, page) {
  if (!value.view?.group || !value.view.page || value.view.page.index === page.index) return value;
  const view = Object.freeze({ ...value.view, page: Object.freeze({ size: page.size, index: page.index }) });
  return Object.freeze({ ...value, view });
}
