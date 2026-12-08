import { define } from '../../src/thread/index.js';
import { question, trustedActor } from './05-events.js';
import { reply } from './06-events.js';
import { citedAnswer, showLoanSource } from './07-cited-card.js';

define();
const thread = document.getElementById('loan-thread');
thread.actorFor = trustedActor;
showLoanSource(thread, document.getElementById('loan-source'));
await thread.read([...question, ...reply, citedAnswer]);
