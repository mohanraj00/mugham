// An example page with two producers of answers. The page acts as the application. It sends each question to
// the local producer first. If the local producer declines and the device is online, it sends the question to
// the remote producer. Each answer has a producer record, and the thread shows it under the answer
// (docs/contracts/envelope.md, "The producer record"). The two producers are stubs: no model and no network.
// All data is synthetic and neutral.
import { define } from '../../src/thread/index.js';

define();

const PERSON = { type: 'human', id: 'person-sam', name: 'Sam' };
const HELPER = { type: 'agent', id: 'agent-help', name: 'Library helper' };
const APP = { type: 'system', id: 'app-library', name: 'Library app' };
// The application sets each producer record. The kit shows it and does not check it.
const LOCAL = { label: 'local', model: { name: 'small-local', version: '1.2' }, content: 'catalog 2026-11-30', lock: '7f3a' };
const REMOTE = { label: 'remote', model: { name: 'large-remote', version: '4.0' }, content: 'catalog 2026-11-30', lock: '7f3a',
  fallback: true, reason: 'local declined' };
const OFFLINE = 'The device data has no answer, and the device is offline. Ask again when the device is online.';

const QUESTIONS = [
  'When does the main branch open on Sunday?',
  'Can a group of eight book a study room?',
  'When does the east branch open on Sunday?',
];
// The data on the device. The local producer answers only from it.
const DEVICE = new Map([
  [QUESTIONS[0], 'The main branch opens at 10:00 on Sunday.'],
  [QUESTIONS[2], 'The east branch is closed on Sunday.'],
]);
// The data of the server. The remote producer answers from it.
const SERVER = new Map([
  ...DEVICE,
  [QUESTIONS[1], 'Yes. A study room takes 2 to 8 people. Book it at the front desk of the branch.'],
]);

// The local producer declines each question that the device data does not answer.
const localProducer = (question) => (DEVICE.has(question) ? { answer: DEVICE.get(question) } : { declined: true });
// The remote producer is a stub. A real application calls its server here.
const remoteProducer = (question) => ({ answer: SERVER.get(question) ?? 'The catalog has no answer to this question.' });

const thread = document.createElement('mu-thread');
let online = true;
let count = 0;

function message(actor, text, producer) {
  count += 1;
  const messageId = `m-${count}`;
  const mugham = producer ? { actor, producer } : { actor };
  const role = { human: 'user', agent: 'assistant', system: 'system' }[actor.type];
  thread.push({ type: 'TEXT_MESSAGE_START', messageId, role, metadata: { mugham } });
  thread.push({ type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text });
  thread.push({ type: 'TEXT_MESSAGE_END', messageId });
}

// One question is one run. With no network and a declined local answer, the application shows a status
// message and no remote answer.
function ask(question) {
  const run = { threadId: 'library-help', runId: `r-${count + 1}` };
  thread.push({ type: 'RUN_STARTED', ...run });
  message(PERSON, question);
  const local = localProducer(question);
  if (!local.declined) message(HELPER, local.answer, LOCAL);
  else if (online) message(HELPER, remoteProducer(question).answer, REMOTE);
  else message(APP, OFFLINE);
  thread.push({ type: 'RUN_FINISHED', ...run });
}

function element(tag, words, attributes = {}) {
  const node = document.createElement(tag);
  node.textContent = words;
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

const controls = element('div', '', { class: 'queue-actions', role: 'group', 'aria-label': 'Ask the library' });
const network = element('button', 'Network available', { type: 'button', 'aria-pressed': 'true' });
network.addEventListener('click', () => {
  online = !online;
  network.setAttribute('aria-pressed', String(online));
});
controls.append(network);
for (const question of QUESTIONS) {
  const button = element('button', 'Ask: ' + question, { type: 'button' });
  button.addEventListener('click', () => ask(question));
  controls.append(button);
}

document.getElementById('main').append(element('h1', 'Two producers'),
  element('p', 'The local producer answers from the data on the device. If it declines, the remote producer answers. '
    + 'The line under each answer tells which producer made it.'),
  controls, thread);

// The first two questions show an answer of each producer.
ask(QUESTIONS[0]);
ask(QUESTIONS[1]);
