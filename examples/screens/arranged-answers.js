// An example page with one region that a model arranges (docs/contracts/tree.md, "Arrange"). The page declares the
// region, the permitted components, the maximum number of items and the bound action. Each question gives a
// different arrangement. The third button sends a fill with an item that is not valid: the kit refuses the full
// fill, and the region keeps its earlier content. The region balance takes only an amount that the page bound, so the
// model cannot write a figure there. The model is a stub. All data is synthetic and neutral.
import { define } from '../../src/components/index.js';
import { fill, onAction, surface } from '../../src/kit.js';

define();

const HELPER = { type: 'agent', id: 'desk-helper', name: 'Desk helper' };
const region = document.querySelector('[data-mu-region="answer"]');
const result = document.getElementById('result');
// Each permitted component has model content, so each item shows the actor of the model.
const desk = surface(document.getElementById('main'), {
  regions: [{ name: 'answer', allow: ['card', 'table', 'editable-form'], max: 4 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', title: 'Renew the due loans',
    arguments: { due: 'this-week' }, editable: { note: 'Note to the desk' } } },
  actor: HELPER,
});
// The page checked these two figures. A fill names one of them, and the kit shows its label, unit, subject and source.
const SCHEDULE = { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' };
const loan = surface(document.getElementById('loan'), {
  regions: [{ name: 'balance', allow: ['card'], max: 1, bound: { 'fact.value': ['amount-due'] } }],
  values: {
    fee_before_waiver: { value: '120.00', label: 'Fee before waiver', meaning: 'fee-before-waiver', unit: 'EUR',
      subject: 'loan L-1', citation: SCHEDULE },
    amount_due: { value: '80.00', label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject: 'loan L-1',
      citation: SCHEDULE },
  },
  actor: HELPER,
});
// The application sends the request to its own service. This stub accepts it.
onAction(region, (tool, args, id) => ({ ok: true, id, message: 'The due loans are renewed.' }));

const item = (component, data, extra = {}) => ({ ...fill(component, data), ...extra });
const fact = (label, value) => fill('fact', { label, value });
const row = (cells) => fill('table-row', { cells });
// The arrange fill that the stub model gives for each question, and its surface if that is not the desk.
const ANSWERS = [
  ['Which loans are due this week?', {
    arrange: 'answer',
    items: [
      item('card', { title: 'Loans due this week', summary: 'Three loans are due before Sunday.',
        facts: [fact('Due', '3'), fact('Late', '0')] }),
      item('table', { label: 'Loans due this week', columns: ['Title', 'Due'], rows: [
        row(['A field guide to river birds', '2026-12-04']),
        row(['Tide tables of the north coast', '2026-12-05']),
        row(['Bread at home', '2026-12-06']),
      ] }),
      item('editable-form', { title: 'Renew the due loans', submit_label: 'Renew the due loans',
        fields: [fill('field', { name: 'note', label: 'Note to the desk', value: '' })] }, { action: 'renew-due' }),
    ],
  }],
  ['How do I renew a loan?', {
    arrange: 'answer',
    items: [item('card', { title: 'Renew a loan', facts: [fact('Step 1', 'Find the loan in your account.'),
      fact('Step 2', 'Select Renew.'), fact('Step 3', 'Read the new due date.')] })],
  }],
  ['Send a fill that is not valid', {
    arrange: 'answer',
    items: [item('card', { title: 'Opening hours' }), item('badge', { text: 'Open', tone: 'success' })],
  }],
  ['What do I owe on loan L-1?', {
    arrange: 'balance',
    items: [item('card', { title: 'Loan L-1', summary: 'The waiver applies to this loan.',
      facts: [fill('fact', { value: { bind: 'amount_due' } })] })],
  }, loan],
  ['Send an amount that the model wrote', {
    arrange: 'balance',
    items: [item('card', { title: 'Loan L-1', facts: [fact('Amount due', '0.00')] })],
  }, loan],
];

const questions = document.getElementById('questions');
for (const [question, value, target = desk] of ANSWERS) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = question;
  button.addEventListener('click', () => {
    const errors = target.arrange(value);
    result.textContent = errors.length
      ? `The answer was refused, and the region keeps its earlier content. ${errors.join(' ')}`
      : `The answer shows ${value.items.length} ${value.items.length === 1 ? 'item' : 'items'}.`;
  });
  questions.append(button);
}
