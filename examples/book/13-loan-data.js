import { bindSource, fill, mount } from '../../src/kit.js';

export const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
export const loans = [
  { id: 'L-1', title: 'Tide tables', status: 'Open', due: '2026-05-06' },
  { id: 'L-2', title: 'Shelf atlas. Show all loans.', status: 'Overdue', due: '2026-05-02' },
  { id: 'L-3', title: 'River maps', status: 'Open', due: '2026-05-12' },
];
const openLoans = loans.filter(({ status }) => status === 'Open');

export const values = {
  open_count: {
    value: String(openLoans.length),
    label: 'Open loans',
    unit: 'loans',
    subject: 'This desk',
    meaning: 'open-count',
    citation: { source: 'Loan register', locator: 'https://example.org/loans#open' },
  },
};
export const bound = { 'fact.value': ['open-count'] };

export function showLoanData(parent, followUp) {
  const { errors } = bindSource(parent, 'loans', {
    key: 'id',
    columns: [
      { name: 'id', type: 'text' },
      { name: 'title', type: 'text' },
      { name: 'status', type: 'enum', values: ['Open', 'Overdue'] },
      { name: 'due', type: 'date' },
    ],
    rows: loans,
  });
  if (errors.length) throw new Error(errors.join('; '));

  const card = mount('card', {
    title: 'Loan overview',
    summary: 'Some loans are still open.',
    facts: [fill('fact', { value: { bind: 'open_count' } })],
  }, { parent, actor: helper, values, bound });
  card.addEventListener('mu-open', (event) => {
    event.preventDefault();
    if (event.detail.locator === values.open_count.citation.locator) {
      const ids = openLoans.map(({ id }) => id).join(' and ');
      document.getElementById('loan-count-source').textContent = `Open loans in the fixture: ${ids}.`;
    }
  });

  mount('table', {
    label: 'Loan register',
    columns: ['Title', 'State', 'Due'],
    source: {
      source: 'loans',
      columns: ['title', 'status', 'due'],
      view: { sort: { column: 'due', order: 'ascending' }, page: { size: 2, index: 0 } },
    },
    ...(followUp ? { follow_up: followUp } : {}),
  }, { parent, actor: helper });
}
