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
// The excerpt events that the thread does not show yet, in the order of the parts.
const waiting = [];

async function ask(body) {
  const response = await fetch('/api/ask', {
    method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`The API gave the status ${response.status}.`);
  return response.json();
}

function locatorOf(event) {
  return event.content.fill.slots.citation.locator;
}

// A press on Open source of a part shows the excerpt of that part and the host of the source before the open.
// The kit opens the locator only if no handler cancels the mu-open event.
thread.addEventListener('mu-open', (event) => {
  const path = event.composedPath().map((item) => item.localName);
  if (path.includes('mu-excerpt') || !path.includes('mu-citation')) return;
  const index = waiting.findIndex((item) => locatorOf(item) === event.detail.locator);
  if (index < 0) return;
  event.preventDefault();
  const [excerpt] = waiting.splice(index, 1);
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
    waiting.push(...result.excerpts);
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
    const response = await fetch('/api/branches', { headers: { accept: 'application/json' } });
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
