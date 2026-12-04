// Checks each code block of docs/guides/adaptive.md and docs/guides/design.md (mohanraj00/mugham#289).
// A JSON block is a declaration or a fill. If a text block follows a JSON block, the kit must refuse that block
// with the error texts of the text block, in their order. Each other JSON block must pass its check.
// The data in the guides is synthetic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { validateArrange, validateFill } from '../src/kit.js';

const GUIDES = ['adaptive.md', 'design.md'];
const BLOCK = /^```(\w*)\n([\s\S]*?)^```$/gm;
// The view operations that the table declares in adaptive.md, "Bind a data source and its view operations".
const OPERATIONS = ['sort', 'filter', 'page'];
const OPERATIONS_TEXT = 'the table declares the operations `sort`, `filter` and `page`';

// The engines of view operations (#278) and follow-ups (#279). A block that uses an engine is checked only when
// that engine is in the checkout. Each other block is always checked. Remove this skip when the two engines are on main.
const SOURCE_ENGINE = new URL('../src/render/source.js', import.meta.url);
const FOLLOW_UP_ENGINE = new URL('../src/actions/follow-up.js', import.meta.url);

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
  if ('arrange' in value) return 'arrange';
  if ('columns' in value && ('rows' in value || 'fetch' in value)) return 'source';
  if ('source' in value) return 'view';
  if ('template' in value) return 'follow-up binding';
  if ('followUp' in value) return 'follow-up';
  if ('component' in value) return 'fill';
  return 'unknown';
}

async function check(name, skipped = []) {
  const counts = {};
  let declaration = null;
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
      declaration = value;
    } else if (kind === 'arrange') {
      assert.ok(declaration, `${where}: a declaration must come before an arrange fill`);
      assert.deepEqual(validateArrange(value, declaration), expected, where);
    } else if (kind === 'source') {
      assert.deepEqual(expected, [], where);
      source = value;
    } else if (kind === 'view') {
      assert.ok(source, `${where}: a source spec must come before a view`);
      if (!existsSync(SOURCE_ENGINE)) {
        skipped.push(where);
        continue;
      }
      const { bindSource, checkView } = await import(SOURCE_ENGINE);
      const root = {};
      assert.deepEqual(bindSource(root, value.source, source).errors, [], where);
      assert.deepEqual(checkView(root, value, OPERATIONS), expected, where);
    } else if (kind === 'follow-up binding') {
      assert.deepEqual(expected, [], where);
      binding = value;
    } else if (kind === 'follow-up') {
      assert.ok(binding, `${where}: a follow-up binding must come before a reference`);
      if (!existsSync(FOLLOW_UP_ENGINE)) {
        skipped.push(where);
        continue;
      }
      const { bindFollowUp, validateFollowUp } = await import(FOLLOW_UP_ENGINE);
      const root = {};
      bindFollowUp(root, binding.id, { label: binding.label, template: binding.template });
      assert.deepEqual(validateFollowUp(root, value), expected, where);
    } else if (kind === 'fill') {
      assert.deepEqual(validateFill(value), expected, where);
    } else {
      assert.fail(`${where}: the block is not a declaration or a fill`);
    }
  }
  return counts;
}

test('each code block of the adaptive screens guide is accepted, or refused with its error texts', async (t) => {
  assert.ok(text('adaptive.md').includes(OPERATIONS_TEXT));
  const skipped = [];
  const counts = await check('adaptive.md', skipped);
  for (const where of skipped) t.diagnostic(`not checked, because its engine is not in the checkout: ${where}`);
  assert.deepEqual(counts, {
    declaration: 1, arrange: 5, source: 1, view: 2, 'follow-up binding': 1, 'follow-up': 2,
  });
});

test('each code block of the design guide is accepted, or refused with its error texts', async () => {
  await check('design.md');
});

test('a refused sample has a text block, and an accepted sample has none', () => {
  for (const name of GUIDES) {
    const refused = samples(name).filter((sample) => sample.expected.length);
    for (const sample of refused) assert.ok(sample.expected.every((line) => line.length > 0), `${name}:${sample.line}`);
  }
  assert.equal(samples('adaptive.md').filter((sample) => sample.expected.length).length, 5);
});
