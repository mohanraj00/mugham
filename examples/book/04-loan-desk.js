import { define } from '../../src/components/index.js';
import { readEnvelope } from '../../src/envelope/envelope.js';
import answer from './03-corrected.json' with { type: 'json' };

define();

const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
const envelope = {
  envelope: 1,
  agui: '1.0',
  messageId: 'loan-answer-1',
  actor: helper,
  state: 'final',
  parts: [
    { type: 'text', text: 'Here is the return date for this loan.' },
    { type: 'component', format: 2, fill: answer },
  ],
};

export function showMessage(value) {
  const message = readEnvelope(value, undefined, { actorFor: () => helper });
  const article = document.getElementById('message');
  const status = document.getElementById('message-status');
  article.hidden = message.state === 'refused';
  if (article.hidden) {
    status.textContent = `Refused message. ${message.errors[0]}`;
    return;
  }

  const [intro, part] = message.parts;
  document.getElementById('speaker').textContent = `Agent: ${helper.name}`;
  document.getElementById('message-text').textContent = intro?.type === 'text' ? intro.text : '';
  status.textContent = part?.type === 'refusal' ? 'The card did not pass its checks.' : '';
  const card = document.getElementById('loan-card');
  card.hidden = part?.type !== 'component';
  if (!card.hidden) {
    card.actor = helper;
    card.fill = part.fill;
  }
}

showMessage(envelope);
