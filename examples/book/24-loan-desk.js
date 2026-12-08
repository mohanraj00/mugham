import './23-loan-desk.js';
import { helper } from './13-loan-data.js';

const thread = document.getElementById('verified-thread');
thread.requireActor = true;
const actorFor = () => helper;
let messageNumber = 0;

async function show(check) {
  thread.actorFor = check;
  const messageId = `checked-answer-${++messageNumber}`;
  await thread.read([
    { type: 'TEXT_MESSAGE_START', messageId, metadata: { mugham: { actor: helper } } },
    { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: 'The register lists the due date for each loan.' },
    { type: 'TEXT_MESSAGE_END', messageId },
  ]);
}

document.getElementById('check-writer').addEventListener('click', () => show(actorFor));
document.getElementById('omit-hook').addEventListener('click', () => show(undefined));
