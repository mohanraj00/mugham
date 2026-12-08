import { define } from '../../src/components/index.js';
import { mount } from '../../src/kit.js';

define();

const answer = {
  title: 'Tide tables',
  summary: 'Return this book by 6 May 2026.',
};

mount('card', answer, {
  parent: document.getElementById('answer'),
  actor: { type: 'agent', id: 'loan-helper', name: 'Loan helper' },
});
