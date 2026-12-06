// The four Foundations pages. Run with the helpers used by the guide browser checks.
import { readFileSync } from 'node:fs';
import { waitFor } from './wait.js';

const example = new URL('../../examples/book/', import.meta.url);
const fixture = (name) => readFileSync(new URL(name, example), 'utf8').trimEnd();

function readDesk() {
  const answer = document.getElementById('answer');
  const card = answer?.querySelector('mu-card');
  if (!card?.dataset.state) return null;
  const root = card.shadowRoot;
  return {
    question: answer.firstElementChild.textContent,
    state: card.dataset.state,
    title: root.querySelector('[part="title"]')?.textContent,
    author: root.querySelector('[part="authorship"]')?.textContent,
    text: root.textContent,
    speaker: document.getElementById('speaker')?.textContent,
    intro: document.getElementById('message-text')?.textContent,
  };
}

function tryUntrustedInput(output) {
  const card = document.querySelector('#answer > mu-card');
  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, summary: output } };
  const literal = card.shadowRoot.textContent.includes(output) && !card.shadowRoot.querySelector('a');

  card.fill = { ...original, data: { ...original.data, title: 6 } };
  const root = card.shadowRoot;
  const status = root.querySelector('[role="status"]')?.textContent;
  const detail = root.querySelector('details > div')?.textContent;
  const refused = card.dataset.state === 'refused';
  card.fill = original;
  return { literal, refused, status, detail, restored: card.dataset.state === 'default' };
}

async function tryOtherActor() {
  const { showMessage } = await import('/examples/book/04-loan-desk.js');
  const article = document.getElementById('message');
  const card = document.getElementById('loan-card');
  const envelope = {
    envelope: 1, agui: '1.0', messageId: 'loan-answer-1', state: 'final',
    parts: [{ type: 'text', text: 'Here is the return date for this loan.' }, { type: 'component', format: 2, fill: card.fill }],
  };
  const actor = card.actor;
  showMessage({ ...envelope, actor: { type: 'human', id: 'reader' } });
  const result = { hidden: article.hidden, status: document.getElementById('message-status').textContent };
  showMessage({ ...envelope, actor });
  return result;
}

export async function bookChecks(session, sessionId, base, { evaluate, open, sleep, pageRules }) {
  const steps = [];
  const evaluatePage = (expression) => evaluate(session, sessionId, expression);
  const read = () => evaluatePage(`(${readDesk})()`);
  for (const number of ['01', '02', '03', '04']) {
    const page = `examples/book/${number}-loan-desk.html`;
    const step = (name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
    await open(session, sessionId, `${base}/${page}`);
    const desk = await waitFor(read, Boolean, { retries: 100, pause: () => sleep(50) });
    step('the page shows its question and a card', desk?.question === 'When must I return Tide tables?', desk);
    if (!desk) continue;

    if (number === '01') {
      step('the card shows the answer and author', desk.title === 'Tide tables' && desk.text.includes('Return this book by 6 May 2026.')
        && desk.author === 'Author: Loan helper (agent, loan-helper)', desk);
      const [, output] = fixture('01-unsafe-example.txt').split('\n\n');
      const [status, detail] = fixture('01-errors.txt').split('\n\n');
      const result = await evaluatePage(`(${tryUntrustedInput})(${JSON.stringify(output)})`);
      step('the false link stays text', result.literal, result);
      step('the card shows the exact refusal for a number and accepts the restored title',
        result.refused && result.restored && result.status === status && result.detail === detail, result);
    } else if (number === '02') {
      step('the card shows the declared return date', desk.title === 'Tide tables' && desk.text.includes('Due: 2026-05-06'), desk);
    } else if (number === '03') {
      const readCorrection = `document.getElementById('correction').textContent`;
      const hint = await evaluatePage(readCorrection);
      const codes = await evaluatePage(`document.getElementById('codes').textContent`);
      step('the card refuses the first fill and the page shows its codes and correction',
        desk.state === 'refused' && codes === 'missing-required, invalid-format' && hint === fixture('03-correction.txt'), { desk, codes, hint });
      await evaluatePage(`document.getElementById('repair').click()`);
      const corrected = await read();
      step('the corrected fill shows the date and clears the correction', corrected?.state === 'default'
        && corrected.text.includes('Due: 2026-05-06') && await evaluatePage(readCorrection) === '', corrected);
    } else {
      step('the message shows the actor and both parts', desk.speaker === 'Agent: Loan helper'
        && desk.intro === 'Here is the return date for this loan.' && desk.text.includes('Due: 2026-05-06'), desk);
      const result = await evaluatePage(`(${tryOtherActor})()`);
      step('a different actor refuses the whole message', result.hidden && result.status === 'Refused message. Actor check failed.', result);
    }
    steps.push(...await pageRules(session, sessionId, page));
  }
  return steps;
}
