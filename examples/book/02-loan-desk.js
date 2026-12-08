import { define } from '../../src/components/index.js';
import { mount } from '../../src/kit.js';

define();

const answer = {
  title: 'Tide tables',
  date: '2026-05-06',
  date_label: 'Due',
};

mount('card', answer, {
  parent: document.getElementById('answer'),
  actor: { type: 'agent', id: 'loan-helper', name: 'Loan helper' },
});
