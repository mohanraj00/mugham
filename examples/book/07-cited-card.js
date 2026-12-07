import { cardAnswer } from './05-events.js';

const citation = {
  source: 'Loan register, record L-1',
  locator: 'https://example.invalid/loan-register#L-1',
};
const { fill } = cardAnswer.content;
export const citedAnswer = {
  ...cardAnswer,
  content: { ...cardAnswer.content, fill: { ...fill, slots: { ...fill.slots, citation } } },
};

export function showLoanSource(thread, note) {
  thread.addEventListener('mu-open', (event) => {
    event.preventDefault();
    if (event.detail.locator === citation.locator) {
      note.textContent = 'Fixture record L-1: Tide tables is due on 6 May 2026.';
    }
  });
}
