// The replay record (mohanraj00/mugham#317, docs/contracts/replay.md). captureReplay makes a record of the first
// screen of an answer, and validateReplay checks a record. src/replay/show.js shows it. A record is JSON data. It has
// the fills, the rows of the start page of each bound source, and the versions. It has no action binding.
import SCHEMA from './record-v1.schema.json' with { type: 'json' };
import { BOUND_CONTEXT, bindingErrors, boundDiagnostics, contextOf, isBindValue } from '../render/bind.js';
import { producerErrors } from '../envelope/envelope.js';
import { LAYOUT_PARTS, MAX_TREE_DEPTH, MAX_TREE_NODES, childListDiagnostics, limitDiagnostics, nodeProblem, tabsDiagnostics } from '../render/compose.js';
import { diagnostic, errorTexts } from '../render/diagnostics.js';
import { localeTag, t } from '../locale.js';
import { STORED_GROUPS, groupValue } from '../render/group.js';
import { BRAND, CONTRACTS, registeredTag } from '../render/registry.js';
import { VIEW_OPERATIONS, bindSource, checkView, matches, sourceShapeErrors } from '../render/source.js';
import { authorErrors, fillErrors, schemaErrors, versionProblem } from '../render/validate.js';
import { GIVEN, sessionClearing, sessionFits, sessionHolds, sessionLeft, sessionOf, sessionSame, sessionShows } from '../session.js';
import { KIT_VERSION } from '../version.js';
import { FRESHNESS, FRESHNESS_FOR, freshnessEntry, freshnessEntryErrors } from '../render/freshness.js';
import { PART_NODES, inReplay, startOf, treeOf } from './mark.js';

const MAX_ERRORS = 20;
const MAX_DEPTH = 40;
const MAX_LIST = 10000;
const MAX_ITEMS = 200000;
const MAX_TEXT = 4000000;
const OPTION_KEYS = ['versions', 'theme', 'fixed', 'producer', 'messageId'];
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const list = (errors) => Object.freeze(errors.slice(0, MAX_ERRORS));

// Each node of a compose tree, a parent before its children: { at, fill, children }. fill is the node without its children.
function nodesOf({ children, ...fill }, at) {
  return [{ at, fill, children }, ...(children ?? []).flatMap((child, index) => nodesOf(child, `${at}.children[${index}]`))];
}

// The outer fills of each content kind, with the path of each fill. A new kind needs one entry here and one branch
// of content in the schema.
export const CONTENT_KINDS = Object.freeze({
  fill: (content) => [{ at: 'content.fill', fill: content.fill }],
  arrange: (content) => content.items.map((fill, index) => ({ at: `content.items[${index}]`, fill })),
  message: (content) => content.parts.flatMap((part, index) =>
    (part.type === 'component' ? [{ at: `content.parts[${index}].fill`, fill: part.fill }] : [])),
  compose: (content) => nodesOf(content.root, 'content.root'),
});

// Each outer fill of a record: the content, then the fixed regions.
export function fillsOf(record) {
  return [...CONTENT_KINDS[record.content.kind](record.content),
    ...record.fixed.flatMap(({ fills }, region) => fills.map((fill, index) => ({ at: `fixed[${region}].fills[${index}]`, fill })))];
}

export const isFill = (value) => isObject(value) && typeof value.component === 'string' && typeof value.version === 'string'
  && isObject(value.data);

// A copy of value as JSON data. It stops at a limit during the copy, so a large value does not use the time of the page.
function copyData(value) {
  const depths = new WeakMap();
  let items = 0;
  let text = 0;
  const limit = (count, max, name) => { if (count > max) throw new RangeError(`(record): more than ${max} ${name}`); };
  return JSON.parse(JSON.stringify(value, function count(key, item) {
    limit(items += 1, MAX_ITEMS, 'items');
    limit(text += key.length + (typeof item === 'string' ? item.length : 0), MAX_TEXT, 'characters');
    if (item !== null && typeof item === 'object') {
      const depth = (depths.get(this) ?? 0) + 1;
      depths.set(item, depth);
      limit(depth, MAX_DEPTH, 'levels');
      limit(Array.isArray(item) ? item.length : Object.keys(item).length, MAX_LIST, 'items in a list');
    }
    return item;
  }) ?? 'null');
}

// The fill and each fill in its data, at each depth.
function nested(value, found = []) {
  if (isFill(value)) found.push(value);
  if (Array.isArray(value)) value.forEach((item) => nested(item, found));
  else if (isObject(value)) Object.values(value).forEach((item) => nested(item, found));
  return found;
}

const available = (name, version) => own(CONTRACTS, name) && versionProblem(version, CONTRACTS[name].version) === null;
const sourceOf = (fill) => (isObject(fill.data.source) ? fill.data.source : null);

// The names of the bound values of a fill, at each depth.
const bindNames = (fill) => nested(fill).flatMap(({ data }) => Object.values(data).filter(isBindValue).map(({ bind }) => bind));

// The errors of the stored groups of an entry. Each open group has a stored row, and each closed one is closed in the view.
function groupErrors({ view, rows, groups }, path) {
  if (!view.group) return groups ? [`${path}.groups: the view has no group`] : [];
  if (!groups) return [`${path}.groups: missing for a view with a group`];
  const closed = new Set((view.group.collapsed ?? []).map(groupValue));
  const counts = new Map();
  for (const row of rows) {
    const value = groupValue(row[view.group.column]);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const seen = new Set();
  for (const [index, { value, collapsed, count }] of groups.entries()) {
    const total = counts.get(value) ?? 0;
    const agrees = collapsed ? closed.has(value) && total === 0 : !closed.has(value) && total > 0 && total <= count;
    if (seen.has(value) || !agrees) return [`${path}.groups[${index}]: does not agree with the view and the rows`];
    seen.add(value);
  }
  return [...counts.keys()].some((value) => !seen.has(value)) ? [`${path}.groups: missing the group of a row`] : [];
}

// The errors of one source entry against its fill. The bind check of the kit checks the columns, the key and the rows.
function sourceErrors(entry, fill, path) {
  const value = sourceOf(fill);
  // A component that shows as text has no contract here, so each view operation is permitted.
  const operations = available(fill.component, fill.version) ? CONTRACTS[fill.component].data.source.operations : VIEW_OPERATIONS;
  const shape = sourceShapeErrors(value, operations, `${entry.at}.data.source`);
  if (shape.length) return shape;
  if (entry.name !== value.source) return [`${path}.name: the fill names the source ${value.source}`];
  if (entry.total < entry.rows.length) return [`${path}.total: less than the count of the rows`];
  const names = entry.columns.map(({ name }) => name);
  const missing = (value.columns ?? []).find((name) => !names.includes(name));
  if (missing !== undefined) return [`${path}.columns: missing the shown column ${missing}`];
  const root = {};
  const bound = bindSource(root, entry.name, sourceSpec(entry)).errors;
  if (bound.length) return bound.map((error) => `${path}: ${error}`);
  const errors = checkView(root, replayFill(fill, entry).data.source, operations).map((error) => `${path}: ${error}`);
  if (errors.length) return errors;
  const { view, rows } = entry;
  const filters = [view.filter ?? []].flat();
  const other = rows.findIndex((row) => !filters.every((filter) => matches(filter, row[filter.column])));
  if (other >= 0) return [`${path}.rows[${other}]: does not agree with the stored filter`];
  if (view.page && rows.length > view.page.size) return [`${path}.rows: more than one page`];
  return groupErrors(entry, path);
}

// The fill that a replay shows for a source entry: the start view, with the stored rows as the first page.
export function replayFill(fill, { view }) {
  const start = { ...view, ...(view.page ? { page: { ...view.page, index: 0 } } : {}) };
  return { ...fill, data: { ...fill.data, source: { ...fill.data.source, view: start } } };
}

// The spec that binds the stored rows of an entry.
export const sourceSpec = ({ columns, key, rows, groups }) => ({ columns, rows, ...(key === undefined ? {} : { key }), [STORED_GROUPS]: groups });

// The bound context of an entry of values, or null with no entry. A value that does not fit throws a TypeError. An area
// gives one map to each of its nodes, so the map can name a field of a component that is not available here or that the
// record does not use. No shown fill reads such a key, so the context does not have it.
export function storedContext({ contracts }, entry) {
  if (!entry) return null;
  const used = Object.fromEntries(Object.entries(CONTRACTS).filter(([name]) => own(contracts, name) && available(name, contracts[name])));
  const bound = Object.entries(entry.bound).filter(([key]) => {
    const [name, ...field] = key.split('.');
    return field.length !== 1 || own(used, name);
  });
  return contextOf(entry.values, Object.fromEntries(bound), used, 'values');
}
export const valuesAt = ({ values = [] }, at) => values.find((entry) => entry.at === at) ?? null;

const fail = (errors) => ({ errors: list(errors), record: null });

// The actor rule of the thread for a component of a message. The page can bind another author only for a card, and never a
// person in a message of an agent or a system.
function messageAuthorErrors(fill, actor) {
  const person = fill.slots?.authorship?.type === 'human' && actor.type !== 'human';
  return fill.component === 'card' && !person ? [] : authorErrors(fill, actor);
}

// surface.compose gives the actor of the surface to each node, so a tree has one author.
function treeAuthorErrors(content) {
  const authors = CONTENT_KINDS.compose(content).flatMap(({ at, fill }) => nested(fill)
    .flatMap(({ slots }) => (slots?.authorship ? [{ at, author: slots.authorship }] : [])));
  const differs = ({ author }) => ['type', 'id', 'name'].some((key) => author[key] !== authors[0].author[key]);
  return authors.filter(differs).map(({ at }) => `${at}.slots.authorship: must be the author of the other nodes`);
}

// Read a record one time as JSON data. Gives { errors, record }: record is a copy, or null if the errors list is
// not empty. A version that is not available is not an error, because the replay shows its values as text.
export function readReplay(value) {
  let record;
  try {
    record = copyData(value);
  } catch (error) {
    return fail([error instanceof RangeError && error.message.startsWith('(record): ') ? error.message : '(record): must be JSON data']);
  }
  try {
    return checkRecord(record);
  } catch {
    return fail(['(record): the kit cannot check the record']);
  }
}

// The limits of the kit for a compose tree. The check reads no more nodes than they permit, so it is before the schema.
function treeLimitErrors(record) {
  if (!isObject(record) || !isObject(record.content) || record.content.kind !== 'compose') return [];
  return errorTexts(limitDiagnostics(record.content.root, { max_depth: MAX_TREE_DEPTH, max_nodes: MAX_TREE_NODES }))
    .map((error) => `content.${error}`);
}

// The errors of the component and the children of each node, after the check of each fill. Only a layout part has
// children. A component with no contract here can be a layout part of a later kit, and it shows as text.
function treeErrors(record) {
  if (record.content.kind !== 'compose') return [];
  return errorTexts(CONTENT_KINDS.compose(record.content).flatMap(({ at, fill, children }) => {
    const { component, data } = fill;
    const node = children ? { children } : {};
    const problem = own(CONTRACTS, component) ? nodeProblem(component, CONTRACTS) : null;
    if (problem) return [diagnostic(`${at}.component`, 'not-allowed-value', problem)];
    if (!LAYOUT_PARTS.includes(component)) {
      return children && own(CONTRACTS, component) ? [diagnostic(`${at}.children`, 'child-not-permitted', `${component} does not take children`)] : [];
    }
    const checked = asTextReason(record, at, fill) ? null : fill;
    return [...(checked && component === 'tabs' ? tabsDiagnostics(data, `${at}.data`) : []), ...childListDiagnostics(node, component, checked, at)];
  }));
}

function isTag(text) {
  try {
    return Boolean(new Intl.Locale(text));
  } catch {
    return false;
  }
}

// The views that can have a freshness state (docs/contracts/freshness.md): the content of a message, an arrange region or a
// compose area, and each card and citation.
const FRESHNESS_COMPONENTS = new Set(['card', 'citation']);

function freshnessListErrors(record, fills) {
  const errors = [];
  const seen = new Set();
  const content = record.content.kind !== 'fill';
  (record.freshness ?? []).forEach((entry, index) => {
    const path = `freshness[${index}]`;
    const fill = fills.find(({ at }) => at === entry.at)?.fill;
    if (entry.at === 'content' ? !content : !fill || !FRESHNESS_COMPONENTS.has(fill.component)) {
      errors.push(`${path}.at: no view with a freshness state is at ${entry.at}`);
    } else if (seen.has(entry.at)) errors.push(`${path}.at: ${entry.at} has two entries`);
    else errors.push(...freshnessEntryErrors(entry, path));
    seen.add(entry.at);
  });
  return errors;
}

function checkRecord(record) {
  const limits = treeLimitErrors(record);
  if (limits.length) return fail(limits);
  const schema = schemaErrors(record, SCHEMA, SCHEMA, '', '(record)');
  if (schema.length) return fail(schema);
  if (record.locale !== undefined && !isTag(record.locale)) return fail(['locale: must be a language tag, for example de-DE']);
  const errors = [];
  const fills = fillsOf(record);
  const names = new Set(fills.flatMap(({ fill }) => nested(fill).map(({ component }) => component)));
  for (const name of names) if (!own(record.contracts, name)) errors.push(`contracts: missing ${name}`);
  if (own(record, 'producer')) errors.push(...producerErrors(record.producer, 'producer', record.content.actor));
  if (record.content.kind === 'message') for (const { at, fill } of CONTENT_KINDS.message(record.content)) {
    errors.push(...nested(fill).flatMap((each) => messageAuthorErrors(each, record.content.actor)).map((error) => `${at}.${error}`));
  }
  if (record.content.kind === 'compose') errors.push(...treeAuthorErrors(record.content));
  if (errors.length) return fail(errors);
  const paths = new Set();
  (record.values ?? []).forEach((entry, index) => {
    const path = `values[${index}]`;
    if (!fills.some(({ at }) => at === entry.at)) errors.push(`${path}.at: no component is at ${entry.at}`);
    else if (paths.has(entry.at)) errors.push(`${path}.at: ${entry.at} has two entries`);
    paths.add(entry.at);
    for (const [name, binding] of Object.entries(entry.values)) errors.push(...bindingErrors(binding, `${path}.values.${name}`));
  });
  if (errors.length) return fail(errors);
  errors.push(...freshnessListErrors(record, fills));
  if (errors.length) return fail(errors);
  for (const { at, fill } of fills) {
    if (asTextReason(record, at, fill)) continue;
    const entry = valuesAt(record, at);
    try {
      const found = entry ? errorTexts(boundDiagnostics(fill, CONTRACTS, storedContext(record, entry)).errors) : fillErrors(fill, CONTRACTS);
      errors.push(...found.map((error) => `${at}.${error}`));
    } catch (error) {
      errors.push(`${at}: ${error.message}`);
    }
  }
  if (!errors.length) errors.push(...treeErrors(record));
  if (errors.length) return fail(errors);
  const withSource = new Map(fills.filter(({ fill }) => sourceOf(fill)).map(({ at, fill }) => [at, fill]));
  const seen = new Set();
  record.sources.forEach((entry, index) => {
    const path = `sources[${index}]`;
    if (!withSource.has(entry.at)) errors.push(`${path}.at: no component with a source is at ${entry.at}`);
    else if (seen.has(entry.at)) errors.push(`${path}.at: ${entry.at} has two entries`);
    else errors.push(...sourceErrors(entry, withSource.get(entry.at), path));
    seen.add(entry.at);
  });
  for (const at of withSource.keys()) if (!seen.has(at)) errors.push(`sources: no entry for ${at}`);
  return errors.length ? fail(errors) : { errors: list([]), record };
}

export function validateReplay(value) {
  return readReplay(value).errors;
}

// A list of texts with no text two times. Two keys can have the same words in a locale, and they are two texts.
export const distinct = (texts) => [...new Map(texts.map((text) => [`${text.key ?? ''} ${text}`, text])).values()];

// The reason to show a fill as text: the arguments of t(), or null. The check of a record shows no text, so it does not call t().
function asTextReason(record, at, fill) {
  // A layout part takes no bound value and no fill in its data, so the fill check must refuse them.
  const layout = LAYOUT_PARTS.includes(fill.component);
  const parts = layout ? [fill] : nested(fill);
  const old = parts.find(({ component, version }) => !available(component, record.contracts[component]) || !available(component, version));
  if (old) return ['replay.no_component', { component: old.component, version: record.contracts[old.component] }];
  const known = valuesAt(record, at)?.values ?? {};
  if (!layout && bindNames(fill).some((name) => !own(known, name))) return ['replay.no_value'];
  return parts.some(({ component }) => component === 'image') ? ['replay.no_image'] : null;
}

// What a replay of a valid record misses: { reasons, asText }. asText has the path of each fill that shows as text.
// theme is the name of the theme that the page shows now. components has the names of the registered components that the page
// permits in a replay. Each other one shows as text, because its element is page code.
export function missingParts(record, { theme = 'default', components = [] } = {}) {
  const reasons = [];
  const asText = new Set();
  const other = theme === record.theme ? null : t('replay.no_theme', { theme: record.theme });
  // A layout part that shows as text has no element for its children, so each node below it also shows as text.
  const below = (at) => [...asText].some((path) => at.startsWith(`${path}.children[`));
  for (const { at, fill } of fillsOf(record)) {
    const code = nested(fill).find(({ component }) => registeredTag(component) && !components.includes(component));
    const problem = asTextReason(record, at, fill);
    const reason = problem ? t(...problem) : (code ? t('replay.not_permitted', { component: code.component }) : other);
    if (reason) reasons.push(reason);
    if (reason || below(at)) asText.add(at);
  }
  if (other) reasons.push(other);
  return { reasons: distinct(reasons), asText };
}

const isElement = (value) => value?.constructor?.[BRAND] === true;

// The outer kit element that has the element in its shadow root, or null. The element of a registered component is page code.
function outerElement(element) {
  let outer = null;
  for (let { host } = element.getRootNode(); host; { host } = host.getRootNode()) {
    if (isElement(host) && !registeredTag(host.constructor.component)) outer = host;
  }
  return outer;
}

// The content of a target, the kit element of each fill path and the function that reads an element. A problem throws a text.
function contentOf(target, messageId) {
  const elements = new Map();
  const take = (element, at, layout = false) => {
    if (!isElement(element) || !element.fill) throw new TypeError(`${at}: the element shows no valid fill`);
    if (inReplay(element)) throw new TypeError(`${at}: is in a replay`);
    // The outer element made this fill from its own fill, with the texts that show. Only the outer fill has the raw values.
    const outer = outerElement(element);
    if (outer) throw new TypeError(`${at}: is in the shadow root of ${outer.localName}. Use that element as the target`);
    // The page owns the child elements. They are not in the fill, so a record cannot show them again.
    if (!layout && element.childElementCount) throw new TypeError(`${at}: the element has child elements, and a record has only fills`);
    elements.set(at, element);
    const fill = structuredClone(element.fill);
    // The record has only the parts of the start view that the first screen shows.
    const view = sourceOf(fill)?.view && startOf(element)?.view;
    if (view) fill.data.source.view = view;
    return fill;
  };
  if (typeof target?.[PART_NODES] === 'function') {
    const message = target.messages.find((item) => item.messageId === messageId);
    if (!message) throw new TypeError('messageId: the thread has no message with this id');
    if (message.state !== 'final') throw new TypeError('messageId: the message is not final');
    const nodes = target[PART_NODES](message);
    if (!nodes) throw new TypeError('messageId: the message changed, and the thread does not show the change yet');
    const parts = message.parts.map((part, index) => {
      if (part.type === 'text') return { type: 'text', text: part.text };
      if (part.type === 'component') return { type: 'component', fill: take(nodes[index], `content.parts[${index}].fill`) };
      return { type: 'notice', text: (part.text ?? part.errors.join(' ')).slice(0, 2000) };
    });
    return { content: { kind: 'message', messageId, actor: message.actor, parts }, producer: message.producer, elements, take };
  }
  if (isElement(target)) return { content: { kind: 'fill', fill: take(target, 'content.fill') }, elements, take };
  const region = target?.dataset?.muRegion;
  if (region === undefined) throw new TypeError('target: must be a kit element, a region of a surface or a thread');
  const tree = treeOf(target);
  if (tree && [...target.childNodes].includes(tree.element)) {
    // The page can change the elements after surface.compose, so compare them with the tree.
    const same = (parent, entries, slots, at) => {
      const nodes = [...parent.childNodes];
      if (nodes.length !== entries.length || nodes.some((each, index) => each !== entries[index].element || each.slot !== (slots[index] ?? ''))) {
        throw new TypeError(`${at}: the page changed the elements of the tree`);
      }
    };
    const node = ({ element, children }, at) => {
      const fill = take(element, at, children !== null);
      if (!children) return fill;
      same(element, children, fill.component === 'tabs' ? fill.data.tabs.map(({ name }) => name) : [], at);
      return { ...fill, children: children.map((child, index) => node(child, `${at}.children[${index}]`)) };
    };
    same(target, [tree], [], 'content.root');
    return { content: { kind: 'compose', area: region, root: node(tree, 'content.root') }, elements, take };
  }
  const items = [...target.children].map((element, index) => take(element, `content.items[${index}]`));
  return { content: { kind: 'arrange', region, items }, elements, take };
}

// The bound values of one element that its fill names, and the bound fields of its region. Null with no bound values.
function valuesOfElement(at, element) {
  const context = element[BOUND_CONTEXT];
  if (!context) return null;
  const names = new Set(bindNames(element.fill));
  const values = Object.fromEntries(Object.entries(context.values).filter(([name]) => names.has(name)));
  return { at, values, bound: { ...context.bound } };
}

// The parts of a record that come from the page, and the elements of their fills. It calls no read of a session.
function collect(target, { versions = {}, fixed = [], producer, messageId }) {
  const read = contentOf(target, messageId);
  const regions = fixed.map(({ name, elements }, region) => ({ name,
    fills: [...elements].map((element, index) => read.take(element, `fixed[${region}].fills[${index}]`)) }));
  const sources = [...read.elements].filter(([, element]) => sourceOf(element.fill)).map(([at, element]) => {
    const start = startOf(element);
    const { source: name } = sourceOf(element.fill);
    if (!start) throw new TypeError(`${at}: the first page of the source ${name} is not open`);
    if (!own(versions, name)) throw new TypeError(`versions: missing the version of the source ${name}`);
    return { at, name, version: versions[name], ...start };
  });
  const values = [...read.elements].map(([at, element]) => valuesOfElement(at, element)).filter(Boolean);
  // The freshness state of the page, of the content and of each card and citation. The page sets it, not a fill.
  const held = read.content.kind === 'message' ? target[FRESHNESS_FOR]?.(messageId) : read.content.kind === 'fill' ? null : target[FRESHNESS];
  const freshness = [freshnessEntry('content', held ?? null),
    ...[...read.elements].map(([at, element]) => (FRESHNESS_COMPONENTS.has(element.fill.component) ? freshnessEntry(at, element[FRESHNESS] ?? null) : null))]
    .filter(Boolean);
  const contracts = {};
  for (const element of read.elements.values()) {
    for (const { component } of nested(element.fill)) contracts[component] = CONTRACTS[component].version;
  }
  // A message has its own producer record, or none.
  const made = read.content.kind === 'message' ? read.producer : producer;
  return { elements: [...read.elements], parts: { contracts, ...(made === undefined ? {} : { producer: made }), content: read.content, sources,
    ...(values.length ? { values } : {}), ...(freshness.length ? { freshness } : {}), fixed: regions } };
}

// A copy of the options. The getters and the toJSON functions of the page run only here, before the kit reads the target.
function copyOptions({ fixed = [], ...data }) {
  const copy = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)
    .map(([key, value]) => [key, JSON.parse(JSON.stringify(value) ?? 'null')]));
  return { ...copy, fixed: [...fixed].map(({ name, elements }) => ({ name: String(name), elements: [...elements] })) };
}

// Make the record of a target as it shows now: a kit element, a region or an area element of a surface, or a
// thread with options.messageId. The start page of each bound source must be open. options gives the values that only the page
// knows: versions (source name to version), theme, fixed ([{ name, elements }]) and producer. Gives { errors, record }.
export function captureReplay(target, options = {}) {
  try {
    if (!isObject(options)) throw new TypeError('options: must be an object');
    const unknown = Object.keys(options).find((key) => !OPTION_KEYS.includes(key));
    if (unknown !== undefined) throw new TypeError(`options: unknown key ${unknown.slice(0, 40)}`);
    const given = copyOptions(options);
    if (inReplay(target)) throw new TypeError('target: is in a replay');
    // During a clear, an owner can still have the content of the old session.
    if (sessionClearing()) throw new TypeError('target: the session changes now');
    // The content of a thread is not a fill, so compare also the session of the target.
    if (sessionLeft(target)) throw new TypeError('target: the content does not belong to the current session');
    const place = sessionOf(target);
    const { elements, parts } = collect(target, given);
    const tokens = elements.map(([, element]) => element[GIVEN]);
    const places = elements.map(([, element]) => sessionOf(element));
    const belong = (check) => elements.forEach(([at, element], index) => {
      if (!check(element, tokens[index])) throw new TypeError(`${at}: the fill does not belong to the current session`);
    });
    // The first check also records the session of each fill before a read can move its element.
    belong(sessionSame);
    // Each element can be current in its own session. A record has only one session.
    for (const [at, element] of elements) {
      if (!sessionFits(element, target)) throw new TypeError(`${at}: the fill belongs to a different session than the target`);
    }
    if (!sessionShows(target)) throw new TypeError('target: the session is not current');
    belong(sessionHolds);
    const { theme = 'default' } = given;
    const locale = localeTag();
    const result = readReplay({ format: SCHEMA.properties.format.const, captured: new Date().toISOString(), kit: KIT_VERSION, theme,
      ...(locale === null ? {} : { locale }), ...parts });
    // The checks call the read function of the page. It can change a session, or move, fill or replace an element, also with
    // equal data. Each fill of each element has its own token. No page code runs after this compare.
    const now = collect(target, given);
    const same = sessionOf(target) === place && now.elements.every(([, element], index) => element[GIVEN] === tokens[index]
      && sessionOf(element) === places[index] && sessionSame(element, tokens[index]))
      && JSON.stringify(now.parts) === JSON.stringify(parts);
    if (!same) throw new TypeError('target: the content changed during the capture');
    return Object.freeze(result);
  } catch (error) {
    return Object.freeze({ errors: list([String(error?.message ?? error)]), record: null });
  }
}
