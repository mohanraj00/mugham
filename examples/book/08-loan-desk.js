import { define } from '../../src/thread/index.js';
import { question, trustedActor } from './05-events.js';
import { reply } from './06-events.js';
import { citedAnswer, showLoanSource } from './07-cited-card.js';

define();
const thread = document.getElementById('loan-thread');
thread.actorFor = trustedActor;
showLoanSource(thread, document.getElementById('loan-source'));

const textProducer = {
  label: 'Desk text fixture',
  model: { name: 'Sample text model', version: '1' },
  content: 'Loan register 2026-05-01',
};
const cardProducer = {
  label: 'Desk card fixture',
  model: { name: 'Sample card model', version: '1' },
  content: 'Loan register 2026-05-01',
};

function recordProducer(event, producer) {
  return { ...event, metadata: { mugham: { ...event.metadata.mugham, producer } } };
}

const [start, ...rest] = reply;
await thread.read([...question, recordProducer(start, textProducer), ...rest, recordProducer(citedAnswer, cardProducer)]);
