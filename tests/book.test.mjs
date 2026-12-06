// Book samples name their checked source, as in the guides. Run the example's entry module with the real kit
// and a small DOM stand-in. The browser check uses the same HTML, module and kit in a browser.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = new URL('../', import.meta.url);
const BOOK = new URL('docs/book/', ROOT);
const EXAMPLE = new URL('examples/book/', ROOT);
const GLOSSARY = new URL('glossary.md', BOOK);
const PAGE = 'examples/book/01-loan-desk.html';
const SCRIPT = 'examples/book/01-loan-desk.js';
const BLOCK = /(?:^<!-- (?:source: (\S+)|(diagram)) -->\n)?^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm;
const LINK = /\]\([ \t]*(?:<([^>\n]+)>|([^\s)]+))|^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*(?:<([^>\n]+)>|(\S+))/gm;
const read = (url) => readFileSync(url, 'utf8');
const label = (url) => decodeURI(url.href.slice(ROOT.href.length));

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
  const checked = new Map([[PAGE, 'html'], [SCRIPT, 'js']]);
  const seen = new Set();
  for (const page of documents) {
    for (const [block, source, diagram, language, code] of read(page).matchAll(BLOCK)) {
      const where = `${label(page)}: ${block.split('\n')[0]}`;
      if (diagram) {
        assert.equal(language, 'text', where);
        continue;
      }
      assert.ok(checked.has(source), `${where}: name a checked source`);
      assert.equal(language, checked.get(source), where);
      assert.ok(code.trim(), `${where}: give the sample code`);
      assert.ok(read(new URL(source, ROOT)).includes(code), `${where}: copy the sample exactly`);
      seen.add(source);
    }
  }
  assert.deepEqual(seen, new Set(checked.keys()));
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

class TestNode extends EventTarget {
  children = [];
  attributes = new Map();
  dataset = {};

  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  get textContent() { return this.children.map((child) => child.textContent).join(''); }
  set textContent(textContent) { this.replaceChildren({ textContent }); }
}

test('the first page runs its script and the kit shows the answer or a refusal', async (t) => {
  const page = new URL(PAGE, ROOT);
  const html = read(page);
  assert.match(html, /<h1>Loan desk<\/h1>/);
  assert.match(html, /<section id="answer" aria-labelledby="question">\s*<h2 id="question">When must I return Tide tables\?<\/h2>/);
  const resources = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(([, url]) => new URL(url, page));
  for (const url of resources) assert.ok(existsSync(url), label(url));
  const script = [...html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)]
    .map(([, src]) => new URL(src, page)).find((url) => url.href === new URL(SCRIPT, ROOT).href);
  assert.ok(script, 'the page loads its sample script');

  const answer = new TestNode();
  const elements = new Map();
  const dom = {
    Node: TestNode,
    HTMLElement: class extends TestNode {
      attachShadow() { return this.shadowRoot = new TestNode(); }
    },
    CSSStyleSheet: class { replaceSync() {} },
    MutationObserver: class { disconnect() {} },
    customElements: {
      get: (name) => elements.get(name),
      define: (name, element) => elements.set(name, element),
    },
    document: {
      getElementById: (id) => id === 'answer' ? answer : null,
      createElement: (tag) => new (elements.get(tag) ?? TestNode)(),
      createTextNode: (textContent) => ({ textContent }),
    },
  };
  for (const [key, value] of Object.entries(dom)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  await import(script.href);

  assert.equal(answer.children.length, 1);
  const [card] = answer.children;
  assert.equal(card.fill.component, 'card');
  const original = card.fill;
  const [article] = card.shadowRoot.children;
  assert.equal(article.attributes.get('aria-label'), 'Tide tables');
  assert.match(article.textContent, /Return this book by 6 May 2026\./);
  assert.match(article.textContent, /Author: Loan helper \(agent, loan-helper\)/);

  const markup = '<strong>Tide tables</strong>';
  card.fill = { ...original, data: { ...original.data, title: markup } };
  const [title] = card.shadowRoot.children[0].children;
  assert.deepEqual(title.children, [{ textContent: markup }]);

  let errors;
  card.addEventListener('mu-refused', (event) => { errors = event.detail.errors; });
  card.fill = { ...original, data: { ...original.data, title: 6 } };
  assert.equal(card.dataset.state, 'refused');
  assert.match(card.shadowRoot.textContent, /This content did not show/);
  assert.match(errors[0], /^data\.title:/);
  card.fill = original;
  assert.equal(card.dataset.state, 'default');
  assert.equal(card.shadowRoot.children[0].attributes.get('aria-label'), 'Tide tables');
});
