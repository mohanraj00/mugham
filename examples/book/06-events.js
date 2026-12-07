import { helper } from './05-events.js';

const messageId = 'loan-explanation-1';
export const reply = [
  { type: 'TEXT_MESSAGE_START', messageId, metadata: { mugham: { actor: helper } } },
  { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: 'Tide tables is due ' },
  { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: 'on 6 May 2026.' },
  { type: 'TEXT_MESSAGE_END', messageId },
];
