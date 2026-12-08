// A gallery screen at the Compose level (docs/contracts/tree.md, "Compose"). A fixed tree takes the place of the model.
// All data is synthetic.
import { define } from '../../src/components/index.js';
import { bindSource, fill, onAction, surface } from '../../src/kit.js';
import { applyTheme, themeLinks } from './screens.js';

await applyTheme();
define();
themeLinks(document.querySelector('.screen-themes'));
const shell = document.querySelector('mu-app-shell');
shell.fill = fill('app-shell', {
  nav_label: 'Tool library sections', menu_label: 'Menu', close_label: 'Close menu', skip_label: 'Skip to the loan',
});

const payment = (due, amount, status) => ({ due, amount, status });
bindSource(shell, 'payments', {
  columns: [{ name: 'due', type: 'date' }, { name: 'amount', type: 'number' }, { name: 'status', type: 'enum', values: ['Paid', 'Open'] }],
  rows: [payment('2026-08-01', 30, 'Paid'), payment('2026-09-01', 30, 'Paid'), payment('2026-10-01', 45, 'Paid'),
    payment('2026-11-01', 45, 'Open'), payment('2026-12-01', 20, 'Open')],
});
const desk = surface(shell, {
  compose: [{ name: 'answer', allow: ['stack', 'grid', 'tabs', 'card', 'table', 'chart', 'action-button'],
    children: { stack: ['grid', 'tabs', 'card', 'action-button'], grid: ['card'], tabs: ['table', 'chart'] },
    max_depth: 3, max_nodes: 12, width: 'medium', bound: { 'fact.value': ['amount-due', 'payment-count'] } }],
  fixed: ['sources'],
  sources: { payments: ['due', 'amount', 'status'] },
  values: {
    amount_due: { value: '65.00', label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject: 'loan T-4' },
    open_payments: { value: '2', label: 'Open payments', meaning: 'payment-count', subject: 'loan T-4' },
  },
  actions: { 'pay-now': { tool: 'loans.pay', label: 'Pay now', arguments: { loan: 'T-4' } } },
  actor: { type: 'agent', id: 'desk-helper', name: 'Desk helper' },
});
onAction(shell, (tool, args, id) => ({ ok: true, id, message: 'The payment is complete.' }));

const node = (component, data, children) => ({ ...fill(component, data), ...(children ? { children } : {}) });
const bound = (name) => fill('fact', { value: { bind: name } });
const errors = desk.compose({ compose: 'answer', root: node('stack', { label: 'State of the loan', gap: 'large' }, [
  node('grid', { label: 'Balance' }, [
    node('card', { title: 'Balance', summary: 'Two payments are open.', facts: [bound('amount_due')] }),
    node('card', { title: 'Payments', summary: 'The last payment is due in December.', facts: [bound('open_payments')] }),
  ]),
  node('tabs', { label: 'Payments of the loan', tabs: [{ name: 'rows', label: 'Rows' }, { name: 'chart', label: 'Chart' }] }, [
    node('table', { label: 'Payments', columns: ['Due', 'Amount', 'Status'], source: { source: 'payments', columns: ['due', 'amount', 'status'] } }),
    node('chart', { title: 'Payments by due date', type: 'bar', units: 'EUR', x_label: 'Due date', y_label: 'Amount',
      labels: ['Amount'], source: { source: 'payments', columns: ['due', 'amount'] } }),
  ]),
  { ...node('action-button', { label: 'Pay now' }), action: 'pay-now' },
]) });
if (errors.length) throw new Error(errors.map(({ message }) => message).join('; '));
