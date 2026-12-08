import { bound, helper, values } from './13-loan-data.js';

export const policy = {
  compose: [{
    name: 'loan-answer',
    allow: ['stack', 'card', 'table'],
    children: { stack: ['card', 'table'] },
    max_depth: 2,
    max_nodes: 3,
    width: 'narrow',
    bound,
  }],
  fixed: ['source-note'],
  sources: { loans: ['title', 'due'] },
  values,
  actor: helper,
};
