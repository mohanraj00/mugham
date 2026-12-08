import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createReader } from '../src/envelope/envelope.js';
import { kitMessage, t } from '../src/locale.js';
import { CONTRACTS } from '../src/render/registry.js';
import { authorErrors, fillErrors } from '../src/render/validate.js';
import { readPage, replaceOnce, tutorialCases } from './browser/tutorial.mjs';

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
    if (position < tutorialCases.length) assert.ok(step.includes(`(${tutorialCases[position].folder}/README.md)`), step);
    else assert.match(step, /^\d+\. [^[\]]+ \(not written yet\)$/);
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

test('the release form preserves the entire body of the starter and the two solutions', () => {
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
