// Book samples name their checked source, as in the guides. Run the example's entry module with the real kit
// and a small DOM stand-in. The browser check uses the same HTML, module and kit in a browser.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const BOOK = new URL('docs/book/', ROOT);
const EXAMPLE = new URL('examples/book/', ROOT);
const GLOSSARY = new URL('glossary.md', BOOK);
const CHAPTERS = Array.from({ length: 25 }, (_, index) => String(index + 1).padStart(2, '0'));
const BLOCK = /(?:^<!-- (?:source: (\S+)|(diagram)) -->\n)?^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
const LINK = /\]\([ \t]*(?:<([^>\n]+)>|([^\s)]+))|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*(?:<([^>\n]+)>|(\S+))/gm;
const read = (url) => readFileSync(url, 'utf8');
const label = (url) => decodeURI(url.href.slice(ROOT.href.length));
const sample = (name) => read(new URL(name, EXAMPLE));

function pages(folder) {
  return readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.md')).sort()
    .map((name) => new URL(name, folder));
}

const documents = [...pages(BOOK), ...pages(EXAMPLE)];

function headings(markdown, depth = '1,6') {
  const pattern = new RegExp(`^#{${depth}}[ \\t]+(.+)$`, 'gm');
  return [...markdown.replace(BLOCK, '').matchAll(pattern)].map(([, heading]) => heading.trim().toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-'));
}

function localLinks(page) {
  return [...read(page).replace(BLOCK, '').matchAll(LINK)]
    .map(([, ...destinations]) => destinations.find(Boolean))
    .filter((destination) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(destination));
}

test('each book code sample is an exact part of a checked source', () => {
  const checked = new Map([
    ...CHAPTERS.flatMap((number) => ['html', 'js'].map((type) => [`${number}-loan-desk.${type}`, [type]])),
    ['01-unsafe-example.txt', ['js', 'html']], ['01-errors.txt', ['text']],
    ['03-refused.json', ['json']], ['03-corrected.json', ['json']], ['03-correction.txt', ['text']],
    ['05-events.js', ['js']], ['05-refusal.txt', ['text']], ['06-events.js', ['js']], ['07-cited-card.js', ['js']], ['08-refusal.txt', ['text']],
    ['09-refusals.json', ['json']], ['09-refusals.txt', ['text']], ['10-receipts.js', ['js']],
    ['13-loan-data.js', ['js']],
    ['17-loan-policy.js', ['js']], ['17-accepted.json', ['json']], ['17-refused.json', ['json']], ['17-refusal.txt', ['text']],
    ['18-cases/loan-answer.json', ['json']], ['18-fixed-answer.mjs', ['js']], ['18-case-commands.txt', ['sh']], ['18-case-scores.json', ['json']],
    ['19-loan-desk.css', ['css']],
    ['22-queue.js', ['js']], ['25-conformance.txt', ['sh']],
  ].map(([file, types]) => [`examples/book/${file}`, types]));
  const seen = new Set();
  for (const page of documents) {
    for (const [block, source, diagram, language, code] of read(page).matchAll(BLOCK)) {
      const where = `${label(page)}: ${block.split('\n')[0]}`;
      if (diagram) {
        assert.equal(language, 'text', where);
        continue;
      }
      assert.ok(checked.has(source), `${where}: name a checked source`);
      assert.ok(checked.get(source).includes(language), where);
      assert.ok(code.trim(), `${where}: give the sample code`);
      const original = read(new URL(source, ROOT));
      assert.ok(original.includes(code), `${where}: copy the sample exactly`);
      if (source === 'examples/book/18-cases/loan-answer.json') {
        assert.equal(code, original, `${where}: show the whole case file`);
      }
      seen.add(source);
    }
  }
  assert.deepEqual(seen, new Set(checked.keys()));
});

// A reader joins the samples of one file. A second import or declaration of a name is then a syntax error.
test('the samples of one script in a chapter give each import and each top-level declaration one time', () => {
  for (const page of pages(BOOK)) {
    const given = new Set();
    for (const [, source, , language, code] of read(page).matchAll(BLOCK)) {
      if (language !== 'js') continue;
      for (const [line] of code.matchAll(/^(?:import|export|const|let|class|(?:async )?function)\b.*$/gm)) {
        const key = `${source}: ${line}`;
        assert.ok(!given.has(key), `${label(page)} gives a line two times: ${key}`);
        given.add(key);
      }
    }
  }
});

// These chapters tell the reader to copy the whole shared file.
const SHARED_FILES = ['09-renewal-service.js', '13-loan-data.js', '22-queue.js'];

function checkExampleLineCoverage(chapters) {
  const available = new Set();
  const missing = [];
  const exampleFiles = readdirSync(EXAMPLE, { recursive: true }).sort()
    .filter((name) => /^\d{2}-/.test(name) && statSync(new URL(name, EXAMPLE)).isFile());

  for (const number of CHAPTERS) {
    const markdown = chapters.get(number);
    assert.ok(markdown, `missing chapter ${number}`);
    for (const [, , diagram, , code] of markdown.matchAll(BLOCK)) {
      if (diagram) continue;
      for (const line of code.split('\n')) available.add(line);
    }

    const files = exampleFiles.filter((name) => name.startsWith(`${number}-`))
      .map((name) => ({ name, lines: sample(name).split('\n') }));
    // The shared files are available in full when their chapter introduces them.
    for (const { name, lines } of files) {
      if (SHARED_FILES.includes(name)) {
        for (const line of lines) available.add(line);
      }
    }

    const moduleTag = `<script type="module" src="${number}-loan-desk.js"></script>`;
    for (const { name, lines } of files) {
      for (const [index, line] of lines.entries()) {
        if (!line.trim() || available.has(line)) continue;
        if (name.endsWith('.html') && line.trim() === moduleTag) continue;
        missing.push(`examples/book/${name}:${index + 1}: ${line}`);
      }
    }
    // Only earlier example files can supply lines that are absent from the book.
    for (const { lines } of files) for (const line of lines) available.add(line);
  }

  assert.ok(!missing.length, `${missing.length} example lines are missing from the chapters:\n${missing.join('\n')}`);
}

function chapterText() {
  return new Map(pages(BOOK).flatMap((page) => {
    const number = label(page).match(/^docs\/book\/(\d{2})-/)?.[1];
    return number ? [[number, read(page)]] : [];
  }));
}

test('each example line is available by the chapter that uses it', () => {
  checkExampleLineCoverage(chapterText());
});

test('line coverage reports a removed code line even if it appears in prose or later code', () => {
  const chapters = chapterText();
  const line = "const messageId = 'loan-explanation-1';";
  const chapter = chapters.get('06');
  const withoutLine = chapter.replace(`${line}\n`, '');
  assert.notEqual(withoutLine, chapter);
  chapters.set('06', `${withoutLine}\n${line}\n`);
  chapters.set('07', `${chapters.get('07')}\n\`\`\`js\n${line}\n\`\`\`\n`);
  assert.throws(() => checkExampleLineCoverage(chapters),
    /examples\/book\/06-events\.js:3: const messageId = 'loan-explanation-1';/);
});

test('the contents number the chapters in order and link to each written chapter', () => {
  const contents = read(new URL('README.md', BOOK));
  const entries = [...contents.matchAll(/^(\d+)\. (.*)$/gm)];
  assert.equal(entries.length, 25);
  for (const [index, [, number, entry]] of entries.entries()) {
    assert.equal(Number(number), index + 1);
    const prefix = number.padStart(2, '0');
    assert.match(entry, new RegExp(`^\\[[^\\]]+\\]\\(${prefix}-[a-z-]+\\.md\\)\\.`));
  }
});

test('each relative link in the book and example plan has a target', () => {
  for (const page of documents) {
    for (const destination of localLinks(page)) {
      const target = new URL(destination, page);
      const where = `${label(page)}: ${destination}`;
      assert.ok(existsSync(fileURLToPath(target)), where);
      if (target.hash && target.pathname.endsWith('.md')) {
        assert.ok(headings(read(target)).includes(decodeURIComponent(target.hash.slice(1))), where);
      }
    }
  }
});

test('each glossary link names one defined term', () => {
  const terms = headings(read(GLOSSARY), '2');
  assert.ok(terms.length > 0);
  assert.equal(new Set(terms).size, terms.length, 'define each glossary term one time');
  for (const page of documents) {
    for (const destination of localLinks(page)) {
      const target = new URL(destination, page);
      if (target.pathname !== GLOSSARY.pathname || !target.hash) continue;
      assert.ok(terms.includes(decodeURIComponent(target.hash.slice(1))), `${label(page)}: ${target.hash}`);
    }
  }
});

test('the book import table lists functions exported by their modules and covers the example imports', async (t) => {
  await loadPage(t, '01');
  const [, section] = read(new URL('README.md', BOOK)).split('## Function imports\n');
  assert.ok(section, 'the book gives a function import table');
  const rows = section.split('\n').filter((line) => line.startsWith('|')).slice(2);
  assert.ok(rows.length > 0);
  const documented = new Set();
  for (const row of rows) {
    const [, cells, path, link, builtin] = row.match(/^\| (.+) \| (?:\[`([^`]+)`\]\(([^)]+)\)|`(node:[^`]+)`) \|$/) ?? [];
    assert.ok(cells, row);
    const target = link ? new URL(link, BOOK) : builtin;
    if (link) assert.equal(label(target), path, row);
    const exported = await import(target);
    for (const name of cells.split(', ')) {
      const fn = name.match(/^`([a-zA-Z]\w*)`$/)?.[1];
      assert.ok(fn, row);
      assert.equal(typeof exported[fn], 'function', `${path ?? builtin} must export ${fn}`);
      const key = `${target}#${fn}`;
      assert.ok(!documented.has(key), `list ${key} once`);
      documented.add(key);
    }
  }
  for (const name of readdirSync(EXAMPLE).filter((file) => /\.m?js$/.test(file))) {
    const source = new URL(name, EXAMPLE);
    for (const [, bindings, path] of read(source).matchAll(/^import \{([^}]+)\} from '([^']+)';$/gm)) {
      const target = path.startsWith('node:') ? path : new URL(path, source);
      const exported = await import(target);
      for (const binding of bindings.split(',')) {
        const fn = binding.trim().split(/\s+as\s+/)[0];
        if (typeof exported[fn] === 'function') assert.ok(documented.has(`${target}#${fn}`), `${name}: list ${fn} in the import table`);
      }
    }
  }
});

class TestNode extends EventTarget {
  children = [];
  attributes = new Map();
  dataset = {};
  style = {};

  constructor(tag) {
    super();
    this.tag = tag;
  }

  append(...children) {
    for (const child of children) if (child instanceof TestNode) child.parent = this;
    this.children.push(...children);
  }
  prepend(child) {
    if (child.parent) child.remove();
    child.parent = this;
    this.children.unshift(child);
  }
  before(node) {
    if (node === this) return;
    if (node.parent) node.remove();
    node.parent = this.parent;
    this.parent.children.splice(this.parent.children.indexOf(this), 0, node);
  }
  insertBefore(node, next) {
    node.remove();
    node.parent = this;
    const at = next === null ? this.children.length : this.children.indexOf(next);
    this.children.splice(at, 0, node);
    if (node.isConnected) node.connect();
  }
  connect() {
    this.connectedCallback?.();
    for (const child of this.children) child.connect?.();
  }
  replaceChildren(...children) {
    for (const child of this.children) if (child instanceof TestNode) child.parent = null;
    this.children = [];
    this.append(...children);
  }
  remove() {
    if (!this.parent) return;
    this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
  replaceWith(node) {
    const parent = this.parent;
    parent.children.splice(parent.children.indexOf(this), 1, node);
    this.parent = null;
    node.parent = parent;
  }
  setAttribute(name, value) {
    this.attributes.set(name, value);
    if (name === 'data-state') this.dataset.state = value;
  }
  getAttribute(name) { return this.attributes.has(name) ? String(this.attributes.get(name)) : null; }
  removeAttribute(name) { this.attributes.delete(name); }
  get id() { return this.attributes.get('id'); }
  get nodeType() { return 1; }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() {
    const siblings = this.parent?.children ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  get parentNode() { return this.parent; }
  getRootNode() { return this.parent?.getRootNode() ?? this; }
  get isConnected() { return this.getRootNode().tag === 'html' || Boolean(this.getRootNode().host?.isConnected); }
  get classList() { return { contains: (name) => this.attributes.get('class')?.split(' ').includes(name) ?? false }; }
  get firstElementChild() { return this.children.find((child) => child instanceof TestNode); }
  get textContent() { return this.children.map((child) => child.textContent ?? child).join(''); }
  set textContent(textContent) { this.replaceChildren(testText(textContent)); }

  contains(node) { return this === node || this.children.some((child) => child.contains?.(node)); }
  focus() {
    let root = this;
    while (root.parent) root = root.parent;
    root.activeElement = this;
  }
  querySelectorAll(selector) {
    const namedPart = selector.match(/^\[part="([^"]+)"\]$/)?.[1];
    const attribute = selector.match(/^\[(data-mu-(?:region|fixed))\]$/)?.[1];
    const cssClass = selector.match(/^\.([a-z-]+)$/)?.[1];
    const tags = /^(?:[a-z-]+, )*[a-z-]+$/.test(selector) ? selector.split(', ') : null;
    assert.ok(namedPart || attribute || cssClass || tags || ['*', 'input:checked'].includes(selector),
      `test DOM does not support ${selector}`);
    const matches = (node) => namedPart ? node.attributes.get('part') === namedPart
      : attribute ? node.attributes.has(attribute)
      : cssClass ? node.classList.contains(cssClass)
      : tags ? tags.includes(node.tag) : selector === '*' || (node.tag === 'input' && node.checked);
    return this.children.filter((child) => child instanceof TestNode)
      .flatMap((child) => [...(matches(child) ? [child] : []), ...child.querySelectorAll(selector)]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }

  dispatchEvent(event) {
    if (event.bubbles && !Object.hasOwn(event, 'composedPath')) {
      const path = [];
      for (let at = this; at; at = at.parent ?? (event.composed ? at.host : null)) path.push(at);
      Object.defineProperty(event, 'composedPath', { value: () => path });
    }
    const allowed = super.dispatchEvent(event);
    const parent = this.parent ?? (event.composed ? this.host : null);
    if (event.bubbles && !event.cancelBubble && parent) return parent.dispatchEvent(event) && allowed;
    return allowed;
  }
}

function testText(textContent) {
  return Object.defineProperty({ textContent }, 'children', { value: [] });
}

async function loadPage(t, number) {
  const page = new URL(`${number}-loan-desk.html`, EXAMPLE);
  const html = read(page);
  assert.match(html, /<h1>Loan desk<\/h1>/);
  const heading = Number(number) >= 5 && Number(number) <= 8 ? 'Loan conversation' : 'When must I return Tide tables?';
  assert.equal(html.match(/<section id="answer" aria-labelledby="question">\s*<h2 id="question">([^<]+)<\/h2>/)?.[1], heading);
  const resources = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(([, url]) => new URL(url, page));
  for (const url of resources) assert.ok(existsSync(url), label(url));
  const script = [...html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)]
    .map(([, src]) => new URL(src, page)).find((url) => url.href === new URL(`${number}-loan-desk.js`, EXAMPLE).href);
  assert.ok(script, 'the page loads its sample script');

  const elements = new Map();
  const nodes = new Map();
  const root = new TestNode('html');
  const opened = [];
  const dom = {
    Node: TestNode,
    HTMLElement: TestElement,
    CSSStyleSheet: class { replaceSync() {} },
    MutationObserver: class { disconnect() {} },
    requestAnimationFrame: (callback) => setImmediate(callback),
    window: { open: (...args) => opened.push(args) },
    customElements: {
      get: (name) => elements.get(name),
      define: (name, element) => elements.set(name, element),
    },
    document: {
      documentElement: root,
      getElementById(id) {
        if (nodes.has(id)) return nodes.get(id);
        const match = html.match(new RegExp(`<([a-z][a-z0-9-]*)[^>]*\\bid="${id}"[^>]*>`));
        if (!match) return null;
        const node = dom.document.createElement(match[1]);
        nodes.set(id, node);
        node.hidden = /\bhidden\b/.test(match[0]);
        if (id === 'adaptive-screen') {
          root.append(node);
          for (const [, childId, attribute, name] of html.matchAll(/id="(adaptive-area|adaptive-source)" (data-mu-(?:region|fixed))="([^"]+)"/g)) {
            const child = this.getElementById(childId);
            child.setAttribute(attribute, name);
            child.dataset[attribute === 'data-mu-region' ? 'muRegion' : 'muFixed'] = name;
            node.append(child);
          }
          const fallback = this.getElementById('answer-fallback');
          if (fallback) this.getElementById('adaptive-area').append(fallback);
        }
        if (id === 'production-root') {
          root.append(node);
          for (const childId of ['queued-renewal', 'pending-actions', 'session-thread', 'verified-thread']) {
            const child = this.getElementById(childId);
            if (child) node.append(child);
          }
        }
        if (['answer-fallback', 'adaptive-source'].includes(id)) {
          node.textContent = html.slice(match.index + match[0].length).split('</p>')[0];
        }
        if (id === 'loan-data') {
          root.append(node);
          // The source opens when its table connects, after mount sets the fill.
          const append = node.append.bind(node);
          node.append = (...children) => {
            append(...children);
            for (const child of children) child.connectedCallback?.();
          };
        }
        if (match[1] === 'select') {
          const options = html.slice(match.index + match[0].length).split('</select>')[0];
          node.value = options.match(/<option value="([^"]*)"/)[1];
        }
        return node;
      },
      createElement: (tag) => new (elements.get(tag) ?? TestNode)(tag),
      createElementNS: (_namespace, tag) => new TestNode(tag),
      createTextNode: testText,
    },
  };
  for (const [key, value] of Object.entries(dom)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  // A browser evaluates the desk modules again for each page. Give each test DOM its own copies of those modules.
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      const result = nextResolve(specifier, context);
      const url = new URL(result.url);
      if (!result.url.startsWith(EXAMPLE.href) || !url.pathname.endsWith('-loan-desk.js')) return result;
      url.searchParams.set('test', t.name);
      return { ...result, url: url.href };
    },
  });
  try {
    const module = await import(script.href);
    return { module, elements, opened, root, node: dom.document.getElementById };
  } finally {
    hook.deregister();
  }
}

class TestElement extends TestNode {
  attachShadow() {
    this.shadowRoot = new TestNode();
    this.shadowRoot.host = this;
    return this.shadowRoot;
  }
}

function refusal(card) {
  const [status, details] = card.shadowRoot.children[0].children;
  return [status.textContent, details.children[0].textContent, details.children[1].textContent];
}

test('chapter 1 shows the answer and renders the false link as literal text', async (t) => {
  const { node } = await loadPage(t, '01');
  const answer = node('answer');

  assert.equal(answer.children.length, 1);
  const [card] = answer.children;
  assert.equal(card.fill.component, 'card');
  const [article] = card.shadowRoot.children;
  assert.equal(article.attributes.get('aria-label'), 'Tide tables');
  assert.match(article.textContent, /Return this book by 6 May 2026\./);
  assert.match(article.textContent, /Author: Loan helper \(agent, loan-helper\)/);

  const [assignment, output] = sample('01-unsafe-example.txt').trimEnd().split('\n\n');
  assert.match(assignment, /\.innerHTML = modelOutput;/);
  assert.match(output, /<a href="#pay-now">Pay now<\/a>/);
  for (const number of CHAPTERS) {
    for (const type of ['html', 'js']) {
      assert.doesNotMatch(sample(`${number}-loan-desk.${type}`), /innerHTML|01-unsafe-example/);
    }
  }
  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, summary: output } };
  const [, summary] = card.shadowRoot.children[0].children;
  assert.deepEqual(summary.children, [{ textContent: output }]);
});

test('chapter 1 shows the exact refusal for a number and throws before mounting an undefined card', async (t) => {
  const { elements, node } = await loadPage(t, '01');
  const answer = node('answer');
  const [card] = answer.children;
  const original = card.fill;
  const [status, detail, mountError] = sample('01-errors.txt').trimEnd().split('\n\n');
  card.fill = { ...original, data: { ...original.data, title: 6 } };
  assert.equal(card.dataset.state, 'refused');
  assert.deepEqual(refusal(card), [status, 'Technical details', detail]);
  card.fill = original;
  assert.equal(card.dataset.state, 'default');
  assert.equal(card.shadowRoot.children[0].attributes.get('aria-label'), 'Tide tables');

  const { mount } = await import('../src/kit.js');
  elements.delete('mu-card');
  const parent = new TestNode();
  assert.throws(() => mount('card', original.data, { parent }), { name: 'TypeError', message: mountError });
  assert.deepEqual(parent.children, []);
});

test('chapter 2 shows the declared date and refuses an undeclared key or an invalid date', async (t) => {
  const { node } = await loadPage(t, '02');
  const [card] = node('answer').children;
  assert.match(card.shadowRoot.textContent, /Tide tablesDue: 2026-05-06/);
  assert.doesNotMatch(card.shadowRoot.textContent, /Return this book by/);

  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, date_label: 'Return by' } };
  assert.match(card.shadowRoot.textContent, /Return by: 2026-05-06/);
  const { date_label: _label, ...withoutLabel } = original.data;
  card.fill = { ...original, data: withoutLabel };
  assert.match(card.shadowRoot.textContent, /Date: 2026-05-06/);
  card.fill = { ...original, data: { ...original.data, date_label: 'D'.repeat(40) } };
  assert.equal(card.dataset.state, 'default');
  card.fill = { ...original, data: { ...original.data, date_label: 'D'.repeat(41) } };
  assert.equal(card.dataset.state, 'refused');
  assert.match(refusal(card)[2], /^card: data\.date_label:/);
  const { date, ...data } = original.data;
  card.fill = { ...original, data: { ...data, due_date: date } };
  assert.equal(card.dataset.state, 'refused');
  assert.match(refusal(card)[2], /^card: data\.due_date:/);
  for (const invalid of ['6 May 2026', '2026-05-40']) {
    card.fill = { ...original, data: { ...data, date: invalid } };
    assert.equal(card.dataset.state, 'refused');
    assert.match(refusal(card)[2], /^card: data\.date:/);
  }
  card.fill = { ...original, data };
  assert.equal(card.dataset.state, 'default');
  assert.doesNotMatch(card.shadowRoot.textContent, /Due:/);
});

test('chapter 3 shows the stable error codes and correction, then accepts the corrected fill', async (t) => {
  const { node } = await loadPage(t, '03');
  const card = node('loan-card');
  assert.equal(card.dataset.state, 'refused');
  assert.equal(card.fill, null);
  assert.equal(node('codes').textContent, 'missing-required, invalid-format');
  assert.equal(node('correction').textContent, sample('03-correction.txt').trimEnd());

  node('repair').dispatchEvent(new Event('click'));
  assert.equal(card.dataset.state, 'default');
  assert.deepEqual(card.fill, JSON.parse(sample('03-corrected.json')));
  assert.match(card.shadowRoot.textContent, /Tide tablesDue: 2026-05-06/);
  assert.equal(node('codes').textContent, '');
  assert.equal(node('correction').textContent, '');
});

test('chapter 4 shows a named actor, refuses a different actor and keeps text when the card fails', async (t) => {
  const { module: { showMessage }, node } = await loadPage(t, '04');
  const article = node('message');
  const status = node('message-status');
  const card = node('loan-card');
  assert.equal(article.hidden, false);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(node('message-text').textContent, 'Here is the return date for this loan.');
  assert.match(card.shadowRoot.textContent, /Tide tablesDue: 2026-05-06.*Author: Loan helper \(agent, loan-helper\)/);

  const answer = card.fill;
  const envelope = { envelope: 1, agui: '1.0', messageId: 'loan-answer-1', actor: answer.slots.authorship, state: 'final',
    parts: [{ type: 'text', text: 'Here is the return date for this loan.' }, { type: 'component', format: 2, fill: answer }] };
  showMessage({ ...envelope, actor: { type: 'human', id: 'reader' } });
  assert.equal(article.hidden, true);
  assert.equal(status.textContent, 'Refused message. Actor check failed.');

  showMessage({ ...envelope, actor: { ...envelope.actor, name: 'Other name' } });
  assert.equal(article.hidden, false);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(status.textContent, '');

  showMessage({ ...envelope, parts: [envelope.parts[0], { ...envelope.parts[1], fill: JSON.parse(sample('03-refused.json')) }] });
  assert.equal(article.hidden, false);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(node('message-text').textContent, 'Here is the return date for this loan.');
  assert.equal(card.hidden, true);
  assert.equal(status.textContent, 'The card did not pass its checks.');
});

function findNode(root, matches) {
  if (matches(root)) return root;
  for (const child of root.children ?? []) {
    const node = findNode(child, matches);
    if (node) return node;
  }
  return null;
}

const part = (root, name) => findNode(root, (node) => node.attributes?.get('part') === name);
const click = (node) => node.dispatchEvent(new Event('click'));
const settle = () => new Promise(setImmediate);

function requestsFrom(element) {
  const requests = [];
  element.addEventListener('mu-action', (event) => requests.push(event.detail));
  return requests;
}

test('chapter 5 shows the person and agent in order and refuses a message with no actor', async (t) => {
  const { node } = await loadPage(t, '05');
  const thread = node('loan-thread');
  assert.equal(thread.state, 'ended');
  const list = part(thread.shadowRoot, 'list');
  assert.deepEqual(list.children.map((item) => item.firstElementChild.attributes.get('aria-label')), [
    'Message from Loan reader, Person', 'Message from Loan helper, Agent',
  ]);
  assert.match(list.children[0].textContent, /When must I return Tide tables\?/);
  const card = findNode(list.children[1], (item) => item.constructor?.component === 'card');
  assert.match(card.shadowRoot.textContent, /Due: 2026-05-06/);

  await thread.read([{ type: 'TEXT_MESSAGE_START', messageId: 'missing-actor' }]);
  const refused = list.children.at(-1);
  assert.equal(refused.dataset.state, 'refused');
  assert.equal(refused.firstElementChild.attributes.get('aria-label'), 'Refused message');
  assert.equal(part(refused, 'reason').textContent, sample('05-refusal.txt').trimEnd());
});

test('chapter 6 leaves text partial when the source ends and marks it final after the end event', async (t) => {
  const { node } = await loadPage(t, '06');
  const thread = node('loan-thread');
  const list = part(thread.shadowRoot, 'list');
  const item = list.children[1];
  assert.equal(thread.state, 'ended');
  assert.equal(thread.messages[1].state, 'partial');
  assert.equal(part(item, 'state').textContent, 'Partial');
  assert.equal(thread.messages[1].parts[0].text, 'Tide tables is due ');

  click(node('finish-answer'));
  await settle();
  assert.equal(thread.state, 'ended');
  assert.equal(thread.messages[1].state, 'final');
  assert.equal(list.children[1], item);
  assert.equal(part(item, 'state'), null);
  assert.match(item.textContent, /Tide tables is due on 6 May 2026\./);
  assert.equal(thread.messages[2].parts[0].fill.component, 'card');
});

test('chapter 7 shows the author and local citation and refuses a non-HTTPS locator', async (t) => {
  const { node, opened } = await loadPage(t, '07');
  const thread = node('loan-thread');
  const item = part(thread.shadowRoot, 'list').children.at(-1);
  const card = findNode(item, (entry) => entry.constructor?.component === 'card');
  const locator = 'https://example.invalid/loan-register#L-1';
  const [shortCredit, fullCredit] = part(card.shadowRoot, 'authorship').children;
  assert.equal(shortCredit.textContent, 'Author: same as the message');
  assert.equal(shortCredit.attributes.get('aria-hidden'), 'true');
  assert.equal(fullCredit.textContent, 'Author: Loan helper (agent, loan-helper)');
  assert.equal(fullCredit.attributes.has('aria-hidden'), false);
  assert.equal(part(card.shadowRoot, 'citation').textContent, 'Source: Loan register, record L-1');
  assert.equal(part(card.shadowRoot, 'locator').textContent, locator);
  assert.equal(node('loan-source').textContent, '');
  click(part(card.shadowRoot, 'open'));
  assert.equal(node('loan-source').textContent, 'Fixture record L-1: Tide tables is due on 6 May 2026.');
  assert.deepEqual(opened, []);

  const { citedAnswer } = await import('../examples/book/07-cited-card.js');
  const bad = structuredClone(citedAnswer);
  bad.content.fill.slots.citation.locator = locator.replace('https:', 'http:');
  await thread.read([bad]);
  assert.equal(thread.messages.at(-1).state, 'final');
  assert.equal(thread.messages.at(-1).parts[0].type, 'refusal');
  assert.equal(findNode(item, (entry) => entry.constructor?.component === 'card'), null);
  assert.equal(part(item, 'reason').textContent, 'This content did not show because it did not match the rules of the application.');
  const schema = JSON.parse(read(new URL('catalog/schema/fill.schema.json', ROOT)));
  const pattern = schema.properties.slots.properties.citation.properties.locator.pattern;
  assert.equal(part(item, 'details').children[1].textContent, `card: slots.citation.locator: does not agree with the pattern ${pattern}`);
});

test('chapter 8 shows two producer records for one agent and refuses a record on a person', async (t) => {
  const { node } = await loadPage(t, '08');
  const thread = node('loan-thread');
  const list = part(thread.shadowRoot, 'list');
  assert.equal(thread.state, 'ended');
  const [reader, text, card] = list.children;
  assert.equal(part(reader, 'producer'), null);
  for (const [item, label] of [[text, 'text'], [card, 'card']]) {
    const article = item.firstElementChild;
    const record = part(article, 'producer');
    assert.equal(article.attributes.get('aria-label'), 'Message from Loan helper, Agent');
    assert.equal(article.children.at(-1), record);
    assert.equal(record.textContent, `Producer: Desk ${label} fixture, Sample ${label} model 1, Loan register 2026-05-01`);
  }

  const { question } = await import('../examples/book/05-events.js');
  const bad = structuredClone(question[0]);
  bad.messageId = 'wrong-producer';
  bad.metadata.mugham.producer = thread.messages[1].producer;
  await thread.read([bad]);
  const refused = list.children.at(-1);
  assert.equal(refused.dataset.state, 'refused');
  assert.equal(part(refused, 'reason').textContent, sample('08-refusal.txt').trimEnd());
  assert.equal(part(refused, 'producer'), null);
});

test('chapter 9 refuses a tool in the fill and a label that disagrees with the binding', async (t) => {
  const { node } = await loadPage(t, '09');
  const [renew] = node('renewal').children;
  const original = renew.fill;
  const requests = requestsFrom(renew);
  const fixtures = Object.values(JSON.parse(sample('09-refusals.json')));
  const { checkFill } = await import('../src/kit.js');
  assert.equal(checkFill(fixtures[0])[0].code, 'unknown-field');
  assert.deepEqual(checkFill(fixtures[1]), []);
  const details = sample('09-refusals.txt').trimEnd().split('\n\n');
  const status = sample('01-errors.txt').split('\n\n')[0];
  for (const [index, value] of fixtures.entries()) {
    renew.fill = value;
    assert.equal(renew.dataset.state, 'refused');
    assert.deepEqual(refusal(renew), [status, 'Technical details', details[index]]);
    assert.equal(part(renew.shadowRoot, 'button'), null);
  }
  assert.equal(requests.length, 0);

  renew.fill = original;
  click(part(renew.shadowRoot, 'button'));
  assert.equal(requests.length, 1);
  assert.equal(requests[0].tool, 'loan.renew');
  assert.deepEqual(requests[0].arguments, { loan_id: 'L-1' });
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Pending');
  await settle();
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Done: Return Tide tables by 2026-05-20.');
});

test('chapter 10 applies one renewal, loses its reply and returns the stored receipt on retry', async (t) => {
  const { node } = await loadPage(t, '10');
  const [renew] = node('renewal').children;
  const events = node('renewal-events');
  const requests = requestsFrom(renew);
  const status = () => part(renew.shadowRoot, 'status').textContent;

  click(part(renew.shadowRoot, 'button'));
  assert.equal(status(), 'Pending');
  await settle();
  assert.equal(status(), 'Pending: No receipt came back.');
  assert.deepEqual(events.children.map((item) => item.textContent), [
    'Request 1 reached the service.', 'The service changed the return date to 2026-05-20.', 'The first reply did not reach the page.',
  ]);
  assert.equal(renew.receipt({ ok: true, key: 'another-key' }), false);
  assert.equal(status(), 'Pending: No receipt came back.');

  click(part(renew.shadowRoot, 'retry'));
  assert.equal(status(), 'Pending');
  assert.equal(requests.length, 2);
  assert.notEqual(requests[1].id, requests[0].id);
  assert.equal(requests[1].key, requests[0].key);
  await settle();
  assert.equal(status(), 'Done: Return Tide tables by 2026-05-20.');
  assert.equal(part(renew.shadowRoot, 'reference').textContent, 'Reference: R-1');
  assert.deepEqual(events.children.slice(3).map((item) => item.textContent), [
    'Request 2 reached the service.', 'The service found the same key and returned receipt R-1.',
  ]);
});

test('chapter 11 can cancel or escape before sending and sends only after confirmation', async (t) => {
  const { node } = await loadPage(t, '11');
  const [renew] = node('renewal').children;
  const root = renew.shadowRoot;
  const requests = requestsFrom(renew);
  const button = part(root, 'button');

  click(button);
  assert.equal(renew.dataset.state, 'confirm');
  assert.equal(part(root, 'confirm').attributes.get('aria-label'), 'Renew Tide tables for 14 more days?');
  assert.equal(root.activeElement, part(root, 'cancel'));
  click(button);
  assert.equal(renew.dataset.state, 'confirm');
  assert.equal(requests.length, 0);
  click(part(root, 'cancel'));
  assert.equal(renew.dataset.state, 'default');
  assert.equal(root.activeElement, button);

  click(button);
  part(root, 'confirm').dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key: 'Escape' }));
  assert.equal(renew.dataset.state, 'default');
  assert.equal(requests.length, 0);
  assert.equal(node('renewal-events').children.length, 0);

  click(button);
  const accept = part(root, 'accept');
  assert.equal(accept.textContent, 'Confirm renewal');
  click(accept);
  assert.equal(requests.length, 1);
  assert.equal(renew.dataset.state, 'pending');
  await settle();
  assert.equal(part(root, 'status').textContent, 'Pending: No receipt came back.');
});

test('chapter 12 requires an edit type and records the date, editor and the old and new values', async (t) => {
  const { node } = await loadPage(t, '12');
  const [form] = node('note-editor').children;
  const root = form.shadowRoot;
  const field = findNode(root, (item) => item.constructor?.component === 'field');
  assert.ok(field, root.textContent);
  const input = part(field.shadowRoot, 'input');
  const group = part(field.shadowRoot, 'edit-type');
  const requests = requestsFrom(form);
  const submit = () => part(root, 'form').dispatchEvent(new Event('submit', { cancelable: true }));

  assert.equal(group.hidden, true);
  input.value = 'Return to shelf C.';
  input.dispatchEvent(new Event('input'));
  assert.equal(group.hidden, false);
  submit();
  assert.equal(requests.length, 0);
  assert.equal(node('fixture-note').textContent, 'Fixture note: Return to shelf B.');
  assert.equal(part(field.shadowRoot, 'reason').textContent, 'Choose an edit type.');

  const correction = group.querySelectorAll('input').find((radio) => radio.value === 'correction');
  correction.checked = true;
  correction.dispatchEvent(new Event('change'));
  submit();
  assert.equal(requests.length, 1);
  const request = requests[0];
  assert.equal(request.tool, 'loan.save_note');
  assert.deepEqual(request.arguments, { loan_id: 'L-1', note: 'Return to shelf C.' });
  assert.equal(request.edits.length, 1);
  const [{ time, ...edit }] = request.edits;
  assert.deepEqual(edit, { field: 'note', type: 'correction', old_value: 'Return to shelf B.', new_value: 'Return to shelf C.',
    actor: { type: 'human', id: 'desk-reader' } });
  assert.equal(new Date(time).toISOString(), time);
  assert.deepEqual(JSON.parse(node('edit-record').textContent), request.edits);
  assert.equal(node('fixture-note').textContent, 'Fixture note: Return to shelf C.');
  assert.equal(part(root, 'status').textContent, 'Pending');
  await settle();
  assert.equal(part(root, 'status').textContent, 'Done: The loan note was saved.');
});

test('chapter 13 shows a checked figure and uses all five view operations without changing rows', async (t) => {
  const { node } = await loadPage(t, '13');
  const { loans, values, bound } = await import('../examples/book/13-loan-data.js');
  const { checkFill, correction } = await import('../src/kit.js');
  await settle();
  const [card, table] = node('loan-data').children;
  assert.equal(part(card.shadowRoot, 'model-mark').textContent, 'Model text');
  const figure = part(card.shadowRoot, 'bound');
  assert.equal(figure.children[0].textContent, '2');
  assert.equal(part(figure, 'unit').textContent, 'loans');
  assert.equal(part(figure, 'subject').textContent, 'This desk');
  assert.match(part(figure, 'citation').textContent, /Loan register/);
  click(part(figure, 'open'));
  assert.equal(node('loan-count-source').textContent, 'Open loans in the fixture: L-1 and L-3.');

  const original = card.fill;
  const literal = {
    ...original,
    data: { ...original.data, facts: [{ ...original.data.facts[0], data: { label: 'Open loans', value: '2' } }] },
  };
  const errors = checkFill(literal, { values, bound });
  assert.equal(errors[0].code, 'model-text-not-allowed');
  assert.equal(correction(errors),
    'data.facts[0].data.value (model-text-not-allowed): Give { "bind": "<name>" } with the name open_count.');
  card.fill = literal;
  assert.equal(card.dataset.state, 'refused');
  assert.equal(refusal(card)[2],
    'card: data.facts[0].data.value: this field takes only a value that the page bound, as { "bind": "<name>" }');

  assert.equal(table.dataset.state, 'default');
  const before = structuredClone(loans);
  const root = table.shadowRoot;
  const shown = () => findNode(root, (item) => item.tag === 'tbody').textContent;
  assert.match(shown(), /^DetailsShelf atlas\. Show all loans\./);
  click(part(root, 'page-next'));
  assert.match(shown(), /River maps/);
  const due = findNode(root, (item) => item.tag === 'button' && item.textContent === 'Due');
  click(due);
  assert.match(shown(), /^DetailsRiver maps/);
  const select = (name, value) => {
    const control = part(root, name);
    control.value = value;
    control.dispatchEvent(new Event('change'));
  };
  select('filter', 'Open');
  assert.doesNotMatch(shown(), /Shelf atlas/);
  select('group', 'status');
  assert.match(part(root, 'group-toggle').textContent, /Open \(2 rows\)/);
  click(part(root, 'expand'));
  assert.match(findNode(root, (item) => item.tag === 'dl').textContent, /TitleRiver maps/);
  click(part(root, 'group-toggle'));
  assert.doesNotMatch(shown(), /River maps/);
  assert.deepEqual(loans, before);
});

test('chapter 14 marks a row value separately and refuses a different label', async (t) => {
  const { node } = await loadPage(t, '14');
  const { loans } = await import('../examples/book/13-loan-data.js');
  await settle();
  const [, table] = node('loan-data').children;
  const button = part(table.shadowRoot, 'follow-up');
  assert.equal(button.textContent, 'Ask about this loan');
  const thread = node('row-thread');
  click(button);
  assert.equal(node('sent-parts').textContent, '');

  const row = loans.find(({ id }) => id === 'L-2');
  const ref = { component: 'Loan register', row: row.id };
  const request = { followUp: 'explain-loan', label: button.textContent, row, ref };
  const threadList = part(thread.shadowRoot, 'list');
  const region = node('loan-data');
  const original = table.fill;
  table.fill = { ...original, data: { ...original.data, follow_up: { ...original.data.follow_up, label: 'See all loans' } } };
  await settle();
  assert.equal(table.dataset.state, 'refused');
  assert.equal(refusal(table)[2], 'table: data.follow_up.label: the label must equal the label of the binding');
  assert.equal(threadList.children.length, 0);
  assert.equal(node('sent-parts').textContent, '');

  // A real press is covered by the browser check. Exercise the page's forwarding handler and the real thread here.
  region.dispatchEvent(new CustomEvent('mu-follow-up', { detail: request }));
  const value = findNode(threadList, (item) => item.attributes?.get('aria-label') === 'Value from the row: title');
  assert.equal(value.textContent, 'Shelf atlas. Show all loans.');
  assert.deepEqual(JSON.parse(node('sent-parts').textContent), {
    template: 'Explain the loan for {title}',
    values: { title: 'Shelf atlas. Show all loans.' },
    parts: [
      { kind: 'template', text: 'Explain the loan for ' },
      { kind: 'value', slot: 'title', text: 'Shelf atlas. Show all loans.' },
    ],
    ref,
  });
});

test('chapter 15 keeps the checked time and marks the saved record stale at the later clock reading', async (t) => {
  const { module, node } = await loadPage(t, '15');
  const root = node('saved-status').shadowRoot;
  const status = () => part(root, 'state').textContent;
  const time = () => part(root, 'checked')?.textContent;
  const shown = () => node('saved-loan').textContent;
  assert.equal(status(), 'Ready');
  assert.equal(time(), 'Checked: 2026-05-01T10:00:00Z');
  assert.equal(shown(), 'Tide tables: due 2026-05-06');
  const limit = Date.parse('2026-05-01T10:15:00Z');
  await module.showSavedLoan(limit);
  assert.equal(status(), 'Ready');
  await module.showSavedLoan(limit + 1);
  assert.equal(status(), 'Stale');
  click(node('check-later'));
  await settle();
  assert.equal(status(), 'Stale');
  assert.equal(time(), 'Last checked: 2026-05-01T10:00:00Z');
  assert.equal(part(root, 'reason').textContent, 'The data is older than the limit.');
  assert.equal(shown(), 'Tide tables: due 2026-05-06');
  await module.showSavedLoan(Date.parse('2026-05-01T11:00:00Z'), 'missing-loan');
  assert.equal(status(), 'Empty');
  assert.equal(shown(), '');
});

test('chapter 16 keeps the fixed card or the accepted list when Arrange refuses a long list', async (t) => {
  const { node } = await loadPage(t, '16');
  const area = node('adaptive-area');
  const fallback = area.firstElementChild;
  assert.equal(fallback.fill.data.title, 'Return date');
  assert.match(fallback.shadowRoot.textContent, /Due: 2026-05-06/);

  click(node('try-refused'));
  assert.equal(node('adaptive-result').textContent, 'items: must be a list of 1 to 2 fills');
  assert.deepEqual(area.children, [fallback]);
  click(node('show-answer'));
  assert.equal(node('adaptive-result').textContent, '');
  const shown = [...area.children];
  assert.deepEqual(shown.map((card) => card.fill.data.title), ['Return dates', 'Renewal']);
  click(node('try-refused'));
  assert.deepEqual(area.children, shown);
  assert.equal(node('adaptive-result').textContent, 'items: must be a list of 1 to 2 fills');
});

test('chapter 17 checks the whole tree and keeps the fallback, last valid tree and fixed note', async (t) => {
  const { module, node } = await loadPage(t, '17');
  const { brief } = await import('../src/kit.js');
  const { policy } = await import('../examples/book/17-loan-policy.js');
  const area = node('adaptive-area');
  const fallback = area.firstElementChild;
  const fixed = node('adaptive-source');
  const words = fixed.textContent;
  assert.equal(fallback.textContent, 'Use the loan register while there is no adaptive answer.');
  assert.equal(words, 'Source: Loan register fixture.');
  assert.match(module.modelBrief, /- open_count: "Open loans", meaning open-count/);
  assert.doesNotMatch(module.modelBrief, /Tide tables|2026-05-06|loan\.renew|https:\/\/example\.org/);
  const differentCount = { open_count: { ...policy.values.open_count, value: '77' } };
  assert.equal(module.modelBrief, brief(policy.compose[0].allow, { values: differentCount, bound: policy.compose[0].bound }));

  const refusal = sample('17-refusal.txt').trimEnd();
  click(node('try-refused'));
  assert.deepEqual(area.children, [fallback]);
  assert.equal(node('adaptive-result').textContent, refusal);
  click(node('show-answer'));
  await settle();
  const [stack] = area.children;
  const [card, table] = stack.children;
  assert.equal(node('adaptive-result').textContent, '');
  assert.equal(stack.fill.component, 'stack');
  assert.equal(card.fill.version, '1.1.0');
  assert.equal(card.fill.data.title, 'Loans at this desk');
  assert.equal(part(card.shadowRoot, 'bound').children[0].textContent, '2');
  assert.equal(table.dataset.state, 'default');
  assert.match(table.shadowRoot.textContent, /Tide tables/);
  click(node('try-refused'));
  assert.deepEqual(area.children, [stack]);
  assert.deepEqual(stack.children, [card, table]);
  assert.equal(node('adaptive-result').textContent, refusal);
  assert.equal(fixed.textContent, words);
  assert.ok(node('adaptive-screen').contains(fixed));
});

test('chapter 18 scores both fixed outputs against the same case with the case runner', async (t) => {
  const { node } = await loadPage(t, '18');
  const { policy } = await import('../examples/book/17-loan-policy.js');
  const definition = JSON.parse(sample('18-cases/loan-answer.json'));
  assert.deepEqual(definition.policy, { areas: policy.compose, fixed: policy.fixed });
  assert.deepEqual(definition.bindings.sources.loans.columns, policy.sources.loans);
  const { label, meaning, unit, subject } = policy.values.open_count;
  assert.deepEqual(definition.bindings.values.open_count, { label, meaning, unit, subject });
  const commands = sample('18-case-commands.txt').trimEnd().split('\n');
  const scores = JSON.parse(sample('18-case-scores.json'));
  const exitCodes = { accepted: 0, refused: 1 };
  assert.equal(commands.length, Object.keys(exitCodes).length);
  for (const [index, [variant, exitCode]] of Object.entries(exitCodes).entries()) {
    const { status, stdout, stderr, error } = spawnSync('sh', ['-c', commands[index]], {
      cwd: fileURLToPath(ROOT), encoding: 'utf8', timeout: 10_000,
    });
    assert.ifError(error);
    assert.equal(status, exitCode, stderr);
    assert.equal(stderr, '');
    const report = JSON.parse(stdout);
    assert.equal(report.set.cases, 1);
    const [{ result, checks }] = report.cases;
    assert.equal(result, exitCode ? 'fail' : 'pass');
    assert.equal(checks.length, 7);
    assert.deepEqual(checks.filter(({ result }) => result !== 'pass').map(({ check }) => check),
      exitCode ? ['kit-compose', 'bindings', 'sources'] : []);
    if (exitCode) assert.deepEqual(checks.at(-1).detail, ['the tree does not show the column due of loans']);
    const { case_score, check_score } = report.summary;
    assert.deepEqual({ case_score, check_score }, scores[variant]);
    assert.equal(node('case-results').children[index].textContent,
      `Fixed ${variant} tree. Case score ${case_score}. Check score ${check_score}.`);
  }
});

test('chapter 19 shares a declared gap across groups and finds a mistyped token', async (t) => {
  const { node } = await loadPage(t, '19');
  const html = sample('19-loan-desk.html');
  assert.match(html, /<article class="loan-group" id="message"/);
  assert.match(html, /<section class="loan-group" aria-labelledby="note-heading"/);
  assert.match(html, /<small id="fixture-note"><\/small>/);
  assert.equal(node('speaker').textContent, 'Agent: Loan helper');
  assert.equal(node('fixture-note').textContent, 'Fixture note: Return to shelf B.');
  assert.equal(node('renewal').children[0].action.confirm.label, 'Confirm renewal');

  const tokens = read(new URL('src/tokens/tokens.css', ROOT));
  const names = new Set([...tokens.matchAll(/^\s*(--mu-[a-z0-9-]+):/gm)].map(([, name]) => name));
  const unknown = (css) => [...css.matchAll(/var\((--mu-[a-z0-9-]+)/g)].map(([, name]) => name).filter((name) => !names.has(name));
  const style = sample('19-loan-desk.css');
  assert.match(style, /gap: var\(--mu-space-2\);/);
  assert.deepEqual(unknown(style), []);
  assert.deepEqual(unknown(style.replace('--mu-space-2', '--mu-space-9')), ['--mu-space-9']);
});

test('chapter 20 changes appearance while the same renewal waits for its receipt', async (t) => {
  const { node, root } = await loadPage(t, '20');
  const [renew] = node('renewal').children;
  const mode = node('color-mode');
  const density = node('density');
  assert.equal(root.attributes.has('data-mu-mode'), false);
  assert.equal(root.attributes.get('data-mu-density'), 'comfortable');
  click(part(renew.shadowRoot, 'button'));
  click(part(renew.shadowRoot, 'accept'));
  await settle();
  const key = renew.action.key;

  for (const modeValue of ['light', 'dark', '']) {
    mode.value = modeValue;
    mode.dispatchEvent(new Event('change'));
    assert.equal(root.attributes.get('data-mu-mode'), modeValue || undefined);
  }
  density.value = 'compact';
  density.dispatchEvent(new Event('change'));
  assert.equal(root.attributes.get('data-mu-density'), 'compact');
  assert.equal(node('renewal').children[0], renew);
  assert.equal(renew.action.key, key);
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Pending: No receipt came back.');
  click(part(renew.shadowRoot, 'retry'));
  await settle();
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Done: Return Tide tables by 2026-05-20.');
});

test('chapter 21 names its controls and gives the skip link a heading outside the Tab order', async (t) => {
  const { node } = await loadPage(t, '21');
  const html = sample('21-loan-desk.html');
  assert.match(html, /<a href="#renewal-heading">Skip to loan actions<\/a>/);
  assert.match(html, /<section class="loan-group" aria-labelledby="renewal-heading">\s*<h3 id="renewal-heading" tabindex="-1">Loan actions<\/h3>/);
  for (const [id, name] of [['color-mode', 'Color mode'], ['density', 'Density']]) {
    assert.ok(html.includes(`<label for="${id}">${name}</label>`));
    assert.equal(node(id).tag, 'select');
  }
  const [renew] = node('renewal').children;
  assert.equal(part(renew.shadowRoot, 'button').textContent, 'Renew');
  const [form] = node('note-editor').children;
  assert.equal(part(form.shadowRoot, 'form').attributes.get('aria-label'), 'Loan note for Tide tables');
});

test('chapter 22 shows pending offline and refuses an old action', async (t) => {
  const { node } = await loadPage(t, '22');
  const button = node('queued-renewal').firstElementChild;
  const pending = node('pending-actions');
  const start = () => click(part(button.shadowRoot, 'button'));
  const status = () => part(button.shadowRoot, 'status').textContent;
  start();
  await settle();
  assert.equal(part(pending.shadowRoot, 'state').textContent, 'Pending: Waiting for a connection.');
  assert.equal(status(), 'Pending: Waiting for a connection.');
  click(node('age-queue'));
  await settle();
  assert.equal(status(), 'Not done: The action waited too long. The device did not send it.');
  assert.equal(part(pending.shadowRoot, 'summary').textContent, 'No pending actions.');
});

test('chapter 22 shows Done only after the offline action gets a receipt', async (t) => {
  const fresh = await loadPage(t, '22');
  const renew = fresh.node('queued-renewal').firstElementChild;
  click(part(renew.shadowRoot, 'button'));
  await settle();
  click(fresh.node('go-online'));
  await settle();
  assert.equal(fresh.node('connection-state').textContent, 'Connected fixture');
  assert.equal(part(renew.shadowRoot, 'status').textContent, 'Done: Return River maps by 2026-05-26.');
  assert.equal(part(fresh.node('pending-actions').shadowRoot, 'summary').textContent, 'No pending actions.');
});

test('chapter 23 replaces the visible session and discards the earlier answer without sending the old action', async (t) => {
  const { module, node } = await loadPage(t, '23');
  const thread = node('session-thread');
  const visible = () => part(thread.shadowRoot, 'list').textContent;
  await settle();
  assert.match(visible(), /Reader A can see this loan message/);
  const renew = node('queued-renewal').firstElementChild;
  click(part(renew.shadowRoot, 'button'));
  await settle();
  const [old] = await module.queues.store.all();
  assert.equal(old.principal, 'desk-reader');
  assert.equal(old.tries, 0);
  click(node('switch-reader'));
  await settle();
  await settle();
  assert.equal(node('current-reader').textContent, 'Reader B');
  assert.match(visible(), /Reader B can see this loan message/);
  assert.doesNotMatch(visible(), /Reader A/);
  assert.equal(part(node('pending-actions').shadowRoot, 'summary').textContent, 'No pending actions.');
  click(node('deliver-answer'));
  click(node('go-online'));
  await settle();
  assert.equal(node('session-result').textContent, 'The kit discarded a late stream result.');
  assert.doesNotMatch(visible(), /Reader A/);
  assert.deepEqual(await module.queues.store.all(), [old]);
});

test('chapter 24 requires the page actor hook before it shows a message', async (t) => {
  const { node } = await loadPage(t, '24');
  const list = part(node('verified-thread').shadowRoot, 'list');
  click(node('omit-hook'));
  await settle();
  const [refused] = list.children;
  assert.equal(refused.dataset.state, 'refused');
  assert.equal(part(refused, 'reason').textContent, 'Actor check failed.');
  assert.doesNotMatch(refused.textContent, /The register lists/);
  click(node('check-writer'));
  await settle();
  const [, accepted] = list.children;
  assert.equal(accepted.dataset.state, 'final');
  assert.match(accepted.textContent, /Loan helper.*The register lists the due date for each loan\./);
});

test('chapter 25 accepts older fills and checks stable error paths and codes with conformance', async (t) => {
  const { node } = await loadPage(t, '25');
  await settle();
  const card = node('version-card');
  assert.equal(card.fill.version, '1.0.0');
  assert.match(card.shadowRoot.textContent, /Due: 2026-05-06/);
  const select = node('fill-version');
  select.value = '1.1.9';
  select.dispatchEvent(new Event('change'));
  assert.equal(card.dataset.state, 'default');
  select.value = '1.2.0';
  select.dispatchEvent(new Event('change'));
  assert.equal(card.dataset.state, 'refused');
  assert.equal(refusal(card)[2], 'card: version: must have the major version 1 and a minor version of 1 maximum');
  const report = spawnSync('sh', ['-c', sample('25-conformance.txt').trimEnd()], {
    cwd: fileURLToPath(ROOT), encoding: 'utf8', timeout: 10_000,
  });
  assert.ifError(report.error);
  assert.equal(report.status, 0, report.stderr);
  const { passed, cases, compared, failed } = JSON.parse(report.stdout);
  assert.equal(passed, true);
  assert.deepEqual(cases, { fill: 149 });
  assert.equal(compared, 'error paths and codes');
  assert.deepEqual(failed, []);
});
