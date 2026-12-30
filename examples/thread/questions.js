// A library desk asks one question at a time in a thread. The same questions are on a form. The page acts as the
// application: it selects the next question, reads a written answer, gives a proposal and keeps the saved answers. The
// kit shows the question, the proposal and the receipt (catalog/README.md, "One question"). All data is synthetic.
import { define } from '../../src/thread/index.js';
import { createKit, fill, onAction } from '../../src/kit.js';

define();
const DESK = { type: 'agent', id: 'agent-desk', name: 'Desk helper' };
const PERSON = { type: 'human', id: 'person-robin', name: 'Robin' };
const { mount, outer } = createKit({ actor: DESK });

// Each question is one field. The thread and the form use the same name and the same label.
const QUESTIONS = [
  ['yes-no-field', 'city', 'Do you live in this city?', {}],
  ['number-field', 'books', 'How many books do you want to borrow?', { minimum: 1, maximum: 10 }],
  ['choice-field', 'pickup', 'Where do you want to get the books?', { choices: ['Main desk', 'North branch', 'Book bus'] }],
];
const LABELS = Object.fromEntries(QUESTIONS.map(([, name, label]) => [name, label]));
const TITLE = 'Your library card';

// The API of the desk in this page. It refuses an answer that names an old revision of the saved answer.
const saved = Object.fromEntries(QUESTIONS.map(([, name]) => [name, { value: undefined, revision: 0 }]));
const requests = [];
const same = (first, second) => JSON.stringify(first) === JSON.stringify(second);
function save(values, revisions) {
  requests.push(values);
  document.getElementById('requests').textContent = JSON.stringify(requests, null, 2);
  const old = Object.keys(values).find((name) => revisions[name] !== saved[name].revision);
  if (old) return { ok: false, message: `The answer to "${LABELS[old]}" changed. Read it again.` };
  if (values.books === 10) return { ok: false, message: 'The desk lends 9 books or less to a new reader.' };
  for (const [name, value] of Object.entries(values)) {
    const next = value === '' || value?.state === 'unanswered' ? undefined : value;
    if (!same(next, saved[name].value)) saved[name] = { value: next, revision: saved[name].revision + 1 };
  }
  return { ok: true };
}

const field = ([component, name, label, data]) => fill(component, { name, label, ...data,
  ...(saved[name].value === undefined ? {} : { value: saved[name].value }) });

// The thread. The message id names the question, so a new snapshot shows the new saved answer in the same place.
const thread = document.createElement('mu-thread');
const asked = [];
const event = (value) => thread.push(value);
const say = (messageId, actor, delta) => {
  event({ type: 'TEXT_MESSAGE_START', messageId, role: actor === PERSON ? 'user' : 'assistant', metadata: { mugham: { actor } } });
  event({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta });
  event({ type: 'TEXT_MESSAGE_END', messageId });
};
const show = (question) => event({ type: 'ACTIVITY_SNAPSHOT', messageId: `question-${question[1]}`, activityType: 'mugham.fill',
  metadata: { mugham: { actor: DESK } }, content: { format: 2, fill: outer('editable-form', { title: TITLE, submit_label: 'Save', question: true, fields: [field(question)] }) } });
function askNext() {
  const next = QUESTIONS.find(([, name]) => !asked.includes(name) && saved[name].value === undefined);
  if (!next) return;
  asked.push(next[1]);
  show(next);
}
// The binding gives the revision of the answer in a fixed argument. It states "saved" from the record of the application.
thread.bind = (given) => {
  const { name } = given.data.fields[0].data;
  return { tool: 'library.save_answer', label: 'Save', title: TITLE, editable: { [name]: LABELS[name] },
    arguments: { revision: saved[name].revision }, saved: saved[name].value !== undefined };
};
thread.perform = async ({ arguments: { revision, ...values } }) => {
  const receipt = save(values, Object.fromEntries(Object.keys(values).map((name) => [name, revision])));
  if (receipt.ok) {
    showForm();
    for (const question of QUESTIONS) if (Object.hasOwn(values, question[1])) show(question);
    if (Object.hasOwn(values, asked.at(-1))) askNext();
  }
  return receipt;
};
thread.addEventListener('mu-question-skip', ({ detail }) => { if (detail.name === asked.at(-1)) askNext(); });
thread.addEventListener('mu-question-form', () => formHeading.focus());

// The form with all the questions. It names the revision of each answer. A new answer gives a new form, so a value that
// the person did not save on the form goes. To keep such a value is the work of mohanraj00/mugham#359.
const heading = (text, tag = 'h2') => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const formSection = document.createElement('section');
const formHeading = heading('Answer on the form');
formHeading.tabIndex = -1;
const formNote = document.createElement('p');
formNote.setAttribute('role', 'status');
formSection.append(formHeading, formNote);
let form = null;
function showForm() {
  const revisions = Object.fromEntries(QUESTIONS.map(([, name]) => [name, saved[name].revision]));
  const next = mount('editable-form', { title: TITLE, submit_label: 'Save all', compact: true, fields: QUESTIONS.map(field) },
    { action: { tool: 'library.save_answers', label: 'Save all', title: TITLE, editable: LABELS, arguments: { revisions: JSON.stringify(revisions) } } });
  onAction(next, async (tool, { revisions: text, ...values }) => {
    const receipt = save(values, JSON.parse(text));
    if (receipt.ok) {
      for (const question of QUESTIONS) if (asked.includes(question[1])) show(question);
      if (saved[asked.at(-1)].value !== undefined) askNext();
      // The next save needs the new revisions, so a new form follows the receipt.
      setTimeout(() => {
        const focused = document.activeElement === next;
        showForm();
        formNote.textContent = 'The desk saved the answers of the form.';
        if (focused) formHeading.focus();
      });
    }
    return receipt;
  });
  formNote.textContent = '';
  if (form) form.replaceWith(next);
  else formSection.append(next);
  form = next;
}

// The person can write an answer as a message. The page reads the text and gives a proposal, never an answer.
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const writer = document.createElement('form');
const label = document.createElement('label');
label.htmlFor = 'message';
label.textContent = 'Write a message';
const input = document.createElement('input');
Object.assign(input, { id: 'message', name: 'message', autocomplete: 'off', maxLength: 200 });
const send = document.createElement('button');
send.textContent = 'Send';
writer.className = 'snap-controls';
const entry = document.createElement('div');
entry.className = 'filter';
entry.append(label, input);
writer.append(entry, send);
let count = 0;
writer.addEventListener('submit', (submitted) => {
  submitted.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  count += 1;
  say(`message-${count}`, PERSON, text);
  const number = NUMBERS.findLastIndex((word) => text.toLowerCase().split(/[^a-z]+/).includes(word)) + 1;
  if (number && asked.at(-1) === 'books') thread.propose('question-books', { value: number, actor: DESK });
  else say(`reply-${count}`, DESK, 'I found no answer in this text. Use the controls of the question.');
});

const threadSection = document.createElement('section');
threadSection.append(heading('Answer in the thread'), thread, writer);
const places = document.createElement('div');
places.className = 'queue-detail';
places.append(threadSection, formSection);
const log = document.createElement('section');
const lines = document.createElement('pre');
lines.id = 'requests';
log.append(heading('Requests that the desk got'), lines);
document.getElementById('main').append(heading('Questions in a thread', 'h1'), places, log);
showForm();
askNext();
