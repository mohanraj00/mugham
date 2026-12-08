// A replay of an answer (mohanraj00/mugham#317) and of a composed answer (mohanraj00/mugham#330). The page keeps a record of an answer with a table of the source
// payments, version v7, and an action. Then the source gets version v9 with more rows. The replay shows the rows of
// v7, with no fetch and no active action. The page owns the store of the records. The loan and the rows are synthetic.
import { define } from '../../src/components/index.js';
import { bindFollowUp, bindSource, captureReplay, fill, onAction, surface } from '../../src/kit.js';
import { showReplay } from '../../src/replay/show.js';

define();

const AGENT = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
const V7 = [
  { id: 'P-3', paid: '2026-03-02', amount: 120, state: 'paid' },
  { id: 'P-1', paid: '2026-01-02', amount: 120, state: 'paid' },
  { id: 'P-2', paid: '2026-02-02', amount: 90, state: 'part' },
];
const V9 = [...V7, { id: 'P-4', paid: '2026-04-02', amount: 150, state: 'paid' }, { id: 'P-0', paid: '2025-12-02', amount: 60, state: 'part' }];

const loan = document.querySelector('#loan');
const stored = loan.querySelector('#stored');
const status = loan.querySelector('#status');
const calls = { fetch: 0, action: 0, 'follow-up': 0 };
let version = 'v7';
let inTabs = false;
let record = null;

function count(kind) {
  calls[kind] += 1;
  showCalls();
}
function showCalls() {
  loan.querySelector('#calls').textContent = `Fetch calls: ${calls.fetch}. Actions: ${calls.action}. Follow-ups: ${calls['follow-up']}.`;
}

const bound = bindSource(loan, 'payments', {
  columns: [{ name: 'id', type: 'text' }, { name: 'paid', type: 'date' }, { name: 'amount', type: 'number' },
    { name: 'state', type: 'enum', values: ['paid', 'part'] }],
  key: 'id',
  fetch: async () => {
    count('fetch');
    return version === 'v7' ? V7 : V9;
  },
});
if (bound.errors.length) throw new Error(bound.errors.join('; '));
bindFollowUp(loan, 'explain-payment', { label: 'Explain', template: 'Explain the payment of {paid}.' });
loan.addEventListener('mu-follow-up', () => count('follow-up'));
onAction(loan, async (tool, args, id, request) => {
  count('action');
  return { ok: true, id, key: request.key, message: 'The payment is sent.' };
});

// A new surface removes the bindings of the old one, so each version of the answer has its own elements.
const region = loan.querySelector('[data-mu-region="answer"]');
const page = { actions: { 'pay-now': { tool: 'loans.pay', label: 'Pay now', arguments: { loan: 'L-20' } } }, actor: AGENT };
const view = { sort: { column: 'paid', order: 'ascending' } };
const card = fill('card', { title: 'Loan L-20', summary: 'The payments of the loan, from the first to the last.' });
const table = fill('table', { label: 'Payments', columns: ['Date', 'Amount', 'State'],
  source: { source: 'payments', columns: ['paid', 'amount', 'state'], view: { ...view, page: { size: 10, index: 0 } } },
  follow_up: { followUp: 'explain-payment', label: 'Explain' } });
const chart = fill('chart', { title: 'Payments by date', type: 'bar', units: 'EUR', x_label: 'Date', y_label: 'Amount', labels: ['Amount'],
  source: { source: 'payments', columns: ['paid', 'amount'], view } });
const pay = { ...fill('action-button', { label: 'Pay now' }), action: 'pay-now' };

const arranged = () => surface(loan, { ...page, regions: [{ name: 'answer', allow: ['card', 'table', 'action-button'], max: 3 }] })
  .arrange({ arrange: 'answer', items: [card, table, pay] });
const composed = () => surface(loan, { ...page, sources: { payments: ['paid', 'amount', 'state'] },
  compose: [{ name: 'answer', allow: ['stack', 'tabs', 'card', 'table', 'chart', 'action-button'],
    children: { stack: ['card', 'tabs', 'action-button'], tabs: ['table', 'chart'] }, max_depth: 3, max_nodes: 8 }] })
  .compose({ compose: 'answer', root: { ...fill('stack', { label: 'Loan L-20' }), children: [card,
    { ...fill('tabs', { label: 'Views', tabs: [{ name: 'rows', label: 'Rows' }, { name: 'chart', label: 'Chart' }] }), children: [table, chart] }, pay] } })
  .map(({ message }) => message);
function answer() {
  region.replaceChildren();
  const errors = inTabs ? composed() : arranged();
  if (errors.length) throw new Error(errors.join('; '));
}

// Show one replay at a time.
let shown = null;
function replay(value) {
  shown?.remove();
  shown = showReplay(stored, value);
  status.textContent = { full: 'The replay shows the stored screen.', partial: 'The replay shows a part of the stored screen as text.',
    refused: 'The record is damaged.' }[shown.state];
}

loan.querySelector('#tabs').addEventListener('click', () => {
  inTabs = true;
  answer();
  status.textContent = 'The answer shows in tabs.';
});
loan.querySelector('#keep').addEventListener('click', () => {
  const result = captureReplay(region, { versions: { payments: version }, theme: 'default',
    producer: { label: 'loan-helper', content: 'loan-answer 4' } });
  if (result.errors.length) {
    status.textContent = `The page has no record: ${result.errors.join('; ')}`;
    return;
  }
  // A record is JSON data. A real page sends it to its own store.
  record = JSON.stringify(result.record);
  for (const id of ['show', 'old', 'damaged']) loan.querySelector(`#${id}`).disabled = false;
  status.textContent = `The page has a record of the source payments, version ${version}.`;
});
loan.querySelector('#update').addEventListener('click', () => {
  version = 'v9';
  answer();
  status.textContent = 'The source payments has version v9.';
});
loan.querySelector('#show').addEventListener('click', () => replay(JSON.parse(record)));
// This record names a version of the table, or of the tabs, that the kit does not have.
loan.querySelector('#old').addEventListener('click', () => {
  const value = JSON.parse(record);
  const part = value.content.kind === 'compose' ? value.content.root.children[1] : value.content.items[1];
  value.contracts[part.component] = part.version = '9.0.0';
  replay(value);
});
loan.querySelector('#damaged').addEventListener('click', () => replay({ ...JSON.parse(record), sources: [] }));

for (const id of ['show', 'old', 'damaged']) loan.querySelector(`#${id}`).disabled = true;
answer();
showCalls();
