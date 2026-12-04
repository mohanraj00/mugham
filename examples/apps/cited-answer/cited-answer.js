// The cited answer app. A person asks about the opening hours of one branch. The answer service reads only the
// content of that branch from a versioned store and gives each part of the answer with its citation. If no content
// matches, the service refuses. A press on Open source first shows the excerpt and the host of the source. A second
// press opens the source. The page keeps no state of the API. All data is synthetic.
import { define } from '../../../src/components/index.js';
import { define as defineThread } from '../../../src/thread/index.js';
import { alert, node } from '../app.js';

define();
defineThread();

const NAMES = { east: 'East', north: 'North', west: 'West' };
const main = document.getElementById('main');
const form = document.getElementById('ask');
const branch = document.getElementById('branch');
const question = document.getElementById('question');
const send = document.getElementById('send');
const status = document.getElementById('status');
const answers = document.getElementById('answers');
const thread = document.createElement('mu-thread');
thread.setAttribute('aria-label', 'Questions and answers');
// The excerpt events that the thread does not show yet, by the key of their citation. Two parts can cite the same page
// with different sentences, so the key has the quote, the source and the locator, not only the locator.
const waiting = new Map();
// The citation elements that showed their excerpt. A second press on such an element opens the source.
const previewed = new WeakSet();

async function ask(body) {
  const response = await fetch('/api/cited-answer/api/ask', {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`The API gave the status ${response.status}.`);
  return response.json();
}

function keyOf(fill) {
  const { source, locator } = fill.slots.citation;
  return JSON.stringify([fill.data.quote, source, locator]);
}

// A press on Open source of a part shows the excerpt of that part and the host of the source before the open.
// The kit opens the locator only if no handler cancels the mu-open event.
thread.addEventListener('mu-open', (event) => {
  const path = event.composedPath();
  if (path.some((item) => item.localName === 'mu-excerpt')) return;
  const part = path.find((item) => item.localName === 'mu-citation');
  if (!part?.fill || previewed.has(part)) return;
  const excerpt = waiting.get(keyOf(part.fill))?.shift();
  if (!excerpt) return;
  event.preventDefault();
  previewed.add(part);
  thread.push(excerpt);
  const host = new URL(event.detail.locator).host;
  status.textContent = `The excerpt of the source is below. The source is on ${host}. Press Open source again to open it.`;
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = question.value.trim();
  if (!text) {
    status.textContent = 'Type a question.';
    question.focus();
    return;
  }
  send.disabled = true;
  status.textContent = 'The service reads the store.';
  try {
    const result = await ask({ question: text, branch: branch.value, collection: 'hours' });
    for (const item of result.events) thread.push(item);
    // The response gives one excerpt for each citation, in the same order.
    const citations = result.events.filter((item) => item.content?.fill?.component === 'citation');
    citations.forEach((item, index) => {
      const key = keyOf(item.content.fill);
      if (!waiting.has(key)) waiting.set(key, []);
      waiting.get(key).push(result.excerpts[index]);
    });
    status.textContent = result.status === 'answered'
      ? `The answer has ${result.parts.length} cited ${result.parts.length === 1 ? 'part' : 'parts'}.`
      : 'The service gave no answer. The thread shows the reason.';
    question.value = '';
  } catch (error) {
    alert(status, error);
  } finally {
    send.disabled = false;
  }
});

async function load() {
  try {
    const response = await fetch('/api/cited-answer/api/branches', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`The API gave the status ${response.status}.`);
    const { branches } = await response.json();
    branch.replaceChildren(...branches.map((name) => node('option', { value: name }, NAMES[name] ?? name)));
    answers.replaceChildren(thread);
    main.dataset.state = 'ready';
  } catch (error) {
    alert(answers, error);
  }
}

load();
