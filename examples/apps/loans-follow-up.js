// Follow-ups from a grid row, a card and a table row (mohanraj00/mugham#279). The page binds each follow-up in code.
// A fill names only the id and the label. A press of the person sends the mu-follow-up event, and the thread makes
// the message of the person from the page template. The fixture rows are synthetic.
import { define } from '../../src/thread/index.js';
import { bindFollowUp, bindSource, createKit, fill } from '../../src/kit.js';

define();

const AGENT = { type: 'agent', id: 'loans-agent', name: 'Loans helper' };
const PERSON = { type: 'human', id: 'person-robin', name: 'Robin' };
const EXPLAIN = { label: 'Explain', template: 'Explain the loan {title}.' };
const ASK = { label: 'Ask about this', template: 'Tell me more about {title}. Its status is {status}.' };
const { outer } = createKit({ actor: AGENT });

const thread = document.createElement('mu-thread');
document.querySelector('#thread').append(thread);
bindFollowUp(thread, 'explain-row', EXPLAIN);
bindFollowUp(thread, 'ask-card', ASK);

// The region outside the thread binds the same follow-up. The page forwards only the follow-ups of its own regions.
// thread.followUp makes the message again from the binding of the thread: it never takes a text from the event.
const region = document.querySelector('#overdue');
bindFollowUp(region, 'explain-row', EXPLAIN);
region.addEventListener('mu-follow-up', (event) => {
  event.stopPropagation();
  try {
    thread.followUp(event.detail);
  } catch (error) {
    console.warn(error.message);
  }
});

// The application sends each message to its agent. This page only lists it. The text stays text.
const sent = document.querySelector('#sent');
document.addEventListener('mu-follow-up-message', (event) => {
  const { message, ref } = event.detail;
  const item = document.createElement('li');
  item.textContent = `${message.text} (component ${ref.component}, row ${ref.row})`;
  sent.append(item);
});

const STATUS = ['open', 'overdue', 'returned'];
const LOANS = [
  { id: 'L-01', title: 'Atlas of rivers', due: '2026-05-04', status: 'overdue' },
  { id: 'L-02', title: 'Tide tables', due: '2026-05-06', status: 'open' },
  { id: 'L-03', title: 'Bread at home', due: '2026-05-07', status: 'overdue' },
  { id: 'L-04', title: 'Night birds', due: '2026-05-09', status: 'overdue' },
];
const { errors } = bindSource(region, 'loans', {
  columns: [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'due', type: 'date' },
    { name: 'status', type: 'enum', values: STATUS }],
  key: 'id',
  rows: LOANS,
});
if (errors.length) throw new Error(errors.join('; '));

const table = region.querySelector('mu-table');
table.actor = AGENT;
table.fill = outer('table', {
  label: 'Overdue loans',
  columns: ['Title', 'Due'],
  source: { source: 'loans', columns: ['title', 'due'], view: { filter: { column: 'status', equals: 'overdue' } } },
  follow_up: { followUp: 'explain-row', label: 'Explain' },
});

const column = (key, label, type) => fill('data-grid-column', { key, label, type });
const row = (loan) => fill('data-grid-row', { key: loan.id, label: loan.title,
  cells: [fill('text-cell', { value: loan.title }), fill('date-cell', { value: loan.due })] });
const agent = { mugham: { actor: AGENT } };
const snapshot = (messageId, value) => ({ type: 'ACTIVITY_SNAPSHOT', messageId, activityType: 'mugham.fill', metadata: agent,
  content: { format: 2, fill: value } });
await thread.read([
  { type: 'RUN_STARTED', threadId: 'loans', runId: 'r1' },
  { type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'user', metadata: { mugham: { actor: PERSON } } },
  { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Which loans are due this week?' },
  { type: 'TEXT_MESSAGE_END', messageId: 'm1' },
  snapshot('m2', outer('data-grid', { label: 'Loans due this week', columns: [column('title', 'Title', 'text'), column('due', 'Due', 'date')],
    rows: LOANS.slice(0, 3).map(row), follow_up: { followUp: 'explain-row', label: 'Explain' } })),
  snapshot('m3', outer('card', { title: 'Tide tables', summary: 'The loan is due on 2026-05-06.', status: 'open',
    follow_up: { followUp: 'ask-card', label: 'Ask about this' } })),
  { type: 'RUN_FINISHED', threadId: 'loans', runId: 'r1' },
]);
