// The check of a compose tree and of the areas that bound it (docs/contracts/tree.md, "Compose"). It gives the same
// errors in a browser and in Node.js. The check never changes its arguments.
import { BOUND_TEXT, MAX_NAME, isCount, isName, isObject, itemDiagnostics, shown } from './arrange.js';
import { countHint, diagnostic } from './diagnostics.js';
import { WIDTH_COLUMNS, isPrimaryAction } from './rules.js';
import { append, references, targets } from './validate.js';

// The layout parts. Only a layout part has children. Each one shows no model content except its labels.
export const LAYOUT_PARTS = Object.freeze(['stack', 'grid', 'tabs']);
// The contracts with model content and no element of their own. Another component shows them, so they are not nodes.
export const PART_CONTRACTS = new Set(['chart-series', 'choice-cell', 'comparison-cell', 'comparison-row',
  'data-grid-column', 'data-grid-row', 'date-cell',
  'fact', 'form-line', 'form-section', 'group-item', 'number-cell', 'rich-code', 'rich-heading', 'rich-link', 'rich-list',
  'rich-paragraph', 'rich-quote', 'rich-span', 'table-row', 'text-cell']);
export const MAX_AREAS = 10;
export const MAX_FIXED = 10;
export const MAX_SOURCES = 20;
export const MAX_SOURCE_COLUMNS = 64;
export const MAX_TREE_DEPTH = 6;
export const MAX_TREE_NODES = 60;
export const MAX_CHILDREN = 20;
const AREA_KEYS = new Set(['name', 'allow', 'children', 'max_depth', 'max_nodes', 'width', 'bound']);
const COMPOSE_KEYS = new Set(['compose', 'root']);
// The form of a source name and of a column name, as bindSource checks it.
const SOURCE_NAME = /^[a-z][a-z0-9_]{0,63}$/;

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const isLayout = (name) => LAYOUT_PARTS.includes(name);
const twice = (list, index) => list.indexOf(list[index]) !== index;

// The fields that show a part contract, for example card.facts for a fact.
const fieldsWith = (name, catalog) => Object.entries(catalog).flatMap(([owner, contract]) => references(contract)
  .filter(([, target]) => target === name).map(([path]) => `${owner}.${path.split('.')[1]}`));

// The reason that a contract of the catalog cannot be a node of a tree, or null.
export function nodeProblem(name, catalog) {
  if (PART_CONTRACTS.has(name)) {
    return `${name} has no element of its own, so it cannot be a node. Use it in ${fieldsWith(name, catalog).join(' or ')}`;
  }
  if (catalog[name].page_only) return `only page code can fill ${name}, so a model cannot compose it`;
  return catalog[name].ai_content !== true && !BOUND_TEXT.has(name) && !isLayout(name)
    ? `${name} has no model content, so a model cannot compose it` : null;
}

function allowErrors(allow, path, catalog) {
  if (!Array.isArray(allow) || allow.length < 1) return [`${path}: must be a list of 1 or more component names`];
  return allow.flatMap((name, index) => {
    const at = `${path}[${index}]`;
    if (typeof name !== 'string' || !own(catalog, name)) return [`${at}: no contract has the name ${shown(name)}`];
    const problem = nodeProblem(name, catalog);
    if (problem) return [`${at}: ${problem}`];
    return twice(allow, index) ? [`${at}: the name ${name} is in the list two times`] : [];
  });
}

function childrenErrors({ allow, children }, path) {
  const parts = Array.isArray(allow) ? allow.filter(isLayout) : [];
  if (children === undefined && !parts.length) return [];
  if (!isObject(children)) return [`${path}: must be an object with the permitted children of each layout part`];
  const errors = parts.filter((name) => !own(children, name)).map((name) => `${path}.${name}: a required key is missing`);
  for (const [name, list] of Object.entries(children)) {
    const at = `${path}.${shown(name)}`;
    if (!parts.includes(name)) errors.push(`${at}: must be a layout part that the area permits`);
    else if (!Array.isArray(list) || list.length < 1) errors.push(`${at}: must be a list of 1 or more component names`);
    else {
      list.forEach((child, index) => {
        if (!allow.includes(child)) errors.push(`${at}[${index}]: the area does not permit ${shown(child)}`);
        else if (twice(list, index)) errors.push(`${at}[${index}]: the name ${child} is in the list two times`);
      });
    }
  }
  return errors;
}

// The errors of the keys compose, fixed and sources of a surface declaration. declarationErrors in arrange.js checks
// the other keys. A page gets these errors as a TypeError from surface().
export function areaErrors(declaration, catalog) {
  if (!isObject(declaration)) return [];
  const { compose, fixed, sources } = declaration;
  if (compose === undefined) {
    return ['fixed', 'sources'].filter((key) => declaration[key] !== undefined).map((key) => `${key}: compose is necessary with ${key}`);
  }
  const errors = [];
  const names = new Set((Array.isArray(declaration.regions) ? declaration.regions : []).map((region) => region?.name));
  const nameErrors = (name, path) => {
    if (!isName(name)) return errors.push(`${path}: must be a lowercase name of 1 to ${MAX_NAME} characters`);
    if (names.has(name)) return errors.push(`${path}: a region, an area or a fixed region already has the name ${name}`);
    return names.add(name);
  };
  if (!Array.isArray(compose) || compose.length < 1 || compose.length > MAX_AREAS) {
    errors.push(`compose: must be a list of 1 to ${MAX_AREAS} areas`);
  } else {
    compose.forEach((area, index) => {
      const path = `compose[${index}]`;
      if (!isObject(area)) return errors.push(`${path}: must be an object`);
      for (const key of Object.keys(area)) if (!AREA_KEYS.has(key)) errors.push(`${path}.${shown(key)}: unknown key`);
      nameErrors(area.name, `${path}.name`);
      errors.push(...allowErrors(area.allow, `${path}.allow`, catalog), ...childrenErrors(area, `${path}.children`));
      if (!isCount(area.max_depth, MAX_TREE_DEPTH)) errors.push(`${path}.max_depth: must be an integer from 1 to ${MAX_TREE_DEPTH}`);
      if (!isCount(area.max_nodes, MAX_TREE_NODES)) errors.push(`${path}.max_nodes: must be an integer from 1 to ${MAX_TREE_NODES}`);
      if (own(area, 'width') && !own(WIDTH_COLUMNS, area.width)) errors.push(`${path}.width: must be narrow, medium or wide`);
    });
  }
  if (fixed !== undefined) {
    if (!Array.isArray(fixed) || fixed.length < 1 || fixed.length > MAX_FIXED) {
      errors.push(`fixed: must be a list of 1 to ${MAX_FIXED} names`);
    } else fixed.forEach((name, index) => nameErrors(name, `fixed[${index}]`));
  }
  if (sources !== undefined) {
    if (!isObject(sources) || Object.keys(sources).length > MAX_SOURCES) {
      errors.push(`sources: must be an object with ${MAX_SOURCES} sources at most`);
    } else {
      for (const [name, columns] of Object.entries(sources)) {
        const path = `sources.${shown(name)}`;
        if (!SOURCE_NAME.test(name)) errors.push(`${path}: the name must be a lowercase name of 1 to 64 characters`);
        if (!Array.isArray(columns) || columns.length < 1 || columns.length > MAX_SOURCE_COLUMNS
          || !columns.every((column) => typeof column === 'string' && SOURCE_NAME.test(column))
          || new Set(columns).size !== columns.length) {
          errors.push(`${path}: must be a list of 1 to ${MAX_SOURCE_COLUMNS} different column names`);
        }
      }
    }
  }
  return errors;
}

// The limits of the area. The walk reads max_nodes + 1 nodes at most and goes to max_depth + 1 at most, so a very large
// tree gets its error quickly. It also counts the children of a leaf, which the policy check refuses.
export function limitDiagnostics(root, { max_depth, max_nodes }) {
  const errors = [];
  let count = 0;
  const walk = (node, path, depth) => {
    count += 1;
    if (count > max_nodes) return;
    if (depth > max_depth) {
      errors.push(diagnostic(path, 'too-deep', `the tree is deeper than ${max_depth} levels`,
        { hint: `Use a tree of at most ${max_depth} levels.` }));
      return;
    }
    const children = isObject(node) ? node.children : undefined;
    if (!Array.isArray(children)) return;
    for (let index = 0; index < children.length && count <= max_nodes; index += 1) {
      walk(children[index], `${path}.children[${index}]`, depth + 1);
    }
  };
  walk(root, 'root', 1);
  if (count > max_nodes) {
    errors.push(diagnostic('root', 'too-many', `the tree has more than ${max_nodes} nodes`, { hint: countHint(0, max_nodes, 'nodes') }));
  }
  return errors;
}

// Each fill in a fill that the fill check accepts, the outer fill first: { component, data, path, sources }. sources has
// each source value { source, columns, view } of its data, as [value, path, operations]. The walk follows the contract of
// each fill.
export function fillsIn(fill, catalog, path) {
  const found = [];
  const walkFill = ({ component, data }, at) => {
    const sources = [];
    found.push({ component, data, path: at, sources });
    const walkValue = (value, field, to) => {
      if (field.type === 'source') sources.push([value, to, field.operations]);
      else if (field.type === 'list') value.forEach((each, index) => walkValue(each, field.items, `${to}[${index}]`));
      else if (field.type === 'record') walkData(value, field.fields, to);
      else if (field.type === 'component' && (field.field || targets(field).includes(value.component))) walkFill(value, to);
    };
    const walkData = (values, fields, to) => {
      for (const [key, field] of Object.entries(fields)) if (own(values, key)) walkValue(values[key], field, `${to}.${key}`);
    };
    walkData(data, catalog[component].data, at + '.data');
  };
  walkFill(fill, path);
  return found;
}

const either = (names) => (names.length ? `Use one of these names: ${names.join(', ')}.` : undefined);

// A tree names only the sources and the columns that the page declared, also in the start state of a view.
function sourceDiagnostics({ source, columns, view = {} }, path, sources) {
  if (!own(sources, source)) {
    return [diagnostic(path + '.source', 'unknown-source', `the page declared no source ${source}`, { hint: either(Object.keys(sources)) })];
  }
  const filters = Array.isArray(view.filter) ? view.filter.map((filter, index) => [filter, `.view.filter[${index}].column`])
    : [[view.filter, '.view.filter.column']];
  const named = [
    ...columns.map((column, index) => [column, `.columns[${index}]`]),
    ...[[view.sort, '.view.sort.column'], ...filters, [view.group, '.view.group.column']]
      .flatMap(([state, at]) => (state ? [[state.column, at]] : [])),
  ];
  return named.filter(([column]) => !sources[source].includes(column)).map(([column, at]) =>
    diagnostic(path + at, 'unknown-column', `the source ${source} has no column ${column}`, { hint: either(sources[source]) }));
}

// The rules of tabs that the element also checks, so that a check with no page gives the same errors.
export function tabsDiagnostics({ label, tabs, selected }, path) {
  const errors = [];
  const blank = (at) => errors.push(diagnostic(path + at, 'too-short', 'give text', { hint: 'Include a non-space character.' }));
  if (!label.trim()) blank('.label');
  tabs.forEach((tab, index) => {
    if (!tab.label.trim()) blank(`.tabs[${index}].label`);
    if (tabs.findIndex(({ name }) => name === tab.name) !== index) {
      errors.push(diagnostic(`${path}.tabs[${index}].name`, 'duplicate-value', 'must be unique'));
    }
  });
  if (selected !== undefined && !tabs.some(({ name }) => name === selected)) {
    errors.push(diagnostic(path + '.selected', 'not-allowed-value', 'no tab has this name', { hint: 'Use the name of a tab.' }));
  }
  return errors;
}

// The check of the list of children of a layout part. fill is the checked fill of the part, or null.
export function childListDiagnostics(node, name, fill, path) {
  const at = path + '.children';
  if (!own(node, 'children')) return [diagnostic(at, 'missing-required', 'a required field is missing')];
  const { children } = node;
  const list = Array.isArray(children);
  if (name !== 'tabs' && list && children.length === 0) {
    return [diagnostic(at, 'empty-section', 'a layout part has one child or more (rule empty-section)')];
  }
  if (!list || children.length > MAX_CHILDREN) {
    return [diagnostic(at, list ? 'too-many' : 'type-mismatch', `must be a list of 1 to ${MAX_CHILDREN} nodes`,
      { hint: countHint(1, MAX_CHILDREN, 'nodes') })];
  }
  if (name === 'tabs' && fill && children.length !== fill.data.tabs.length) {
    const count = fill.data.tabs.length;
    return [diagnostic(at, 'count-mismatch', `must have one child for each tab, ${count} here`, { hint: 'Give one child for each tab, in the order of the tabs.' })];
  }
  return [];
}

// The errors of a compose fill { compose, root } for a valid declaration. An empty list means that the kit can show
// the tree. A tree with an error shows no node.
export function composeDiagnostics(value, declaration, catalog) {
  if (!isObject(value)) return [diagnostic('(compose)', 'type-mismatch', 'must be an object')];
  const errors = [];
  for (const key of Object.keys(value)) {
    if (!COMPOSE_KEYS.has(key)) append(errors, [diagnostic(shown(key), 'unknown-field', 'unknown key', { correctionPath: '(compose)' })]);
  }
  const areas = declaration.compose ?? [];
  const area = typeof value.compose === 'string' ? areas.find(({ name }) => name === value.compose) : undefined;
  const hint = either(areas.map(({ name }) => name));
  if (!own(value, 'compose')) errors.push(diagnostic('compose', 'missing-required', 'a required field is missing', { hint }));
  else if ((declaration.fixed ?? []).includes(value.compose)) {
    errors.push(diagnostic('compose', 'fixed-region', `a tree cannot name the fixed region ${value.compose}`, { hint }));
  } else if (!area) errors.push(diagnostic('compose', 'unknown-area', `no area has the name ${shown(value.compose)}`, { hint }));
  if (!own(value, 'root')) errors.push(diagnostic('root', 'missing-required', 'a required field is missing'));
  if (!area || !own(value, 'root')) return errors;
  append(errors, limitDiagnostics(value.root, area));
  if (errors.some(({ code }) => code === 'too-deep' || code === 'too-many')) return errors;

  const sources = declaration.sources ?? {};
  const named = new Map();
  const primary = [];
  const walk = (node, path, parent) => {
    const { children: _, ...item } = isObject(node) ? node : {};
    const name = item.component;
    const permits = () => {
      if (!area.allow.includes(name)) {
        return diagnostic(path + '.component', 'not-allowed-value', `the area ${area.name} does not permit ${name}`,
          { hint: either(parent ? area.children[parent] : area.allow) });
      }
      return parent && !area.children[parent].includes(name)
        ? diagnostic(path + '.component', 'child-not-permitted', `${parent} does not permit the child ${name}`,
          { hint: either(area.children[parent]) }) : null;
    };
    // The page adds the actor to slots, so the check of the item does not see slots of a different type.
    const { errors: found, fill } = item.slots !== undefined && !isObject(item.slots)
      ? { errors: [diagnostic(path + '.slots', 'type-mismatch', 'must be an object')], fill: null }
      : itemDiagnostics(isObject(node) ? item : node, path, { declaration, catalog, permits, named, bound: area.bound, width: area.width });
    append(errors, found);
    if (fill && isPrimaryAction(fill)) primary.push(path);
    if (!isLayout(name) || !area.allow.includes(name)) {
      const values = fill ? fillsIn(fill, catalog, path).flatMap((each) => each.sources) : [];
      for (const [source, at] of values) append(errors, sourceDiagnostics(source, at, sources));
      if (fill && own(node, 'children')) {
        append(errors, [diagnostic(path + '.children', 'child-not-permitted', `${name} does not take children`, { hint: 'Remove children.' })]);
      }
      return;
    }
    if (fill && name === 'tabs') append(errors, tabsDiagnostics(fill.data, path + '.data'));
    const wrong = childListDiagnostics(node, name, fill, path);
    append(errors, wrong);
    if (!wrong.length) node.children.forEach((child, index) => walk(child, `${path}.children[${index}]`, name));
  };
  walk(value.root, 'root', null);
  // The full tree is one group for the rule one-primary, so the children of each layout part are too.
  if (!errors.length) {
    append(errors, primary.slice(1).map((path) => diagnostic(path, 'one-primary',
      `a group has one primary action at most, and ${primary[0]} is the primary action (rule one-primary)`)));
  }
  return errors;
}
