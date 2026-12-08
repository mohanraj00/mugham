import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { bindFollowUp, followUpBinding } from '../src/actions/follow-up.js';
import { createReader } from '../src/envelope/envelope.js';
import { kitMessage, t } from '../src/locale.js';
import { memoryStore, openQueue, queueFill } from '../src/offline/queue.js';
import { arrangeErrors } from '../src/render/arrange.js';
import { CONTRACTS } from '../src/render/registry.js';
import { bindSource, checkView } from '../src/render/source.js';
import { authorErrors, fillErrors } from '../src/render/validate.js';
import { readPage, replaceOnce, tutorialCases } from './browser/tutorial.mjs';
import { waitFor } from './browser/wait.js';

const root = new URL('../', import.meta.url);
const tutorial = new URL('examples/tutorial/', root);
const read = (url) => readFileSync(url, 'utf8');
const lesson = (folder) => read(new URL(`${folder}/README.md`, tutorial));
const BLOCK = /(?:^<!-- source: (\S+) -->\n)?^```([^\n]*)\n([\s\S]*?)^```$/gm;
const LINK = /\]\([ \t]*(?:<([^>\n]+)>|([^\s)]+))|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*(?:<([^>\n]+)>|(\S+))/gm;
const MODULE = /<script type="module">\n([\s\S]*?)<\/script>/g;
const IMPORT_MAP = /<script type="importmap">([\s\S]*?)<\/script>/;
const HEADINGS = ['Goal', 'Concept', 'Code to write', 'Expected result', 'Break it', 'Checkpoint', 'Full solution'];

function moduleOf(page) {
  const modules = [...page.matchAll(MODULE)];
  assert.equal(modules.length, 1, 'the desk has one inline module');
  return modules[0][1];
}

function samplesOf(markdown) {
  return [...markdown.matchAll(BLOCK)].map(([, source, language, code]) => ({ source, language, code }));
}

test('each lesson has the seven parts and the start page names all nine steps', () => {
  const index = read(new URL('README.md', tutorial));
  const steps = index.split('## Steps\n')[1].trim().split('\n');
  assert.equal(steps.length, 9);
  for (const [position, step] of steps.entries()) {
    assert.ok(step.startsWith(`${position + 1}. `), step);
    assert.ok(step.includes(`(${tutorialCases[position].folder}/README.md). `), step);
  }

  for (const { folder } of tutorialCases) {
    const markdown = lesson(folder);
    assert.deepEqual([...markdown.matchAll(/^## (.+)$/gm)].map(([, heading]) => heading), HEADINGS, folder);
    const goal = markdown.split('## Goal\n\n')[1].split('\n\n')[0];
    assert.match(goal, /^[^.\n]+\.$/, folder);
  }
});

test('each tutorial link and local import map entry has a target', () => {
  for (const path of readdirSync(tutorial, { recursive: true }).filter((name) => name.endsWith('.md'))) {
    const page = new URL(path, tutorial);
    const markdown = read(page).replace(BLOCK, '');
    for (const link of markdown.matchAll(LINK)) {
      const destination = link.slice(1).find(Boolean);
      assert.ok(destination, path);
      const url = new URL(destination, page);
      assert.equal(url.protocol, 'file:', destination);
      assert.ok(existsSync(url), `${path}: ${destination}`);
      if (url.hash) {
        const headings = [...read(url).replace(BLOCK, '').matchAll(/^#{1,6} (.+)$/gm)]
          .map(([, heading]) => heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-'));
        assert.ok(headings.includes(decodeURIComponent(url.hash.slice(1))), `${path}: ${destination}`);
      }
    }
  }

  for (const folder of ['starter', ...tutorialCases.map(({ folder }) => folder)]) {
    const html = readPage(folder);
    const page = new URL(`${folder}/index.html`, tutorial);
    assert.doesNotMatch(html, /<script[^>]*\bsrc=/);
    const map = IMPORT_MAP.exec(html);
    assert.ok(map && map.index < html.indexOf('<script type="module">'), folder);
    const { imports } = JSON.parse(map[1]);
    assert.equal(new URL(imports.mugham, page).href, new URL('src/mugham.js', root).href);
    assert.equal(new URL(imports['tutorial-checkpoint'], page).href, new URL('checkpoint.js', tutorial).href);
    for (const [, path] of html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)) {
      assert.ok(existsSync(new URL(path, page)), path);
    }
    assert.ok(existsSync(new URL('checkpoint.js', tutorial)));
  }
});

test('each code part is an exact part of its named solution', () => {
  for (const { folder } of tutorialCases) {
    const markdown = lesson(folder);
    const codeSection = markdown.split('## Code to write\n')[1].split('## Expected result')[0];
    const parts = samplesOf(codeSection);
    assert.ok(parts.length > 0, folder);
    for (const { source, language, code } of parts) {
      assert.equal(source, 'index.html');
      assert.ok(['html', 'js'].includes(language), language);
      const page = readPage(folder);
      const sourceText = language === 'html' ? page : moduleOf(page);
      assert.ok(('\n' + sourceText).includes('\n' + code), `${folder}: ${code.trim().split('\n')[0]}`);
    }
  }
});

test('one pass through the lesson edits produces the full solutions in order', () => {
  const code = (folder) => samplesOf(lesson(folder)).filter(({ source }) => source).map(({ code }) => code.trimEnd());
  const starter = readPage('starter');
  const [cardElement, cardSetup, answer, showCard] = code('01-card');
  const question = '      <h2 id="loan-heading">When must I return Tide tables?</h2>';
  const checkpointImport = "import 'tutorial-checkpoint';";
  let page = replaceOnce(starter, question, [question, cardElement].join('\n'));
  page = replaceOnce(page, checkpointImport, [checkpointImport + '\n' + cardSetup, answer, showCard].join('\n\n'));
  assert.equal(page, readPage('01-card'));

  const [threadElement, threadButton, threadSetup, questionEvents, replyEvent, showThread] = code('02-thread');
  page = replaceOnce(page, question + '\n' + cardElement, threadElement);
  page = replaceOnce(page, '      <button type="button" data-checkpoint="1">Check step 1</button>', threadButton);
  page = replaceOnce(page, cardSetup, threadSetup);
  page = replaceOnce(page, showCard, [questionEvents, replyEvent, showThread].join('\n\n'));
  assert.equal(page, readPage('02-thread'));

  const scriptEnd = '</script>\n</body>';
  const checkpoint = '    <section aria-labelledby="checkpoint-heading">';
  const append = (parts) => replaceOnce(page, scriptEnd, '\n' + parts.join('\n\n') + '\n' + scriptEnd);
  const addSection = (section) => replaceOnce(page, checkpoint, section + '\n' + checkpoint);
  const changeImport = (line) => replaceOnce(page, page.match(/^import .+ from 'mugham';$/m)[0], line);
  const advance = (number) => replaceOnce(page, `data-checkpoint="${number - 1}">Check step ${number - 1}`,
    `data-checkpoint="${number}">Check step ${number}`);

  const [record, citation, slots, producer, open] = code('03-source');
  const threadTag = '      <mu-thread id="loan-thread"></mu-thread>';
  const readThread = 'await thread.read([...question, reply]);';
  page = replaceOnce(page, threadTag, threadTag + '\n' + record);
  page = replaceOnce(page, 'const answer = {', citation + '\nconst answer = {');
  page = replaceOnce(page, '  slots: { authorship: helper },', slots);
  page = replaceOnce(page, '  metadata: { mugham: { actor: helper } },', producer);
  page = replaceOnce(page, readThread, open + '\n' + readThread);
  page = advance(3);
  assert.equal(page, readPage('03-source'));

  for (const [number, folder] of [[4, '04-receipt'], [5, '05-register']]) {
    const [section, imports, ...script] = code(folder);
    page = addSection(section);
    page = changeImport(imports);
    page = append(script);
    page = advance(number);
    assert.equal(page, readPage(folder));
  }

  const [followUpImport, bind, request] = code('06-follow-up');
  page = changeImport(followUpImport);
  const tableStart = "mount('table', {\n  label: 'Loan register',";
  page = replaceOnce(page, tableStart, bind + "\n\nmount('table', {\n" + request + "\n  label: 'Loan register',");
  page = advance(6);
  assert.equal(page, readPage('06-follow-up'));

  const [regionSection, regionImport, policy, arrange] = code('07-arrange');
  page = addSection(regionSection);
  page = changeImport(regionImport);
  page = append([policy, arrange]);
  page = advance(7);
  assert.equal(page, readPage('07-arrange'));

  const [mode, style] = code('08-theme');
  page = replaceOnce(page, '<html lang="en">', mode);
  page = replaceOnce(page, '</head>', style + '\n</head>');
  page = advance(8);
  assert.equal(page, readPage('08-theme'));

  const [queueSection, queueImport, action, queue, watch, connect] = code('09-offline');
  page = addSection(queueSection);
  page = changeImport(queueImport);
  page = append([action, queue + '\n' + watch, connect]);
  page = advance(9);
  assert.equal(page, readPage('09-offline'));

  // A duplicate top-level binding is a module syntax error. Check duplicate import lines as well.
  for (const { folder } of tutorialCases) {
    const script = moduleOf(readPage(folder));
    const imports = script.match(/^import\b.*$/gm);
    assert.equal(new Set(imports).size, imports.length, folder);
    const parsed = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: script, encoding: 'utf8' });
    assert.equal(parsed.status, 0, parsed.stderr || parsed.error?.message);
  }
});

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

async function runBrokenLesson(spec, id, element) {
  const setup = moduleOf(replaceOnce(readPage(spec.folder), spec.before, spec.after))
    .replace(/^import .+;\n/gm, '');
  const run = new AsyncFunction('document', 'defineComponents', 'defineThread', setup);
  await run({ getElementById(found) {
    assert.equal(found, id);
    return element;
  } }, () => {}, () => {});
}

test('the kit gives the exact card refusal for the documented change', async () => {
  const spec = tutorialCases[0];
  const markdown = lesson(spec.folder);
  const card = {};
  await runBrokenLesson(spec, 'loan-card', card);
  const errors = [...fillErrors(card.fill, CONTRACTS), ...authorErrors(card.fill, card.actor)];
  assert.deepEqual(errors, ['data.title: must be a string']);
  assert.deepEqual(samplesOf(markdown).filter(({ language }) => language === 'text').map(({ code }) => code.trimEnd()),
    [t('refusal.reason') + '\n' + t('refusal.next'), `card: ${errors.join('\n')}`]);
  assert.ok(markdown.includes('`' + spec.before.trim() + '`'));
  assert.ok(markdown.includes('`' + spec.after.trim() + '`'));
  assert.ok(markdown.includes(spec.notice) && markdown.includes(spec.detail));
});

test('the kit gives the exact thread refusal for the documented change', async () => {
  const spec = tutorialCases[1];
  const markdown = lesson(spec.folder);
  const reader = createReader();
  await runBrokenLesson(spec, 'loan-thread', {
    async read(events) {
      for (const event of events) reader.push(event, { actorFor: this.actorFor });
    },
  });
  const [question, reply] = reader.result().messages;
  assert.equal(question.state, 'final');
  assert.equal(reply.state, 'refused');
  assert.deepEqual(reply.errors, ['metadata.mugham.actor: a required field is missing']);
  assert.equal(reply.parts, undefined);
  assert.equal(samplesOf(markdown).find(({ language }) => language === 'text').code.trimEnd(),
    t('refusal.message') + '\n' + kitMessage(reply.errors[0], 'refusal') + '\n' + t('refusal.next'));
  assert.ok(markdown.includes('`' + spec.before.trim() + '`'));
  assert.ok(markdown.includes(spec.notice + '\n' + spec.detail));
});

function brokenPage(folder) {
  const spec = tutorialCases.find((each) => each.folder === folder);
  const markdown = lesson(folder);
  const output = samplesOf(markdown).filter(({ language }) => language === 'text').map(({ code }) => code.trimEnd());
  assert.deepEqual(output, [spec.notice, spec.detail].filter(Boolean), folder);
  assert.ok(markdown.includes('`' + spec.before.trim() + '`') || folder === '07-arrange', folder);
  if (spec.after) assert.ok(markdown.includes('`' + spec.after.trim() + '`'), folder);
  return replaceOnce(readPage(folder), spec.before, spec.after);
}

// Run the inline code to capture the inputs at the page's kit calls. The browser check exercises the renderers.
async function capturePage(page) {
  const nodes = new Map();
  const mounts = [];
  const handlers = new Map();
  const reader = createReader();
  let queue;
  let sends = 0;
  function getElementById(id) {
    if (!nodes.has(id)) {
      const node = new EventTarget();
      if (id === 'loan-thread') {
        node.read = async (events) => {
          for (const event of events) reader.push(event, { actorFor: node.actorFor });
        };
      }
      if (id === 'show-suggestions') node.getAttribute = () => 'false';
      nodes.set(id, node);
    }
    return nodes.get(id);
  }
  const kit = {
    defineThread() {},
    bindSource(root, name, spec) {
      assert.deepEqual(bindSource(root, name, spec).errors, []);
    },
    bindFollowUp,
    mount(component, data, options) {
      mounts.push({ component, data, ...options });
    },
    onAction: (root, handler) => handlers.set(root, handler),
    surface: (_root, declaration) => ({ arrange: (value) => arrangeErrors(value, declaration, CONTRACTS) }),
    memoryStore,
    async openQueue(options) {
      queue = await openQueue({ ...options, events: null, send(request) {
        sends += 1;
        return options.send(request);
      } });
      return queue;
    },
    queueActions() {},
    queueFill,
  };
  const setup = moduleOf(page).replace(/^import .+;\n/gm, '');
  await new AsyncFunction('document', ...Object.keys(kit), setup)({ getElementById }, ...Object.values(kit));
  const findMount = (component) => mounts.find((mounted) => mounted.component === component);
  const click = (id) => getElementById(id).dispatchEvent(new Event('click'));
  return { findMount, click, nodes, reader, handlers, queue, sends: () => sends };
}

function checkDetail(folder, component, errors) {
  const spec = tutorialCases.find((each) => each.folder === folder);
  assert.equal(spec.notice, t('refusal.reason') + '\n' + t('refusal.next'), folder);
  assert.equal(spec.detail, component + ': ' + errors.join('\n'), folder);
}

test('a citation with no locator refuses the card and keeps its final reply', async () => {
  const folder = '03-source';
  const { reader } = await capturePage(brokenPage(folder));
  const [, reply] = reader.result().messages;
  assert.equal(reply.state, 'final');
  assert.equal(reply.producer.label, 'Desk fixture');
  assert.equal(reply.parts[0].type, 'refusal');
  checkDetail(folder, 'card', reply.parts[0].errors);
});

test('a tool in the action fill is refused and the fixture keeps one receipt per key', async () => {
  const folder = '04-receipt';
  const { findMount } = await capturePage(brokenPage(folder));
  const { component, data } = findMount('action-button');
  checkDetail(folder, component, fillErrors({ component, version: '1.0.0', data }, CONTRACTS));

  const { nodes, handlers, click } = await capturePage(readPage(folder));
  const respond = handlers.get(nodes.get('renewal'));
  const result = { ok: true, key: 'fixture-key', message: 'Return Tide tables by 2026-05-20.' };
  const renew = (id) => respond('loan.renew', { loan_id: 'L-1' }, id, { key: result.key });
  let delivered = false;
  const first = renew('first').then((receipt) => { delivered = true; return receipt; });
  await Promise.resolve();
  assert.equal(delivered, false);
  click('deliver-receipt');
  const receipt = await first;
  assert.deepEqual(receipt, result);
  const retry = renew('retry');
  click('deliver-receipt');
  assert.equal(await retry, receipt);
});

test('the bound source refuses the unknown column and the row control requires a binding', async () => {
  const column = '05-register';
  const { findMount } = await capturePage(brokenPage(column));
  const table = findMount('table');
  const errors = checkView(table.parent, table.data.source, ['sort', 'filter', 'group', 'page', 'expand']);
  checkDetail(column, 'table', errors.map((error) => error.replace(/^value/, 'data.source')));

  const followUp = '06-follow-up';
  const invalid = (await capturePage(brokenPage(followUp))).findMount('table');
  assert.equal(followUpBinding(invalid.parent, invalid.data.follow_up.followUp), undefined);
  const valid = (await capturePage(readPage(followUp))).findMount('table');
  assert.deepEqual(followUpBinding(valid.parent, valid.data.follow_up.followUp).slots, ['title']);
  const before = Object.getOwnPropertyDescriptor(globalThis, 'CSSStyleSheet');
  Object.defineProperty(globalThis, 'CSSStyleSheet', { value: class { replaceSync() {} }, configurable: true });
  try {
    const { checkFollowUp } = await import('../src/render/follow-up-view.js');
    checkDetail(followUp, 'table', checkFollowUp(invalid.parent, invalid.data.follow_up, ['id', 'title', 'due']).errors);
  } finally {
    if (before) Object.defineProperty(globalThis, 'CSSStyleSheet', before);
    else delete globalThis.CSSStyleSheet;
  }
});

test('the arrangement returns the exact policy refusal for the fact', async () => {
  const folder = '07-arrange';
  const { click, nodes } = await capturePage(brokenPage(folder));
  click('show-suggestions');
  assert.equal(nodes.get('suggestion-result').textContent, 'items[1].component: the region loan-suggestions does not permit fact');
});

test('the tutorial palette passes the kit contrast pairs and the changed surface loses contrast', () => {
  const folder = '08-theme';
  const contrast = spawnSync(process.env.PYTHON || 'python3', ['-B', '-c', `
import json
import re
import sys
sys.path[:0] = ['tools', 'tests']
import tokens
from test_tokens import PAIRS, PAGE_PAIRS

def check(page):
    colors = {name: value['light'] for name, value in tokens.load()['tokens'].items()}
    for name, value in re.findall(r'--mu-(color-[a-z-]+): (#[a-f0-9]{6});', page):
        colors[name.replace('color-', 'color.', 1)] = value
    return [front + '/' + back for front, back, minimum in PAIRS + PAGE_PAIRS
            if tokens.contrast(colors[front], colors[back]) < minimum]

print(json.dumps([check(page) for page in json.load(sys.stdin)]))
`], { cwd: fileURLToPath(root), encoding: 'utf8', input: JSON.stringify([readPage(folder), brokenPage(folder)]) });
  assert.equal(contrast.status, 0, contrast.stderr || contrast.error?.message);
  const [good, bad] = JSON.parse(contrast.stdout);
  assert.deepEqual(good, []);
  assert.ok(bad.includes('color.text/color.surface'));
  assert.equal(t('check.failed'), 'Failed');
});

test('the offline renewal waits, then the age limit either permits it or gives the exact refusal', async () => {
  const folder = '09-offline';
  for (const expired of [true, false]) {
    const desk = await capturePage(expired ? brokenPage(folder) : readPage(folder));
    try {
      const result = desk.queue.perform({
        id: crypto.randomUUID(), key: crypto.randomUUID(), tool: 'loan.renew', arguments: { loan_id: 'L-3' },
      }, { isConnected: true, action: { label: 'Renew River maps' }, hold() {} });
      const waiting = await waitFor(() => desk.queue.entries[0], (record) => record?.state === 'queued');
      assert.equal(waiting.state, 'queued');
      assert.equal(desk.sends(), 0);
      desk.click('connect-fixture');
      const receipt = await result;
      assert.equal(receipt.ok, !expired);
      assert.equal(expired ? t('action.not_done') + ': ' + receipt.message : receipt.message, expired
        ? tutorialCases.find((each) => each.folder === folder).notice
        : 'Return River maps by 2026-05-26.');
      assert.equal(desk.sends(), expired ? 0 : 1);
      assert.deepEqual(desk.queue.entries, []);
    } finally {
      desk.queue.close();
    }
  }
});

test('the release form preserves the entire body of the starter and all nine solutions', () => {
  const generated = spawnSync(process.env.PYTHON || 'python3', ['-B', '-c', `
import json
from pathlib import Path
import sys
sys.path.insert(0, 'tools')
import bundle

root = bundle.build.ROOT
files = bundle.assets(root)
checkpoint = (root / bundle.TUTORIAL_CHECKPOINT).read_bytes()
base = 'https://cdn.jsdelivr.net/gh/mohanraj00/mugham@v1.3.0'
pages = json.load(sys.stdin)
print(json.dumps([bundle.tutorial_page(base, files, page, checkpoint) for page in pages]))
`], { cwd: fileURLToPath(root), encoding: 'utf8',
    input: JSON.stringify(['starter', ...tutorialCases.map(({ folder }) => folder)].map(readPage)) });
  assert.equal(generated.status, 0, generated.stderr || generated.error?.message);
  for (const [index, folder] of ['starter', ...tutorialCases.map(({ folder }) => folder)].entries()) {
    const online = JSON.parse(generated.stdout)[index];
    const local = readPage(folder);
    assert.equal(online.split('</head>')[1], local.split('</head>')[1], folder);
    assert.equal(moduleOf(online), moduleOf(local), folder);
    assert.doesNotMatch(online, /\/src\//);
  }
});

test('the one-file public entry exports the operations for all nine steps', async (context) => {
  for (const [key, value] of Object.entries({
    HTMLElement: class {},
    CSSStyleSheet: class { replaceSync() {} },
  })) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    context.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  const kit = await import('../src/mugham.js');
  const operations = [
    ['defineComponents', 'checkFill'],
    ['defineThread', 'readEnvelope'],
    ['defineThread'],
    ['mount', 'onAction'],
    ['bindSource', 'fill', 'mount'],
    ['bindFollowUp', 'defineThread'],
    ['surface', 'validateArrange'],
    [], // Theme and density use the bundled tokens and CSS on the page.
    ['openQueue', 'memoryStore', 'queueFill', 'queueActions'],
  ];
  for (const [index, names] of operations.entries()) {
    for (const name of names) assert.equal(typeof kit[name], 'function', `step ${index + 1}: ${name}`);
  }
});
