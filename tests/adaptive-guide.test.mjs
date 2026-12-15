// Checks each code block of docs/guides/adaptive.md and docs/guides/design.md (mohanraj00/mugham#289).
// A JSON block is a declaration, a fill, or a fill with a declared width. If a text block follows a JSON block, the kit
// must refuse that block with the error texts of the text block, in their order. Each other JSON block must pass its
// check.
// The data in the guides is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateArrange, validateCompose, validateComposition, validateFill } from '../src/kit.js';
import { bindFollowUp, validateFollowUp } from '../src/actions/follow-up.js';
import { bindSource, checkView } from '../src/render/source.js';

const GUIDES = ['adaptive.md', 'design.md'];
const BLOCK = /^```(\w*)\n([\s\S]*?)^```$/gm;
// The view operations that the table declares in adaptive.md, "Bind a data source".
const OPERATIONS = ['sort', 'filter', 'group', 'page', 'expand'];
const OPERATIONS_TEXT = 'the table declares the operations `sort`, `filter`, `group`, `page` and `expand`';

function text(name) {
  return readFileSync(new URL(`../docs/guides/${name}`, import.meta.url), 'utf8');
}

// Give the samples of a guide in order: { value, expected, line }. expected is a list of error texts.
function samples(name) {
  const guide = text(name);
  const blocks = [...guide.matchAll(BLOCK)].map((match) => ({
    lang: match[1], code: match[2], line: guide.slice(0, match.index).split('\n').length,
  }));
  const result = [];
  for (const [index, block] of blocks.entries()) {
    if (block.lang === 'text') {
      assert.equal(blocks[index - 1]?.lang, 'json', `${name}:${block.line}: a text block must follow a JSON block`);
      continue;
    }
    assert.equal(block.lang, 'json', `${name}:${block.line}: a code block must be JSON or text`);
    const next = blocks[index + 1];
    const expected = next?.lang === 'text' ? next.code.trim().split('\n') : [];
    result.push({ value: JSON.parse(block.code), expected, line: block.line });
  }
  return result;
}

function kindOf(value) {
  if ('regions' in value) return 'declaration';
  if (Array.isArray(value.compose)) return 'compose declaration';
  if ('compose' in value) return 'compose';
  if ('fill' in value && 'width' in value) return 'composition';
  if ('arrange' in value) return 'arrange';
  if ('columns' in value && ('rows' in value || 'fetch' in value)) return 'source';
  if ('source' in value) return 'view';
  if ('template' in value) return 'follow-up binding';
  if ('followUp' in value) return 'follow-up';
  if ('component' in value) return 'fill';
  return 'unknown';
}

function check(name) {
  const counts = {};
  const declarations = [];
  let areas = null;
  let source = null;
  let binding = null;
  for (const { value, expected, line } of samples(name)) {
    const kind = kindOf(value);
    const where = `${name}:${line} (${kind})`;
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (kind === 'declaration') {
      // An invalid declaration causes a TypeError. A valid one gives the errors of the empty fill.
      assert.doesNotThrow(() => validateArrange({ arrange: value.regions[0].name, items: [] }, value), where);
      assert.deepEqual(expected, [], where);
      declarations.push(value);
    } else if (kind === 'arrange') {
      // The declaration with the region of the fill, or the first one for a region that no declaration has.
      const declaration = declarations.find(({ regions }) => regions.some((region) => region.name === value.arrange)) ?? declarations[0];
      assert.ok(declaration, `${where}: a declaration must come before an arrange fill`);
      assert.deepEqual(validateArrange(value, declaration), expected, where);
    } else if (kind === 'compose declaration') {
      assert.doesNotThrow(() => validateCompose({}, value), where);
      assert.deepEqual(expected, [], where);
      areas = value;
    } else if (kind === 'compose') {
      assert.ok(areas, `${where}: a declaration with areas must come before a compose tree`);
      assert.deepEqual(validateCompose(value, areas).map(({ message }) => message), expected, where);
    } else if (kind === 'source') {
      assert.deepEqual(expected, [], where);
      assert.deepEqual(bindSource({}, 'guide', value).errors, [], where);
      source = value;
    } else if (kind === 'view') {
      assert.ok(source, `${where}: a source spec must come before a view`);
      const root = {};
      assert.deepEqual(bindSource(root, value.source, source).errors, [], where);
      assert.deepEqual(checkView(root, value, OPERATIONS), expected, where);
    } else if (kind === 'follow-up binding') {
      assert.deepEqual(expected, [], where);
      binding = value;
    } else if (kind === 'follow-up') {
      assert.ok(binding, `${where}: a follow-up binding must come before a reference`);
      const root = {};
      bindFollowUp(root, binding.id, { label: binding.label, template: binding.template });
      assert.deepEqual(validateFollowUp(root, value), expected, where);
    } else if (kind === 'composition') {
      // A fill and the declared width of the part of the page that shows it. The fill check must accept the fill.
      assert.deepEqual(validateFill(value.fill), [], where);
      assert.deepEqual(validateComposition(value.fill, { width: value.width }), expected, where);
    } else if (kind === 'fill') {
      assert.deepEqual(validateFill(value), expected, where);
    } else {
      assert.fail(`${where}: the block is not a declaration or a fill`);
    }
  }
  return counts;
}

test('each code block of the adaptive screens guide is accepted, or refused with its error texts', () => {
  assert.ok(text('adaptive.md').includes(OPERATIONS_TEXT));
  const counts = check('adaptive.md');
  assert.deepEqual(counts, {
    declaration: 2, arrange: 7, source: 2, view: 2, fill: 5, 'follow-up binding': 1, 'follow-up': 2,
    'compose declaration': 1, compose: 3,
  });
});

test('each code block of the design guide is accepted, or refused with its error texts', () => {
  assert.deepEqual(check('design.md'), { fill: 2, composition: 1 });
});

test('a refused sample has a text block, and an accepted sample has none', () => {
  for (const name of GUIDES) {
    const refused = samples(name).filter((sample) => sample.expected.length);
    for (const sample of refused) assert.ok(sample.expected.every((line) => line.length > 0), `${name}:${sample.line}`);
  }
  assert.equal(samples('adaptive.md').filter((sample) => sample.expected.length).length, 10);
});
