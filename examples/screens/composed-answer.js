// An example page with one area that a model composes (docs/contracts/tree.md, "Compose"). The page declares the area,
// its permitted components and children, the limits, the source, the bound values, the bound action and the fixed region
// with the sources. Each question gives a different layout. The last button sends a tree that is too deep: the kit
// refuses the full tree, and no tree changes the fixed region. The model is a stub. All data is synthetic and neutral.
import { define } from '../../src/components/index.js';
import { bindSource, fill, onAction, surface } from '../../src/kit.js';

define();

const main = document.getElementById('main');
const result = document.getElementById('result');
const SCHEDULE = { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' };
const payment = (id, due, amount, status) => ({ id, due, amount, status });
bindSource(main, 'payments', {
  key: 'id',
  columns: [{ name: 'id', type: 'text' }, { name: 'due', type: 'date' }, { name: 'amount', type: 'number' },
    { name: 'status', type: 'enum', values: ['paid', 'open'] }],
  rows: [payment('P-1', '2026-09-01', 40, 'paid'), payment('P-2', '2026-10-01', 40, 'paid'),
    payment('P-3', '2026-11-01', 45, 'open'), payment('P-4', '2026-12-01', 35, 'open')],
});
const desk = surface(main, {
  compose: [{
    name: 'answer',
    allow: ['stack', 'grid', 'tabs', 'card', 'table', 'chart', 'action-button'],
    children: {
      stack: ['stack', 'grid', 'tabs', 'card', 'table', 'chart', 'action-button'],
      grid: ['card'],
      tabs: ['stack', 'table', 'chart'],
    },
    max_depth: 4,
    max_nodes: 30,
    bound: { 'fact.value': ['amount-due', 'payment-count'] },
  }],
  fixed: ['sources'],
  // The columns that a tree can name. The page keeps the key column for itself.
  sources: { payments: ['due', 'amount', 'status'] },
  values: {
    amount_due: { value: '80.00', label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject: 'loan L-1', citation: SCHEDULE },
    open_payments: { value: '2', label: 'Open payments', meaning: 'payment-count', subject: 'loan L-1' },
  },
  actions: { 'pay-now': { tool: 'loans.pay', label: 'Pay now', arguments: { loan: 'L-1' } } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
});
// The application sends the request to its own service. This stub accepts it.
onAction(main, (tool, args, id) => ({ ok: true, id, message: 'The payment is complete.' }));

const node = (component, data, children) => ({ ...fill(component, data), ...(children ? { children } : {}) });
const bound = (name) => fill('fact', { value: { bind: name } });
const deep = (levels) => (levels > 1 ? node('stack', { label: 'Level' }, [deep(levels - 1)]) : node('card', { title: 'Too deep' }));
// The tree that the stub model gives for each question.
const ANSWERS = [
  ['What do I owe?', { compose: 'answer', root: node('stack', { label: 'What you owe' }, [
    node('grid', { label: 'Balance of the loan' }, [
      node('card', { title: 'Balance', summary: 'The amount includes the open payments.', facts: [bound('amount_due')] }),
      node('card', { title: 'Payments', facts: [bound('open_payments')] }),
    ]),
    { ...node('action-button', { label: 'Pay now' }), action: 'pay-now' },
  ]) }],
  ['How do the payments change?', { compose: 'answer', root: node('tabs', { label: 'Payments of the loan',
    tabs: [{ name: 'rows', label: 'Rows' }, { name: 'chart', label: 'Chart' }] }, [
    node('table', { label: 'Payments', columns: ['Due', 'Amount', 'Status'],
      source: { source: 'payments', columns: ['due', 'amount', 'status'], view: { sort: { column: 'due', order: 'descending' } } } }),
    node('chart', { title: 'Payments by due date', type: 'bar', units: 'EUR', x_label: 'Due date', y_label: 'Amount',
      labels: ['Amount'], source: { source: 'payments', columns: ['due', 'amount'] } }),
  ]) }],
  ['Send a tree that is not valid', { compose: 'answer', root: deep(5) }],
];

for (const [label, tree] of ANSWERS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', () => {
    const errors = desk.compose(tree);
    result.textContent = errors.length ? `The tree is refused. ${errors.map(({ message }) => message).join(' ')}` : 'The answer is ready.';
  });
  document.getElementById('questions').append(button);
}
