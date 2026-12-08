import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkOutput, MAX_OUTPUT, systemPrompt } from '../examples/cookbook/cookbook.js';
import { products } from '../examples/cookbook/products.js';
import { bindSource, brief, correction, validateArrange, validateCompose } from '../src/kit.js';
import { applyView } from '../src/render/source.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const product = products['library-desk'];
const declaration = product.surface;
const docs = read('docs/cookbook/01-library-desk.md');
const samples = new Map(product.samples.map(({ id, ...sample }) => [id, sample]));
const output = (id) => JSON.parse(samples.get(id).output);
const refused = 'account-overview-refused';
const correctionMessage = 'root.children[1].children[0].data.source.columns[1] (unknown-column): Use one of these names: title, due, status.';
const fences = /<!-- source: (\S+) -->\n```(json|text)\n([\s\S]*?)^\x60\x60\x60$/gm;
const blocks = [...docs.matchAll(fences)];

test('the system prompt is current and gives only public binding data', () => {
  const generated = systemPrompt(product);
  assert.equal(blocks[0][3], generated);
  const contracted = brief(['card', 'action-button', 'stack', 'tabs', 'table'], {
    labels: { 'action-button': 'Check renewal options' },
    values: declaration.values,
    bound: declaration.compose[0].bound,
  });
  assert.ok(generated.endsWith(contracted));
  const policy = JSON.parse(generated.split('Surface policy\n')[1].split('\n\nContract brief')[0]);
  assert.deepEqual(policy.actions, {
    'check-renewal': { label: 'Check renewal options', description: 'Checks which loans can be renewed.' },
  });
  assert.deepEqual(policy.compose.areas, declaration.compose);
  assert.deepEqual(policy.compose.fixed, declaration.fixed);
  assert.deepEqual(policy.arrange.regions, declaration.regions);
  assert.equal(policy.fill.component, product.fill);
  for (const [name, columns] of Object.entries(declaration.sources)) {
    assert.deepEqual(policy.sources[name].map((column) => column.name), columns);
    for (const row of product.sources[name].rows) assert.ok(!generated.includes(row.title), row.title);
  }
  assert.ok(!generated.includes(declaration.actions['check-renewal'].tool));
  assert.ok(!generated.includes(declaration.actor.id));
  const sentinel = structuredClone(product);
  sentinel.surface.values.overdue_count.value = 'PRIVATE_COUNT_TEST';
  sentinel.surface.actions['check-renewal'].arguments = { token: 'PRIVATE_ARGUMENT_TEST' };
  assert.equal(systemPrompt(sentinel), generated);
});

test('every cookbook block is checked and every output is an exact fixture', () => {
  assert.equal((docs.match(/^```\w+/gm) ?? []).length, blocks.length);
  const seen = new Set();
  for (const [, source, language, body] of blocks) {
    if (language === 'text') {
      assert.equal(source, 'tests/cookbook.test.mjs');
      assert.ok([systemPrompt(product), correctionMessage + '\n'].includes(body));
      continue;
    }
    assert.equal(source, 'examples/cookbook/products.js');
    const json = body.slice(0, -1);
    assert.ok(read(source).includes('`' + json + '`'));
    assert.ok(!seen.has(json));
    seen.add(json);
  }
  assert.deepEqual(seen, new Set(product.samples.map((sample) => sample.output)));
  for (const { question } of samples.values()) assert.ok(docs.includes('### ' + question + '\n'), question);
});

const goodIds = [...samples.keys()].filter((id) => id !== refused);
const caseNames = goodIds.map((id) => 'cookbook-library-' + id);

test('every stored good output passes the preview checks and matches a case example', () => {
  const cases = readdirSync(new URL('cases/', root)).filter((name) => name.startsWith('cookbook-library-'));
  assert.deepEqual(cases.sort(), caseNames.map((name) => name + '.json').sort());
  for (const id of goodIds) {
    const sample = samples.get(id);
    const { level, errors } = checkOutput(sample.output, product);
    assert.deepEqual(errors, [], id);
    const fixture = JSON.parse(read('cases/cookbook-library-' + id + '.json'));
    assert.equal(fixture.level, level, id);
    assert.equal(fixture.prompt, sample.question, id);
    assert.deepEqual(fixture.example, output(id), id);
    if (level === 'fill') assert.deepEqual(fixture.policy.components, [product.fill], id);
    if (level === 'arrange') {
      assert.deepEqual(fixture.policy.regions, declaration.regions, id);
      assert.deepEqual(fixture.bindings.actions, declaration.actions, id);
      assert.deepEqual(validateArrange(fixture.example, declaration), [], id);
    }
    if (level === 'compose') {
      assert.deepEqual(fixture.policy, { areas: declaration.compose, fixed: declaration.fixed }, id);
      assert.deepEqual(fixture.bindings.sources, Object.fromEntries(
        Object.entries(declaration.sources).map(([name, columns]) => [name, { columns }])), id);
      const { label, meaning } = declaration.values.overdue_count;
      assert.deepEqual(fixture.bindings.values, { overdue_count: { label, meaning } }, id);
    }
  }
});

test('each composed table has a valid view of the bound source', () => {
  const at = {};
  for (const [name, spec] of Object.entries(product.sources)) assert.deepEqual(bindSource(at, name, spec).errors, [], name);
  const shown = (table) => {
    const view = table.data.source;
    const { errors, result } = applyView(at, product.sources[view.source].rows, view, ['sort', 'filter', 'group', 'page', 'expand']);
    assert.deepEqual(errors, []);
    return result.rows;
  };
  const [count, tabs] = output('account-overview').root.children;
  const [loans, holds] = tabs.children;
  const expectedLoans = [
    { title: 'Lantern Seeds of the Salt Marsh', due: '2026-11-20' },
    { title: 'Rain Clocks of Fern Hollow', due: '2026-11-25' },
  ];
  assert.deepEqual(shown(output('overdue-loans').root), expectedLoans);
  assert.deepEqual(shown(loans), expectedLoans);
  assert.deepEqual(shown(holds), [
    { title: 'Cloud Nets for Reed Boats', state: 'ready' },
    { title: 'Clay Bells of the Dune Garden', state: 'waiting' },
  ]);
  assert.equal(tabs.data.selected, 'overdue');
  assert.equal(count.data.facts[0].data.value.bind, 'overdue_count');
  assert.equal(declaration.values.overdue_count.value, String(expectedLoans.length));
});

test('the stored bad output has the documented code and correction', () => {
  const { errors } = checkOutput(samples.get(refused).output, product);
  assert.equal(samples.get(refused).question, samples.get('account-overview').question);
  assert.deepEqual(errors, [{
    path: 'root.children[1].children[0].data.source.columns[1]',
    code: 'unknown-column',
    message: 'root.children[1].children[0].data.source.columns[1]: the source loans has no column borrower',
  }]);
  assert.equal(correction(errors), correctionMessage);
  assert.ok(blocks.some(([, , language, body]) => language === 'text' && body === correctionMessage + '\n'));
  assert.deepEqual(validateCompose(output(refused), declaration), errors);
  assert.deepEqual(checkOutput(samples.get('account-overview').output, product).errors, []);
});

test('the kit gives the codes in the common errors table', () => {
  const cases = [
    ['account-overview', (tree) => { tree.compose = 'desk-info'; }, 'fixed-region'],
    ['account-overview', (tree) => { tree.root.children[1] = tree.root.children[1].children[0]; }, 'child-not-permitted'],
    ['account-overview', (tree) => { tree.root.children[0].data.facts[0].data.value = '2'; }, 'model-text-not-allowed'],
    ['account-overview', (tree) => { tree.root.children[1].children[0].data.source.columns[1] = 'borrower'; }, 'unknown-column'],
    ['check-renewal', (fill) => { fill.items[1].action = 'waive-fee'; }, 'unknown-action'],
    ['check-renewal', (fill) => { fill.items[1].data.label = 'Renew every loan'; }, 'label-mismatch'],
    ['check-renewal', (fill) => { fill.items[0].slots = { authorship: { type: 'human', id: 'member' } }; }, 'not-allowed-value'],
  ];
  for (const [id, change, code] of cases) {
    const value = output(id);
    change(value);
    const { errors } = checkOutput(JSON.stringify(value), product);
    assert.deepEqual(errors.map((error) => error.code), [code]);
    assert.ok(docs.includes('| `' + code + '` |'));
  }
});

test('pasted input is bounded JSON and the preview requires bound rows', () => {
  const code = (text) => checkOutput(text, product).errors.map(({ code }) => code);
  assert.deepEqual(code(' '.repeat(MAX_OUTPUT + 1)), ['too-long']);
  assert.deepEqual(code('```json\n{}\n```'), ['invalid-format']);
  assert.deepEqual(code('[]'), ['type-mismatch']);
  assert.deepEqual(code('{"component":"image"}'), ['not-allowed-value']);
  assert.deepEqual(code('{"component":"card","version":"1.1.0","data":{"title":"<b>Notice</b>"}}'), []);
  const table = output('overdue-loans');
  delete table.root.data.source;
  table.root.data.rows = [];
  assert.deepEqual(code(JSON.stringify(table)), ['not-allowed-value']);
});

test('the case runner passes all seven examples with its fixed command', () => {
  const selected = caseNames.flatMap((name) => ['--case', name]);
  const run = spawnSync('python3', ['-B', 'tools/run_cases.py', '--command', 'python3 -B tests/fake_case_command.py cases',
    '--label', 'cookbook-library-fixtures', ...selected], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const { summary, cases } = JSON.parse(run.stdout);
  assert.deepEqual(summary.cases, { pass: 7, fail: 0, error: 0, skip: 0 });
  assert.equal(summary.case_score, 1);
  assert.equal(summary.check_score, 1);
  assert.deepEqual(cases.map(({ name }) => name).sort(), caseNames.slice().sort());
});
