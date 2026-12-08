import './12-loan-desk.js';
import { bindFollowUp } from '../../src/kit.js';
import { define } from '../../src/thread/index.js';
import { showLoanData } from './13-loan-data.js';

define();
const region = document.getElementById('loan-data');
const thread = document.getElementById('row-thread');
const binding = { label: 'Ask about this loan', template: 'Explain the loan for {title}' };
bindFollowUp(region, 'explain-loan', binding);
bindFollowUp(thread, 'explain-loan', binding);

region.addEventListener('mu-follow-up', (event) => {
  event.stopPropagation();
  thread.followUp(event.detail);
});

const sent = document.getElementById('sent-parts');
thread.addEventListener('mu-follow-up-message', (event) => {
  const { template, values, parts, ref } = event.detail;
  sent.textContent = JSON.stringify({ template, values, parts, ref }, null, 2);
});

showLoanData(region, { followUp: 'explain-loan', label: binding.label });
