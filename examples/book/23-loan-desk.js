import './18-loan-desk.js';
import './21-loan-desk.js';
import { bindSession } from '../../src/kit.js';
import { makeLoanQueue } from './22-queue.js';
import { helper } from './13-loan-data.js';

const first = { value: 'desk-visit-a', principal: 'desk-reader', label: 'Reader A' };
const second = { value: 'desk-visit-b', principal: 'desk-guest', label: 'Reader B' };
const root = document.getElementById('production-root');
const { errors, session } = bindSession(root, { value: first.value });
if (errors.length) throw new Error(errors.join('; '));

export const queues = makeLoanQueue(root);
await queues.openFor(first.principal);

const thread = document.getElementById('session-thread');
const reader = document.getElementById('current-reader');
const notice = document.getElementById('session-result');
reader.textContent = first.label;

function answer(prefix, text, value) {
  const messageId = prefix;
  for (const event of [
    { type: 'TEXT_MESSAGE_START', messageId, metadata: { mugham: { actor: helper } } },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: text },
    { type: 'TEXT_MESSAGE_END', messageId },
  ]) {
    thread.push(event, { session: value });
  }
}

answer('visit-a', 'Reader A can see this loan message.', session.value);
const earlier = session.value;
document.getElementById('deliver-answer').addEventListener('click', () => {
  answer('late-a', 'This answer belongs to Reader A.', earlier);
});
root.addEventListener('mu-session-discard', (event) => {
  notice.textContent = `The kit discarded a late ${event.detail.kind} result.`;
});

const switchReader = document.getElementById('switch-reader');
switchReader.addEventListener('click', async () => {
  switchReader.disabled = true;
  const errors = session.change(second.value);
  if (errors.length) throw new Error(errors.join('; '));
  reader.textContent = second.label;
  notice.textContent = '';
  await queues.openFor(second.principal);
  answer('visit-b', 'Reader B can see this loan message.', session.value);
});
