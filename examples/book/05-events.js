import answer from './03-corrected.json' with { type: 'json' };

const reader = { type: 'human', id: 'desk-reader', name: 'Loan reader' };
export const helper = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };

export const question = [
  { type: 'TEXT_MESSAGE_START', messageId: 'loan-question-1', metadata: { mugham: { actor: reader } } },
  { type: 'TEXT_MESSAGE_CONTENT', messageId: 'loan-question-1', delta: 'When must I return Tide tables?' },
  { type: 'TEXT_MESSAGE_END', messageId: 'loan-question-1' },
];

export const cardAnswer = {
  type: 'ACTIVITY_SNAPSHOT',
  messageId: 'loan-answer-1',
  activityType: 'mugham.fill',
  metadata: { mugham: { actor: helper } },
  content: { format: 2, fill: answer },
};

const actors = new Map([
  ['loan-question-1', reader],
  ['loan-answer-1', helper],
  ['loan-explanation-1', helper],
]);
export const trustedActor = (message) => actors.get(message.messageId);
