// A session change on a desk page (mohanraj00/mugham#314). The page binds an opaque session value on the desk. On a
// switch of the person or a sign-out, session.change(next) or session.end() discards each late result of the old
// session: the agent reply, the snapshot, the arrange fill, the source rows, the queue receipt and a follow-up. The
// fixture answers wait until the person selects "Deliver the late results". The people, tenants and rows are synthetic.
import { define } from '../../src/thread/index.js';
import { bindFollowUp, bindSession, bindSource, createKit, fill, queueActions, surface } from '../../src/kit.js';
import { memoryStore, openQueue } from '../../src/offline/queue.js';

define();

const KEY = 'mugham-example-session';
const LOCK = 'mugham-example-session-switch';
const ANA = 'ana@north#1';
const BEN = 'ben@south#1';
const CY = 'cy@west#1';
const NAMES = { [ANA]: 'ana of tenant north', [BEN]: 'ben of tenant south', [CY]: 'cy of tenant west' };
const LOANS = {
  [ANA]: [{ id: 'A-1', title: 'Atlas of rivers', due: '2026-05-04' }, { id: 'A-2', title: 'Tide tables', due: '2026-05-06' }],
  [BEN]: [{ id: 'B-1', title: 'Bread at home', due: '2026-05-07' }, { id: 'B-2', title: 'Night birds', due: '2026-05-09' }],
};
const AGENT = { type: 'agent', id: 'desk-helper', name: 'Desk helper' };
const PERSON = { type: 'human', id: 'person', name: 'Person' };

const desk = document.querySelector('#desk');
const thread = desk.querySelector('mu-thread');
const who = desk.querySelector('#who');
const discards = desk.querySelector('#discards');
const sent = desk.querySelector('#sent');
const store = memoryStore();

// The record of the session that all tabs of the origin share. The page owns sign-in. This page writes a fixture
// value at each load.
localStorage.setItem(KEY, ANA);
const { errors, session } = bindSession(desk, { value: ANA, read: () => localStorage.getItem(KEY) });
if (errors.length) throw new Error(errors.join('; '));

// Each fixture answer waits here until the person selects "Deliver the late results".
const waiting = [];
const later = () => new Promise((resolve) => waiting.push(resolve));
desk.querySelector('#deliver').addEventListener('click', () => waiting.splice(0).forEach((resolve) => resolve()));

// The kit tells the kind of each discarded result, with no data of the result.
desk.addEventListener('mu-session-discard', (event) => {
  const item = document.createElement('li');
  item.textContent = `The kit discarded a late ${event.detail.kind} result.`;
  item.dataset.kind = event.detail.kind;
  discards.append(item);
});

// The fetch of the bound source reads the session at each call. This fixture ignores the abort signal, as a slow
// server can, so the kit must discard its late rows. A real fetch gives the signal to fetch().
const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'due', type: 'date' }];
const bound = bindSource(desk, 'loans', { columns, key: 'id', fetch: async () => {
  const value = session.value;
  await later();
  return LOANS[value] ?? [];
} });
if (bound.errors.length) throw new Error(bound.errors.join('; '));

const { outer } = createKit({ actor: AGENT });
const table = desk.querySelector('mu-table');
table.actor = AGENT;
table.fill = outer('table', { label: 'My loans', columns: ['Title', 'Due'],
  source: { source: 'loans', columns: ['title', 'due'] } });

// The grid that the page filled for the first person. Its follow-up sends nothing after a session change.
bindFollowUp(desk, 'explain-row', { label: 'Explain', template: 'Explain the loan {title}.' });
const recent = desk.querySelector('#recent');
recent.actor = AGENT;
recent.fill = outer('data-grid', { label: 'Recent loans of ana',
  columns: [fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' })],
  rows: LOANS[ANA].map((loan) => fill('data-grid-row', { key: loan.id, label: loan.title, cells: [fill('text-cell', { value: loan.title })] })),
  follow_up: { followUp: 'explain-row', label: 'Explain' } });
desk.addEventListener('mu-follow-up', (event) => {
  const item = document.createElement('li');
  item.textContent = `Explain the loan ${event.detail.row.title}.`;
  sent.append(item);
});

const answer = surface(desk, {
  regions: [{ name: 'answer', allow: ['card', 'action-button'], max: 2 }],
  actions: { 'renew-due': { tool: 'loans.renew', label: 'Renew the due loans', arguments: { due: 'this-week' } } },
  actor: AGENT,
});

// The queue of the signed-in person. The send function waits for the late results. A session change closes the
// queue of the old person, and the page opens the queue of the new person.
async function openDeskQueue(principal) {
  const queue = await openQueue({ name: 'desk', principal, store, timeout: 600000, send: async (request) => {
    await later();
    return { ok: true, id: request.id, key: request.key, message: 'The due loans are renewed.' };
  } });
  queueActions(desk, queue);
}

async function showStore() {
  const records = await store.all();
  const count = (value) => records.filter((record) => record.principal === value).length;
  desk.querySelector('#store').textContent = `Queued actions in the store: ${count(ANA)} of ana, ${count(BEN)} of ben.`;
}

async function signedIn() {
  const value = session.value;
  who.textContent = value ? `Signed in as ${NAMES[value] ?? 'another person'}.` : 'Signed out.';
  if (value) await openDeskQueue(value);
  await showStore();
}

const card = (title, summary) => fill('card', { title, summary });
const renew = { ...fill('action-button', { label: 'Renew the due loans' }), action: 'renew-due' };

// A question starts three late results: the stream of the reply, a snapshot and an arrange fill. Each one keeps the
// session value of the question.
desk.querySelector('#ask').addEventListener('click', () => {
  const value = session.value;
  const messageId = crypto.randomUUID();
  thread.read((async function* reply() {
    yield { type: 'TEXT_MESSAGE_START', messageId: `${messageId}-q`, role: 'user', metadata: { mugham: { actor: PERSON } } };
    yield { type: 'TEXT_MESSAGE_CONTENT', messageId: `${messageId}-q`, delta: 'Which loans are due this week?' };
    yield { type: 'TEXT_MESSAGE_END', messageId: `${messageId}-q` };
    await later();
    yield { type: 'TEXT_MESSAGE_START', messageId: `${messageId}-a`, role: 'assistant', metadata: { mugham: { actor: AGENT } } };
    yield { type: 'TEXT_MESSAGE_CONTENT', messageId: `${messageId}-a`, delta: `Two loans of ${NAMES[value]} are due.` };
    yield { type: 'TEXT_MESSAGE_END', messageId: `${messageId}-a` };
  })());
  later().then(() => thread.push({ type: 'ACTIVITY_SNAPSHOT', messageId: `${messageId}-s`, activityType: 'mugham.fill',
    metadata: { mugham: { actor: AGENT } }, content: { format: 2, fill: outer('card', { title: 'Due loans', summary: `The loans of ${NAMES[value]}.` }) } },
  { session: value }));
  later().then(() => answer.arrange({ arrange: 'answer', items: [card('Due this week', `The loans of ${NAMES[value]}.`)] }, { session: value }));
  // The renew card of the current person shows at once.
  answer.arrange({ arrange: 'answer', items: [card('Renew now', 'Renew each loan that is due this week.'), renew] }, { session: value });
});

// A switch in this tab takes the lock of the origin, writes the shared record, then tells the kit.
async function switchTo(next) {
  const write = async () => {
    if (next) {
      localStorage.setItem(KEY, next);
      session.change(next);
    } else {
      localStorage.removeItem(KEY);
      session.end();
    }
  };
  if (navigator.locks) await navigator.locks.request(LOCK, write);
  else await write();
  await signedIn();
}
desk.querySelector('#switch').addEventListener('click', () => switchTo(BEN));
desk.querySelector('#sign-out').addEventListener('click', () => switchTo(null));

// Another tab writes the shared record. This button does the same in this tab, with no call to the kit, so the read
// function gives a different value and the kit discards each late result. A real tab gets the storage event.
desk.querySelector('#other-tab').addEventListener('click', () => localStorage.setItem(KEY, CY));
window.addEventListener('storage', (event) => {
  if (event.key !== KEY) return;
  if (event.newValue) session.change(event.newValue);
  else session.end();
  signedIn();
});

await signedIn();
