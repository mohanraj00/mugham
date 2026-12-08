import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkOutput, MAX_OUTPUT, PROMPT_LIMIT, systemPrompt } from '../examples/cookbook/cookbook.js';
import { products } from '../examples/cookbook/products.js';
import { bindSource, brief, correction, fill, validateArrange, validateCompose } from '../src/kit.js';
import { applyView } from '../src/render/source.js';
import { correctionText, expectations, ownPageRefusal } from './browser/cookbook.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const fixturePath = 'examples/cookbook/products.js';
const docsSource = 'tests/cookbook.test.mjs';
const ownPage = 'examples/cookbook/own-page.html';
const fence = /^<!-- source: (\S+) -->\n\x60{3}(json|text|js)\n([\s\S]*?)^\x60{3}$/gm;
const quote = String.fromCharCode(96);
const caseName = (product, id) => 'cookbook-' + product.prefix + '-' + id;
const names = Object.values(expectations).flatMap((expected) =>
  Object.keys(expected.answers).map((id) => caseName(expected, id)));

function actionMetadata(actions, forCase = false) {
  return Object.fromEntries(Object.entries(actions).map(([id, { tool, label, description, confirm }]) => [id,
    { ...(forCase ? { tool } : confirm ? { confirm } : {}), label, description },
  ]));
}

function textFields(value) {
  const found = [];
  const visible = new Set(['title', 'summary', 'collapsed_summary', 'description', 'status', 'text', 'label',
    'columns', 'labels', 'name', 'date', 'date_label', 'units', 'x_label', 'y_label', 'value', 'cells', 'categories']);
  const visit = (node, field, path) => {
    if (typeof node === 'string' && visible.has(field)) found.push({ field, path, text: node });
    if (Array.isArray(node)) {
      node.forEach((item, index) => visit(item, field, path + '[' + index + ']'));
    } else if (node && typeof node === 'object') {
      for (const [key, item] of Object.entries(node)) {
        if (key !== 'source') visit(item, key, path ? path + '.' + key : key);
      }
    }
  };
  visit(value, '', '');
  return found;
}

const sentenceFields = new Set(['summary', 'collapsed_summary', 'description', 'status', 'text']);
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const numberTerms = (text) => text.match(/\d+(?:[.,-]\d+)*\b/g) ?? [];

function unsupportedText(value, product, prompt) {
  const allowed = new Set([...product.facts, product.noAnswer]);
  for (const action of Object.values(product.surface.actions)) {
    for (const text of [action.label, action.description, action.confirm?.label, action.confirm?.message]) {
      if (!text) continue;
      for (const { segment } of sentences.segment(text)) allowed.add(segment.trim());
    }
  }
  for (const { label } of Object.values(product.surface.values ?? {})) allowed.add(label);
  const knownNumbers = new Set(numberTerms(prompt));
  const errors = [];
  for (const { field, path, text } of textFields(value)) {
    if (sentenceFields.has(field) || /[.!?]$/.test(text.trim())) {
      for (const { segment } of sentences.segment(text)) {
        if (!allowed.has(segment.trim())) errors.push(path + ': ' + segment.trim());
      }
    }
    for (const number of numberTerms(text)) {
      if (!knownNumbers.has(number)) errors.push(path + ': no prompt number or date ' + number);
    }
  }
  return errors;
}

function treeNodes(node) {
  return [node, ...(node.children ?? []).flatMap(treeNodes)];
}

function valuesAtNodes(nodes, values) {
  return nodes.flatMap((node) => (node.data.facts ?? []).flatMap(({ data }) => {
    const binding = values?.[data.value?.bind];
    if (!binding) return [];
    return [[binding.label, binding.value, ...(binding.unit ? [binding.unit] : [])]];
  }));
}

test('all three products have a linked chapter and a common set of expectations', () => {
  const readme = read('docs/cookbook/README.md');
  assert.equal(Object.keys(products).length, 3);
  assert.deepEqual(Object.keys(expectations), Object.keys(products));
  assert.equal(new Set(Object.values(expectations).map(({ refusal }) => refusal.code)).size, 3);
  assert.ok(readme.includes('No run of a system prompt on a model made them.'));
  for (const { chapter } of Object.values(expectations)) assert.ok(readme.includes('](' + chapter + '.md)'));
  for (const [name, { chapter }] of Object.entries(expectations)) {
    const [link, ...more] = read('docs/cookbook/' + chapter + '.md').matchAll(/\]\(http:\/\/localhost:8000\/([^?)]+)\?product=([^)]+)\)/g);
    assert.equal(more.length, 0);
    assert.ok(read(link[1]).includes('src="cookbook.js"'), 'the link of ' + chapter + ' opens the page');
    assert.equal(link[2], name);
  }
  const files = readdirSync(new URL('cases/', root)).filter((file) => file.startsWith('cookbook-'));
  assert.deepEqual(files.sort(), names.map((name) => name + '.json').sort());
});

test('the own page section quotes the page and uses public kit imports', async (context) => {
  const page = read(ownPage);
  const section = read('docs/cookbook/README.md').split('\n## Use an answer in your own page\n')[1].split('\n## ')[0];
  const blocks = [...section.matchAll(fence)];
  assert.equal(blocks.length, 4);
  assert.equal([...section.matchAll(/^\x60{3}/gm)].length, 8);
  for (const [, source, language, code] of blocks) {
    assert.equal(source, ownPage);
    assert.equal(language, 'js');
    assert.ok(page.includes(code), code);
  }
  const scripts = [...page.matchAll(/<script type="module">\n([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  const imports = [...scripts[0][1].matchAll(/^import \{ (.+) \} from '([^']+)';$/gm)];
  assert.equal(imports.length, 1);
  assert.equal(imports[0][2], 'mugham');
  for (const [key, value] of Object.entries({
    HTMLElement: class {},
    CSSStyleSheet: class { replaceSync() {} },
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const publicKit = await import('../src/mugham.js');
  for (const name of imports[0][1].split(', ')) assert.ok(Object.hasOwn(publicKit, name), name);
  const map = page.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
  assert.deepEqual(JSON.parse(map), { imports: { mugham: '../../src/mugham.js' } });
});

test('the own page accepts the chapter answer and gives text for a refusal or invalid JSON', () => {
  const product = products['library-desk'];
  const desk = {};
  const message = { textContent: '', hidden: true };
  const specs = {};
  const outputs = [];
  const script = read(ownPage).match(/<script type="module">\n([\s\S]*?)<\/script>/)[1];
  // Run the page script with the kit validator in place of the DOM mount.
  const run = new Function('document', 'kit', script.replace(/\bimport \{ (.+) \} from 'mugham';/, 'const { $1 } = kit;')
    + '\nreturn renderAnswer;');
  const renderAnswer = run({ getElementById: (id) => ({ desk, correction: message })[id] }, {
    correction,
    defineComponents() {},
    bindSource(root, name, spec) {
      assert.equal(root, desk);
      specs[name] = spec;
      assert.deepEqual(bindSource(root, name, spec).errors, []);
    },
    surface(root, declaration) {
      assert.equal(root, desk);
      const { compose, fixed, sources, values, actor } = product.surface;
      assert.deepEqual(declaration, { compose, fixed, sources, values, actor });
      return { compose(value) {
        const errors = validateCompose(value, declaration);
        outputs.push({ value, errors });
        return errors;
      } };
    },
  });
  assert.deepEqual(specs, product.sources);
  assert.equal(outputs.length, 1);
  const { value, errors } = outputs[0];
  assert.deepEqual(errors, []);
  const sample = product.samples.find(({ id }) => id === 'overdue-loans');
  assert.deepEqual(value, JSON.parse(sample.output));
  const { source } = value.root.data;
  const checked = applyView(desk, specs.loans.rows, source, ['sort', 'filter']);
  assert.deepEqual(checked.errors, []);
  const rows = checked.result.rows.map(({ title, due }) => [title, due]);
  assert.deepEqual(rows, expectations['library-desk'].answers['overdue-loans'].tables['Overdue loans']);
  assert.deepEqual(message, { textContent: '', hidden: true });

  renderAnswer(JSON.stringify({ ...value, compose: 'desk-info' }));
  assert.equal(outputs.length, 2);
  assert.deepEqual(message, { textContent: correctionText(ownPageRefusal), hidden: false });

  renderAnswer('{');
  assert.equal(outputs.length, 2);
  assert.deepEqual(message, { textContent: 'The answer is not valid JSON. Give one JSON object.', hidden: false });
});

for (const [key, product] of Object.entries(products)) {
  const expected = expectations[key];
  const { refusal } = expected;
  const declaration = product.surface;
  const docs = read('docs/cookbook/' + expected.chapter + '.md');
  const generated = systemPrompt(product);
  const blocks = [...docs.matchAll(fence)];
  const samples = new Map(product.samples.map((sample) => [sample.id, sample]));
  const bad = samples.get(refusal.sample + '-refused');
  const output = (id) => JSON.parse(samples.get(id).output);

  test(key + ': the system prompt is current and includes only public data', () => {
    assert.equal(blocks[0][3], generated);
    const labels = Object.values(declaration.actions).map(({ label }) => label);
    const contracted = brief(expected.components, { labels: labels.length ? { 'action-button': labels } : {},
      values: declaration.values, bound: declaration.compose[0].bound });
    assert.ok(generated.endsWith(contracted));
    assert.ok(PROMPT_LIMIT < MAX_OUTPUT);
    assert.ok(generated.includes('Keep the JSON below 16000 characters'));
    assert.ok(generated.includes('Use only the Facts below for instructions and definitions.'));
    assert.ok(generated.includes('Facts\n' + product.facts.map((fact) => '- ' + fact).join('\n') + '\n'));
    const policy = JSON.parse(generated.split('Surface policy\n')[1].split('\n\nContract brief')[0]);
    assert.deepEqual(policy, {
      fill: { component: product.fill },
      arrange: { regions: declaration.regions },
      compose: { areas: declaration.compose, fixed: declaration.fixed },
      actions: actionMetadata(declaration.actions),
      sources: Object.fromEntries(Object.entries(product.sources).map(([name, { columns }]) =>
        [name, JSON.parse(JSON.stringify(columns.filter((column) => declaration.sources[name].includes(column.name))))])),
    });

    const sentinel = structuredClone(product);
    for (const [name, { rows }] of Object.entries(product.sources)) {
      for (const row of rows) {
        assert.ok(!generated.includes(JSON.stringify(row)), name);
        assert.ok(!generated.includes(JSON.stringify(row, null, 2)), name);
        for (const [column, item] of Object.entries(row)) {
          if (typeof item === 'string' && !policy.sources[name].find(({ name }) => name === column).values) {
            assert.ok(!generated.includes(JSON.stringify(item)), item);
          }
        }
      }
      sentinel.sources[name].rows = [{ hidden: 'PRIVATE_ROW_' + name }];
    }
    for (const [id, value] of Object.entries(sentinel.surface.values ?? {})) value.value = 'PRIVATE_VALUE_' + id;
    for (const [id, action] of Object.entries(sentinel.surface.actions)) {
      assert.ok(!generated.includes(action.tool), id);
      for (const argument of Object.values(action.arguments ?? {})) assert.ok(!generated.includes(String(argument)), id);
      action.tool = 'private.operation_' + id;
      action.arguments = { token: 'PRIVATE_ARGUMENT_' + id };
    }
    assert.ok(!generated.includes(declaration.actor.id));
    assert.equal(systemPrompt(sentinel), generated);
  });

  test(key + ': the chapter has the questions and exact checked excerpts', () => {
    assert.equal((docs.match(/^\x60{3}\w+/gm) ?? []).length, blocks.length);
    const answers = new Set();
    const short = [];
    const messages = [];
    for (const [, source, language, body] of blocks) {
      const text = body.slice(0, -1);
      if (language === 'json') {
        assert.equal(source, fixturePath);
        assert.ok(read(source).includes(quote + text + quote));
        assert.ok(!answers.has(text));
        answers.add(text);
      } else if (source === fixturePath) {
        assert.ok(read(source).includes(text));
        assert.ok(bad.output.split('\n').length > text.split('\n').length);
        assert.ok(bad.output.includes(text));
        short.push(text);
      } else {
        assert.equal(source, docsSource);
        messages.push(body);
      }
    }
    assert.deepEqual(answers, new Set(Object.keys(expected.answers).map((id) => samples.get(id).output)));
    assert.deepEqual(short, [refusal.excerpt]);
    assert.deepEqual(messages, [generated, correctionText(refusal) + '\n']);
    assert.ok(docs.includes('at ' + quote + refusal.path + quote));
    for (const { question } of samples.values()) assert.ok(docs.includes('### ' + question + '\n'), question);
  });

  test(key + ': good outputs pass with documented levels, declines, facts and case policies', () => {
    assert.equal(samples.size, product.samples.length);
    assert.deepEqual([...samples.keys()].filter((id) => id !== bad.id).sort(), Object.keys(expected.answers).sort());
    const seen = new Set();
    let questions = 0;
    let declines = 0;
    let factsGaps = 0;
    for (const [id, answer] of Object.entries(expected.answers)) {
      const sample = samples.get(id);
      const raw = output(id);
      const { level, errors } = checkOutput(sample.output, product);
      assert.deepEqual(errors, [], id);
      assert.ok(sample.output.length < PROMPT_LIMIT, id);
      assert.equal(level, answer.level, id);
      seen.add(level);
      if (answer.decline) {
        declines += 1;
        assert.equal(raw.data.title, 'Request unavailable', id);
        assert.ok(raw.data.summary.includes(answer.text), id);
        if (answer.factsGap) factsGaps += 1;
      } else if (answer.default) {
        assert.deepEqual(raw, fill(product.fill, product.defaultFill), id);
      } else {
        questions += 1;
      }
      assert.deepEqual(unsupportedText(raw, product, generated), [], id);

      const fixture = JSON.parse(read('cases/' + caseName(expected, id) + '.json'));
      assert.equal(fixture.level, level, id);
      assert.equal(fixture.prompt, sample.question, id);
      assert.deepEqual(fixture.example, raw, id);
      const terms = (generated + '\n' + sample.question).toLowerCase();
      for (const check of fixture.checks.filter(({ check }) => check === 'mentions')) {
        for (const term of check.texts) assert.ok(terms.includes(term.toLowerCase()), term);
      }
      if (level === 'fill') assert.deepEqual(fixture.policy.components, [product.fill], id);
      if (level === 'arrange') {
        assert.deepEqual(fixture.policy.regions, declaration.regions, id);
        assert.deepEqual(fixture.bindings.actions, actionMetadata(declaration.actions, true), id);
        assert.deepEqual(validateArrange(raw, declaration), [], id);
        if (answer.region) assert.equal(raw.arrange, answer.region, id);
        if (answer.confirm) {
          const button = raw.items.find((item) => item.component === 'action-button');
          const { message, label } = declaration.actions[button.action].confirm;
          assert.deepEqual([message, label], answer.confirm, id);
          assert.equal(Object.hasOwn(button, 'confirm'), false, id);
        }
      }
      if (level === 'compose') {
        assert.deepEqual(fixture.policy, { areas: declaration.compose, fixed: declaration.fixed }, id);
        assert.deepEqual(fixture.bindings.sources, Object.fromEntries(
          Object.entries(declaration.sources).map(([name, columns]) => [name, { columns }])), id);
        const bindings = Object.fromEntries(Object.entries(declaration.values ?? {})
          .map(([name, { value, ...metadata }]) => [name, metadata]));
        assert.deepEqual(fixture.bindings.values ?? {}, bindings, id);
      }
    }
    assert.ok(questions >= 5 && declines >= 2 && factsGaps >= 1);
    assert.deepEqual(seen, new Set(['fill', 'arrange', 'compose']));
  });

  test(key + ': Compose views show the expected bound data', () => {
    const at = {};
    for (const [name, spec] of Object.entries(product.sources)) assert.deepEqual(bindSource(at, name, spec).errors, [], name);
    for (const [id, { level, tables = {}, grids = {}, charts = {}, groups = [], other, bound = [], selected }] of Object.entries(expected.answers)) {
      if (level !== 'compose') continue;
      const nodes = treeNodes(output(id).root);
      const wanted = { ...tables, ...other?.tables, ...grids,
        ...Object.fromEntries(Object.entries(charts).map(([name, chart]) => [name, chart.rows])) };
      const shown = {};
      const groupNames = [];
      for (const { data } of nodes.filter(({ data }) => data.source)) {
        const value = data.source;
        const { errors, result } = applyView(at, product.sources[value.source].rows, value, ['sort', 'filter', 'group', 'page', 'expand']);
        assert.deepEqual(errors, [], id);
        shown[data.label ?? data.title] = result.rows.map((row) => value.columns.map((column) => String(row[column])));
        for (const group of result.groups ?? []) groupNames.push(group.value + ' (' + group.count + (group.count === 1 ? ' row)' : ' rows)'));
      }
      assert.deepEqual(shown, wanted, id);
      assert.deepEqual(groupNames, groups, id);
      assert.deepEqual(valuesAtNodes(nodes, declaration.values), bound, id);
      if (selected) assert.equal(nodes.find(({ component }) => component === 'tabs').data.selected, selected, id);
    }
    if (key === 'library-desk') {
      const overdue = product.sources.loans.rows.filter(({ status }) => status === 'overdue').length;
      assert.equal(declaration.values.overdue_count.value, String(overdue));
    }
  });

  test(key + ': the refused output and common errors give the documented codes', () => {
    const { level, errors } = checkOutput(bad.output, product);
    assert.equal(bad.question, samples.get(refusal.sample).question);
    assert.deepEqual(errors, [{
      path: refusal.path, code: refusal.code, message: refusal.path + ': ' + refusal.message,
    }]);
    assert.equal(correction(errors), correctionText(refusal));
    if (level === 'compose') assert.deepEqual(validateCompose(JSON.parse(bad.output), declaration), errors);
    if (level === 'arrange') assert.deepEqual(validateArrange(JSON.parse(bad.output), declaration), errors.map(({ message }) => message));
    assert.deepEqual(checkOutput(samples.get(refusal.sample).output, product).errors, []);

    for (const [id, change, code] of expected.common) {
      const value = output(id);
      change(value);
      assert.deepEqual(checkOutput(JSON.stringify(value), product).errors.map(({ code }) => code), [code], id);
    }
    const codes = new Set([...docs.matchAll(/\| \x60([^\x60]+)\x60 \|$/gm)].map(([, code]) => code));
    assert.deepEqual(codes, new Set([refusal.code, ...expected.common.map(([, , code]) => code)]));
  });
}

test('the sample language check rejects the old return-slot instructions and an added date', () => {
  const product = products['library-desk'];
  const sample = JSON.parse(product.samples.find(({ id }) => id === 'return-loan').output);
  const prompt = systemPrompt(product);
  sample.items[0].data.summary = 'Bring the item to the return slot. If the slot is closed, take the item to the desk.';
  assert.deepEqual(unsupportedText(sample, product, prompt), [
    'items[0].data.summary: Bring the item to the return slot.',
    'items[0].data.summary: If the slot is closed, take the item to the desk.',
  ]);
  sample.items[0].data.summary = product.facts[2];
  sample.items[0].data.date = '2099-01-01';
  assert.deepEqual(unsupportedText(sample, product, prompt), ['items[0].data.date: no prompt number or date 2099-01-01']);
});

test('pasted input is bounded JSON and the preview requires bound rows', () => {
  const product = products['library-desk'];
  const code = (text) => checkOutput(text, product).errors.map(({ code }) => code);
  const card = '{"component":"card","version":"1.1.0","data":{"title":"<b>Notice</b>"}}';
  assert.deepEqual(code(card.padEnd(MAX_OUTPUT)), []);
  assert.deepEqual(code(card.padEnd(MAX_OUTPUT + 1)), ['too-long']);
  assert.deepEqual(code(quote.repeat(3) + 'json\n{}\n' + quote.repeat(3)), ['invalid-format']);
  assert.deepEqual(code('[]'), ['type-mismatch']);
  assert.deepEqual(code('{"component":"image"}'), ['not-allowed-value']);
  assert.deepEqual(code(card), []);
  const table = JSON.parse(product.samples.find(({ id }) => id === 'overdue-loans').output);
  delete table.root.data.source;
  table.root.data.rows = [];
  assert.deepEqual(code(JSON.stringify(table)), ['not-allowed-value']);
});

test('the case runner passes all cookbook cases with its fixed command', () => {
  const selected = names.flatMap((name) => ['--case', name]);
  const run = spawnSync('python3', ['-B', 'tools/run_cases.py', '--command', 'python3 -B tests/fake_case_command.py cases',
    '--label', 'cookbook-fixtures', ...selected], { cwd: root, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const { summary, cases } = JSON.parse(run.stdout);
  assert.deepEqual(summary.cases, { pass: 22, fail: 0, error: 0, skip: 0 });
  assert.equal(summary.case_score, 1);
  assert.equal(summary.check_score, 1);
  assert.deepEqual(cases.map(({ name }) => name).sort(), names.slice().sort());
});
