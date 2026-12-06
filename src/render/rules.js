// The composition rules of docs/contracts/composition.md. Each rule has a code, and each error ends with
// "(rule <code>)". The rules check a fill that the fill check accepts. They are not part of the fill check, because
// a new rule that refuses a valid fill needs a major release. Arrange and the Compose tree check apply them.
import { skippedHeading } from './rich-text-value.js';
import { diagnostic, errorTexts } from './diagnostics.js';

export const RULE_CODES = Object.freeze(['one-primary', 'heading-order', 'empty-section', 'grid-columns']);
// The declared width of a region, and the maximum number of columns of a table or a data grid at that width.
export const WIDTH_COLUMNS = Object.freeze({ narrow: 3, medium: 6, wide: 12 });
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isFill = (value) => isObject(value) && typeof value.component === 'string' && isObject(value.data);
const ruled = (code, path, text) => diagnostic(path, code, `${text} (rule ${code})`);

// A declared primary action: a button with the emphasis primary. A button with no emphasis is not counted. An action
// element declares no emphasis in its contract or its binding, so the rule does not count it.
export function isPrimaryAction(fill) {
  return isFill(fill) && fill.component === 'button' && fill.data.emphasis === 'primary';
}

// The errors of one group: the items of a region, the children of a layout part or one list of a fill.
export function groupErrors(fills, path) {
  return errorTexts(groupDiagnostics(fills, path));
}

export function groupDiagnostics(fills, path) {
  const primary = fills.flatMap((fill, index) => (isPrimaryAction(fill) ? [index] : []));
  return primary.slice(1).map((index) => ruled('one-primary', `${path}[${index}]`,
    `a group has one primary action at most, and ${path}[${primary[0]}] is the primary action`));
}

// The number of columns of a table or a data grid. A table gives a list of headers, and a data grid gives a list
// of column fills.
function columnCount(fill) {
  return (fill.component === 'table' || fill.component === 'data-grid') && Array.isArray(fill.data.columns)
    ? fill.data.columns.length : 0;
}

// The errors of the composition rules in one fill and in each fill in its data. width is the declared width of
// the region, or undefined.
export function fillRuleErrors(fill, path = '', width = undefined, depth = 0) {
  return errorTexts(fillRuleDiagnostics(fill, path, width, depth));
}

export function fillRuleDiagnostics(fill, path = '', width = undefined, depth = 0) {
  if (!isFill(fill) || depth > 16) return [];
  const errors = [];
  const { component, data } = fill;
  const at = path ? `${path}.data` : 'data';
  if (component === 'form-section' && Array.isArray(data.lines) && data.lines.length === 0) {
    errors.push(ruled('empty-section', `${at}.lines`, 'a section has one line or more'));
  }
  if (component === 'rich-text' && Array.isArray(data.blocks)) {
    const heading = skippedHeading(data.blocks);
    if (heading) errors.push(ruled('heading-order', `${at}.blocks[${heading.index}].data.level`, 'a heading cannot skip a level'));
  }
  const limit = WIDTH_COLUMNS[width];
  const count = columnCount(fill);
  if (limit !== undefined && count > limit) {
    errors.push(ruled('grid-columns', `${at}.columns`, `a ${width} region shows ${limit} columns at most`));
  }
  for (const [key, value] of Object.entries(data)) {
    if (!Array.isArray(value)) continue;
    const list = `${at}.${key}`;
    if (value.some(isFill)) errors.push(...groupDiagnostics(value, list));
    value.forEach((item, index) => errors.push(...fillRuleDiagnostics(item, `${list}[${index}]`, undefined, depth + 1)));
  }
  return errors;
}
