// The browser check for the first loan desk page. The book gives the expected text and the refusal case.
import { waitFor } from './wait.js';

const PAGE = 'examples/book/01-loan-desk.html';

function readDesk() {
  const question = document.getElementById('question');
  const card = question?.nextElementSibling;
  if (card?.localName !== 'mu-card' || !card.fill) return null;
  const root = card.shadowRoot;
  return {
    heading: document.querySelector('main h1').textContent,
    question: question.textContent,
    state: card.dataset.state,
    title: root.querySelector('[part="title"]').textContent,
    author: root.querySelector('[part="authorship"]').textContent,
    text: root.textContent,
  };
}

function tryTitles() {
  const card = document.querySelector('#answer > mu-card');
  const original = card.fill;
  const giveTitle = (title) => { card.fill = { ...original, data: { ...original.data, title } }; };
  const markup = '<strong>Tide tables</strong>';
  giveTitle(markup);
  const title = card.shadowRoot.querySelector('[part="title"]');
  const literalText = title?.textContent === markup && !title.querySelector('strong');

  giveTitle(6);
  const refusal = card.shadowRoot.querySelector('[part="reason"]')?.textContent;
  const refused = card.dataset.state === 'refused' && card.fill === null;

  card.fill = original;
  const restored = card.dataset.state === 'default' && card.shadowRoot.querySelector('[part="title"]')?.textContent === 'Tide tables';
  return { literalText, refusal, refused, restored };
}

export async function bookChecks(session, sessionId, base, { evaluate, open, sleep, pageRules }) {
  const steps = [];
  const step = (name, ok, detail) => steps.push({ page: PAGE, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  await open(session, sessionId, `${base}/${PAGE}`);
  const desk = await waitFor(() => evaluate(session, sessionId, `(${readDesk})()`), Boolean,
    { retries: 100, pause: () => sleep(50) });
  step('the page puts the answer below its fixed question', desk?.heading === 'Loan desk'
    && desk.question === 'When must I return Tide tables?', desk);
  step('the card shows the answer and the actor from page code', desk?.state === 'default' && desk.title === 'Tide tables'
    && desk.text.includes('Return this book by 6 May 2026.') && desk.author === 'Author: Loan helper (agent, loan-helper)', desk);
  if (desk) {
    const result = await evaluate(session, sessionId, `(${tryTitles})()`);
    step('the card shows markup as text', result.literalText, result);
    step('the card refuses a number as a title and accepts the restored text', result.refused && result.restored
      && result.refusal === 'This content did not show because it did not match the rules of the application.', result);
  }
  steps.push(...await pageRules(session, sessionId, PAGE));
  return steps;
}
