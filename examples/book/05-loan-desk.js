import { define } from '../../src/thread/index.js';
import { question, cardAnswer, trustedActor } from './05-events.js';

define();
const thread = document.getElementById('loan-thread');
thread.actorFor = trustedActor;
await thread.read([...question, cardAnswer]);
