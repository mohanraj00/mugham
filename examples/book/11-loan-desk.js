import './04-loan-desk.js';
import { mount, onAction } from '../../src/kit.js';
import { loanService } from './09-renewal-service.js';
import { renewalHandler } from './10-receipts.js';

const binding = {
  tool: 'loan.renew',
  arguments: { loan_id: 'L-1' },
  label: 'Renew',
  confirm: {
    message: 'Renew Tide tables for 14 more days?',
    label: 'Confirm renewal',
  },
};
const renew = mount('action-button', { label: 'Renew' }, {
  parent: document.getElementById('renewal'),
  action: binding,
});

const events = document.getElementById('renewal-events');
function log(text) {
  const item = document.createElement('li');
  item.textContent = text;
  events.append(item);
}
onAction(renew, renewalHandler(loanService(), log));
