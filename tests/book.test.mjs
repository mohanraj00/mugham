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
const CHAPTERS = ['01', '02', '03', '04'];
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
      assert.ok(read(new URL(source, ROOT)).includes(code), `${where}: copy the sample exactly`);
      seen.add(source);
    }
  }
  assert.deepEqual(seen, new Set(checked.keys()));
});

test('the contents number the chapters in order and link to each written chapter', () => {
  const contents = read(new URL('README.md', BOOK));
  const entries = [...contents.matchAll(/^(\d+)\. (.*)$/gm)];
  assert.equal(entries.length, 25);
  for (const [index, [, number, entry]] of entries.entries()) {
    assert.equal(Number(number), index + 1);
    const prefix = number.padStart(2, '0');
    if (CHAPTERS.includes(prefix)) {
      assert.match(entry, new RegExp(`^\\[[^\\]]+\\]\\(${prefix}-[a-z-]+\\.md\\)\\.`));
    } else {
      assert.match(entry, /\(not written yet\)/);
      assert.doesNotMatch(entry, /\]\(/);
    }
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

async function loadPage(t, number) {
  const page = new URL(`${number}-loan-desk.html`, EXAMPLE);
  const html = read(page);
  assert.match(html, /<h1>Loan desk<\/h1>/);
  assert.match(html, /<section id="answer" aria-labelledby="question">\s*<h2 id="question">When must I return Tide tables\?<\/h2>/);
  const resources = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map(([, url]) => new URL(url, page));
  for (const url of resources) assert.ok(existsSync(url), label(url));
  const script = [...html.matchAll(/<script type="module" src="([^"]+)"><\/script>/g)]
    .map(([, src]) => new URL(src, page)).find((url) => url.href === new URL(`${number}-loan-desk.js`, EXAMPLE).href);
  assert.ok(script, 'the page loads its sample script');

  const elements = new Map();
  const nodes = new Map();
  const dom = {
    Node: TestNode,
    HTMLElement: TestElement,
    CSSStyleSheet: class { replaceSync() {} },
    MutationObserver: class { disconnect() {} },
    customElements: {
      get: (name) => elements.get(name),
      define: (name, element) => elements.set(name, element),
    },
    document: {
      getElementById(id) {
        if (nodes.has(id)) return nodes.get(id);
        const match = html.match(new RegExp(`<([a-z][a-z0-9-]*)[^>]*\\bid="${id}"[^>]*>`));
        if (!match) return null;
        const node = dom.document.createElement(match[1]);
        node.hidden = /\bhidden\b/.test(match[0]);
        nodes.set(id, node);
        return node;
      },
      createElement: (tag) => new (elements.get(tag) ?? TestNode)(),
      createTextNode: (textContent) => ({ textContent }),
    },
  };
  for (const [key, value] of Object.entries(dom)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  // Run the page entry again when a second test opens the same chapter with a fresh DOM.
  script.searchParams.set('test', t.name);
  const module = await import(script.href);
  return { module, elements, node: dom.document.getElementById };
}

class TestElement extends TestNode {
  attachShadow() { return this.shadowRoot = new TestNode(); }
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
