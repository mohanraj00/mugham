import { define } from '../../src/thread/index.js';
import { question, cardAnswer, trustedActor } from './05-events.js';
import { reply } from './06-events.js';

define();
const thread = document.getElementById('loan-thread');
thread.actorFor = trustedActor;
await thread.read([...question, ...reply.slice(0, 2)]);

const finish = document.getElementById('finish-answer');
finish.addEventListener('click', async () => {
  finish.disabled = true;
  await thread.read([...reply.slice(2), cardAnswer]);
}, { once: true });
