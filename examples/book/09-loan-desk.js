import './04-loan-desk.js';
import { mount, onAction } from '../../src/kit.js';
import { loanService } from './09-renewal-service.js';

const binding = {
  tool: 'loan.renew',
  arguments: { loan_id: 'L-1' },
  label: 'Renew',
};
const renew = mount('action-button', { label: 'Renew' }, {
  parent: document.getElementById('renewal'),
  action: binding,
});

const service = loanService();
onAction(renew, (tool, args) => service.renew(tool, args));
