// The check of a compose tree and of its declaration (mohanraj00/mugham#315). Expected results come from
// docs/contracts/tree.md, "Compose". The conformance cases give one tree for each refusal. The data is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { correction, fill, validateArrange, validateCompose } from '../src/kit.js';
import { LAYOUT_PARTS, MAX_TREE_DEPTH, PART_CONTRACTS, composeDiagnostics } from '../src/render/compose.js';
import { diagnostic } from '../src/render/diagnostics.js';
import { CONTRACTS } from '../src/render/registry.js';
import { MAX_DEPTH, schemaErrors } from '../src/render/validate.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const CASES = read('../conformance/v1/compose/composes.json');
const SCHEMA = read('../docs/contracts/compose-v1.schema.json');
const card = (title = 'Loan') => fill('card', { title });
const stack = (...children) => ({ ...fill('stack', { label: 'Answer' }), children });
const area = (more) => ({ name: 'answer', allow: ['stack', 'card'], children: { stack: ['stack', 'card'] }, max_depth: 3, max_nodes: 5, ...more });
const desk = (more, rest) => ({ compose: [area(more)], actor: { type: 'agent', id: 'desk-helper' }, ...rest });
const tree = (root) => ({ compose: 'answer', root });
const codes = (errors) => errors.map(({ code }) => code);

test('validateCompose gives the path, the code and the message of each conformance case', () => {
  for (const { name, compose, errors, errorCodes } of CASES.cases) {
    const found = validateCompose(compose, CASES.surface);
    assert.deepEqual(found.map(({ message }) => message), errors, name);
    assert.deepEqual(codes(found), errorCodes, name);
    for (const error of found) assert.deepEqual(Object.keys(error), ['path', 'code', 'message'], name);
  }
});

test('the schema accepts each valid tree and refuses a wrong shape', () => {
  for (const { name, compose, errors } of CASES.cases) if (!errors.length) assert.deepEqual(schemaErrors(compose, SCHEMA), [], name);
  for (const value of [[], {}, { compose: 'answer' }, { ...tree(card()), style: 'x' }, tree({ ...card(), view: {} }),
    tree({ ...card(), slots: 'x' }), tree({ ...card(), slots: null }), tree(stack()), tree(stack({ ...card(), slots: { authorship: { type: 'human', id: 'a' } } }))]) {
    assert.notDeepEqual(schemaErrors(value, SCHEMA), [], JSON.stringify(value));
  }
});

test('the conformance cases have each new code', () => {
  const found = new Set(CASES.cases.flatMap(({ errorCodes }) => errorCodes));
  for (const code of ['unknown-area', 'fixed-region', 'child-not-permitted', 'unknown-source', 'unknown-column', 'too-deep', 'too-many']) {
    assert.ok(found.has(code), code);
  }
});

// A node that counts each read of its children.
function counted(reads, children) {
  return { ...fill('stack', { label: 'x' }), get children() { reads.count += 1; return children; } };
}

test('the walk of a very large or a very deep tree stops at the limits', () => {
  const reads = { count: 0 };
  const wide = counted(reads, Array.from({ length: 10000 }, () => counted(reads, [])));
  assert.deepEqual(codes(validateCompose(tree(wide), desk())), ['too-many']);
  assert.ok(reads.count <= 6, `${reads.count} reads`);
  reads.count = 0;
  let deep = counted(reads, []);
  for (let depth = 1; depth < 50; depth += 1) deep = counted(reads, [deep]);
  const errors = validateCompose(tree(deep), desk({ max_nodes: 60 }));
  assert.deepEqual(errors.map(({ path, code }) => [path, code]), [['root.children[0].children[0].children[0]', 'too-deep']]);
  assert.ok(reads.count <= 4, `${reads.count} reads`);
});

test('the depth of the tree and the depth of a fill are two limits', () => {
  // A contract that can hold itself, so that a fill can have each depth.
  const box = { ...CONTRACTS.card, name: 'box', data: { inner: { type: 'component', label: 'Inner', required: false, name: 'box' } } };
  const catalog = { ...CONTRACTS, box };
  const nested = (levels) => ({ component: 'box', version: box.version, data: levels ? { inner: nested(levels - 1) } : {} });
  const at = (levels) => {
    let root = nested(levels);
    for (let depth = 1; depth < MAX_TREE_DEPTH; depth += 1) root = stack(root);
    return composeDiagnostics(tree(root), desk({ allow: ['stack', 'box'], children: { stack: ['stack', 'box'] }, max_depth: MAX_TREE_DEPTH, max_nodes: 60 }), catalog);
  };
  assert.deepEqual(at(MAX_DEPTH), []);
  assert.deepEqual(codes(at(MAX_DEPTH + 1)), ['too-deep']);
});

test('a tree with no plain text in a name gets errors and does not throw', () => {
  const odd = { toString: 1, valueOf: 1 };
  assert.deepEqual(codes(validateCompose({ compose: odd, root: card() }, desk())), ['unknown-area']);
  assert.deepEqual(codes(validateCompose(tree({ ...fill('action-button', { label: 'Pay' }), action: odd }),
    desk({ allow: ['action-button'], children: undefined }))), ['unknown-action']);
  for (const name of ['toString', '__proto__', 'constructor']) {
    assert.deepEqual(codes(validateCompose(tree({ ...card(), component: name }), desk())).length, 1, name);
    assert.deepEqual(codes(validateCompose({ compose: name, root: card() }, desk())), ['unknown-area'], name);
  }
  assert.deepEqual(validateArrange({ arrange: odd, items: [card()] }, { regions: [{ name: 'a', allow: ['card'], max: 1 }] }),
    ['arrange: no region has the name [object Object]']);
});

test('the correction text names only the names of the page', () => {
  const text = correction(validateCompose(CASES.cases.find(({ name }) => name === 'a column that the source does not declare').compose, CASES.surface));
  assert.equal(text, 'root.data.source.columns[1] (unknown-column): Use one of these names: due, amount, status, payer.');
});

test('the correction text does not ask a model to correct an error of the page', () => {
  const page = ['late-result', 'page-state'].map((code) => diagnostic('(compose)', code, 'a page error'));
  assert.equal(correction(page), '');
  const own = diagnostic('compose', 'unknown-area', 'no area', { hint: 'Use answer.' });
  assert.equal(correction([...page, own], { maxErrors: 1 }), 'compose (unknown-area): Use answer.');
});

test('only a contract with an element of its own can be a node', () => {
  const folder = new URL('../src/', import.meta.url);
  const elements = new Set(readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.js'))
    .flatMap((name) => [...readFileSync(new URL(name, folder), 'utf8').matchAll(/static component = '([a-z-]+)'/g)].map((match) => match[1])));
  const parts = Object.values(CONTRACTS).filter(({ name, ai_content }) => ai_content && !elements.has(name)).map(({ name }) => name);
  assert.deepEqual([...PART_CONTRACTS].sort(), parts.sort());
  assert.ok(LAYOUT_PARTS.every((name) => elements.has(name)));
});

test('a declaration that is not valid causes a TypeError', () => {
  const refused = [
    [{ compose: [] }, /compose: must be a list of 1 to 10 areas/],
    [{ regions: [], ...desk() }, /regions: must be a list of 1 to 20 regions/],
    [{}, /regions: must be a list of 1 to 20 regions/],
    [desk({ name: 'Answer' }), /compose\[0\]\.name: must be a lowercase name/],
    [desk({ style: 'x' }), /compose\[0\]\.style: unknown key/],
    [desk({ allow: [] }), /compose\[0\]\.allow: must be a list/],
    [desk({ allow: ['stack', 'card', 'timeline'] }), /allow\[2\]: no contract has the name timeline/],
    [desk({ allow: ['stack', 'card', 'card'] }), /allow\[2\]: the name card is in the list two times/],
    [desk({ allow: ['stack', 'card', 'fact'] }), /allow\[2\]: fact has no element of its own, so it cannot be a node\. Use it in card\.facts$/],
    [desk({ allow: ['stack', 'card', 'rich-span'] }), /allow\[2\]: rich-span has .* Use it in rich-(paragraph|heading)\.content or rich-(paragraph|heading)\.content$/],
    [desk({ allow: ['stack', 'card', 'badge'] }), /allow\[2\]: badge has no model content, so a model cannot compose it/],
    [desk({ allow: ['stack', 'card', 'accordion'] }), /allow\[2\]: accordion has no model content/],
    [desk({ children: undefined }), /compose\[0\]\.children: must be an object/],
    [desk({ children: {} }), /children\.stack: a required key is missing/],
    [desk({ children: { stack: ['card'], grid: ['card'] } }), /children\.grid: must be a layout part that the area permits/],
    [desk({ children: { stack: ['table'] } }), /children\.stack\[0\]: the area does not permit table/],
    [desk({ max_depth: 0 }), /max_depth: must be an integer from 1 to 6/],
    [desk({ max_depth: 7 }), /max_depth: must be an integer from 1 to 6/],
    [desk({ max_nodes: 61 }), /max_nodes: must be an integer from 1 to 60/],
    [desk({ width: '400px' }), /width: must be narrow, medium or wide/],
    [desk({ bound: { 'fact.value': ['amount-due'] } }), /compose\[0\]\.bound: values is necessary with bound/],
    [desk({}, { fixed: [] }), /fixed: must be a list of 1 to 10 names/],
    [desk({}, { fixed: ['answer'] }), /fixed\[0\]: a region, an area or a fixed region already has the name answer/],
    [desk({}, { regions: [{ name: 'answer', allow: ['card'], max: 1 }] }), /compose\[0\]\.name: a region, an area or a fixed region already has/],
    [desk({}, { sources: { payments: [] } }), /sources\.payments: must be a list of 1 to 64 different column names/],
    [desk({}, { sources: { Payments: ['due'] } }), /sources\.Payments: the name must be a lowercase name/],
    [desk({}, { sources: { payments: ['due', 'due'] } }), /sources\.payments: must be a list of 1 to 64 different/],
    [{ regions: [{ name: 'a', allow: ['card'], max: 1 }], fixed: ['b'] }, /fixed: compose is necessary with fixed/],
    [{ regions: [{ name: 'a', allow: ['card'], max: 1 }], sources: { b: ['c'] } }, /sources: compose is necessary with sources/],
  ];
  for (const [declaration, message] of refused) {
    assert.throws(() => validateCompose(tree(card()), declaration), (error) => error instanceof TypeError && message.test(error.message), String(message));
  }
  assert.deepEqual(validateCompose(tree(stack(card())), desk()), []);
});

test('a surface with no compose area refuses each tree, and a surface with no region refuses each arrange fill', () => {
  assert.deepEqual(codes(validateCompose(tree(card()), { regions: [{ name: 'answer', allow: ['card'], max: 1 }] })), ['unknown-area']);
  assert.deepEqual(validateArrange({ arrange: 'answer', items: [card()] }, desk()), ['arrange: no region has the name answer']);
});
