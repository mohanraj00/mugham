// A library desk asks questions before it gives a card. The first form is compact: the choices of a question are side by
// side if they fit, and a thin line is between two questions. The second form has a long question, a longer explanation
// and long choices (catalog/README.md, "Compact questions" and "Long questions"). All data is synthetic.
import { define } from '../../src/components/index.js';
import { createKit, fill, onAction } from '../../src/kit.js';

define();
const { mount } = createKit({ actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } });

const editable = {
  city: 'Do you live in this city?',
  earlier_card: 'Did you have a card of this library before?',
  school: 'Do you go to a school or a college in this city?',
  children: 'Do you want to borrow books for children who live with you?',
  reminders: 'Do you want a message three days before a book is due?',
  large_print: 'Do you need books in large print?',
  other_branch: 'Do you want to return books at a different branch?',
  newsletter: 'Do you want the list of new books each month?',
};
const card = { tool: 'library.make_card', label: 'Save', title: 'Your library card', editable };
const question = (name, data) => fill('yes-no-field', { name, label: editable[name], ...data });
const first = mount('editable-form', { title: card.title, submit_label: card.label, compact: true, fields: [
  question('city', { value: true }), question('earlier_card', { value: false }), ...Object.keys(editable).slice(2).map((name) => question(name)),
] }, { action: card });

const long = {
  borrowed: 'Did another person in your home borrow a book with your card between the first day and the last day of the summer reading program of this year?',
  pickup: 'Where do you want to get the books that you order?',
};
const summer = { tool: 'library.save_summer', label: 'Save', title: 'Summer reading program', editable: long };
const second = mount('editable-form', { title: summer.title, submit_label: summer.label, compact: true, fields: [
  fill('choice-field', { name: 'borrowed', label: long.borrowed,
    explanation: 'Count each book that a person in your home got at the desk or from a shelf of a branch. Count a book also if that person returned it on the same day. Do not count a book that you got for a different person with that person\'s own card. If you are not sure, look at the list of loans in the letter that the library sent in September.',
    choices: ['Yes', 'No', 'No, but a person in my home used a card that the library gave to the full family for the reading program'] }),
  fill('choice-field', { name: 'pickup', label: long.pickup, hint: 'You can change this later.', choices: ['Main desk', 'North branch', 'Book bus'] }),
] }, { action: summer });

const request = document.createElement('section');
request.setAttribute('aria-label', 'Last request');
request.hidden = true;
const log = document.createElement('pre');
request.append(log);
for (const element of [first, second]) {
  element.addEventListener('mu-action', (event) => {
    log.textContent = JSON.stringify(event.detail.arguments, null, 2);
    request.hidden = false;
  });
  onAction(element, async () => ({ ok: true, message: 'The library saved the answers.' }));
}
document.getElementById('main').append(first, second, request);
