// An example page with a saved result that can stop being current (docs/contracts/freshness.md). The library saved
// a cost plan for a club in March. In May the fee schedule gets a new version, and the page marks the plan
// needs_check: the action "Send to the club" is not permitted. After a new calculation, the old plan is replaced
// and has a link to the new plan. Only this page code sets the state. The model is a stub, and the service is a
// stub that accepts each action. All data is synthetic and neutral.
import { define } from '../../src/components/index.js';
import { define as defineThread } from '../../src/thread/index.js';
import { fill, mount, onAction, surface } from '../../src/kit.js';

define();
defineThread();

const main = document.getElementById('main');
const result = document.getElementById('result');
const HELPER = { type: 'agent', id: 'plan-helper', name: 'Plan helper' };
// The page binds one action for each view, so each view has its own operation.
const send = (view) => ({ tool: 'club.send_plan', label: 'Send to the club', arguments: { plan: 'P-0314', view } });
const SEND = send('card');
const PRINT = { tool: 'club.print_plan', label: 'Print the plan', arguments: { plan: 'P-0314' } };
const FEES = { source: 'Synthetic fee schedule, March', locator: 'https://example.org/fees/2028-03' };
const PLAN = { title: 'Cost plan of the chess club', summary: 'Room for 12 members, 2 evenings each month.',
  date: '2028-03-14', date_label: 'Made' };

// The states that the page gives. The page finds the change. The kit does not.
const STATES = [
  ['Mark the plan as current', { state: 'current', stated: '2028-03-14', reason: 'The plan uses the fee schedule of March' }],
  ['The fee schedule changed', { state: 'needs_check', stated: '2028-05-02', reason: 'The fee schedule changed on 2 May',
    blocked: ['club.send_plan'] }],
  ['A new plan is ready', { state: 'replaced', stated: '2028-05-09', reason: 'A new plan uses the fee schedule of May',
    replacement: { label: 'Cost plan of 9 May', locator: 'https://example.org/plans/2028-05-09' }, blocked: ['club.send_plan'] }],
  ['Remove the statement', null],
];
const NEW_FEES = { state: 'replaced', stated: '2028-05-02', reason: 'The fee schedule has a new version',
  replacement: { locator: 'https://example.org/fees/2028-05' } };

// The standalone card with its two actions and a dialog with the details of the plan.
const saved = document.getElementById('saved');
const card = mount('card', PLAN, { actor: HELPER, slots: { citation: FEES }, parent: saved });
mount('action-button', { label: SEND.label }, { actor: HELPER, action: SEND, slot: 'actions', parent: card });
mount('action-button', { label: PRINT.label }, { actor: HELPER, action: PRINT, slot: 'actions', parent: card });
const details = mount('dialog', { title: 'Details of the plan', close_label: 'Close' }, { actor: HELPER, slot: 'actions', parent: card });
details.append(Object.assign(document.createElement('p'), { textContent: 'EUR 120 a year: EUR 5 for each evening, 24 evenings.' }));
const open = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Open the details', slot: 'actions' });
open.addEventListener('click', () => details.open());
card.append(open);
const citation = mount('citation', { quote: 'A room for a club costs EUR 5 for each evening.' },
  { actor: HELPER, slots: { citation: FEES }, parent: saved });

// The same plan in an area that the model composes.
const desk = surface(main, {
  compose: [{ name: 'plan', allow: ['stack', 'card', 'action-button'], children: { stack: ['card', 'action-button'] },
    max_depth: 2, max_nodes: 5 }],
  actions: { send: send('area') },
  actor: HELPER,
});
const composed = desk.compose({ compose: 'plan', root: { ...fill('stack', { label: 'Plan' }), children: [
  fill('card', { title: PLAN.title, summary: PLAN.summary }), { ...fill('action-button', { label: SEND.label }), action: 'send' },
] } });
if (composed.length) result.textContent = `The plan is refused. ${composed.map(({ message }) => message).join(' ')}`;

// The same plan in a thread. A stream cannot set the state of a message.
const thread = document.createElement('mu-thread');
document.getElementById('conversation').append(thread);
thread.bind = (part) => (part.component === 'action-button' ? send('thread') : undefined);
thread.perform = async (request) => ({ ok: true, id: request.id, message: 'The club has the plan.' });
const run = { threadId: 'club-plan', runId: 'r-1' };
thread.push({ type: 'RUN_STARTED', ...run });
thread.push({ type: 'TEXT_MESSAGE_START', messageId: 'm-plan', role: 'assistant', metadata: { mugham: { actor: HELPER } } });
thread.push({ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm-plan', delta: 'The plan costs EUR 120 a year.' });
thread.push({ type: 'TEXT_MESSAGE_END', messageId: 'm-plan' });
thread.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'm-send', activityType: 'mugham.fill', metadata: { mugham: { actor: HELPER } },
  content: { format: 2, fill: fill('action-button', { label: SEND.label }) } });
thread.push({ type: 'RUN_FINISHED', ...run });

// The service is a stub. It accepts each action.
onAction(main, (tool, args, id) => ({ ok: true, id, message: tool === SEND.tool ? 'The club has the plan.' : 'The plan is printed.' }));

const controls = document.getElementById('controls');
for (const [label, state] of STATES) {
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  button.addEventListener('click', () => {
    card.freshness = state;
    desk.freshness('plan', state);
    for (const id of ['m-plan', 'm-send']) thread.freshness(id, state);
    citation.freshness = state?.state === 'current' || state === null ? state : NEW_FEES;
    result.textContent = state ? `The plan is marked ${state.state.replace('_', ' ')}.` : 'The plan has no statement.';
  });
  controls.append(button);
}
