// A synthetic approval queue of a grants office: the progress, the queue, the open request with its checks and
// changes, and an empty list of escalations.
import { define } from '../../src/components/index.js';
import { createKit, fill, onAction } from '../../src/kit.js';
import { applyTheme, themeLinks } from './screens.js';

await applyTheme();
define();
themeLinks(document.querySelector('.screen-themes'));

const { mount } = createKit({ actor: { type: 'agent', id: 'grants-helper', name: 'Grants helper' } });
const fact = (label, value) => fill('fact', { label, value });

document.getElementById('approvals').fill = fill('app-shell', {
  nav_label: 'Office sections', menu_label: 'Menu', close_label: 'Close menu', skip_label: 'Skip to the queue',
});

mount('progress', { label: 'Requests decided today', maximum: 12, value: 7 }, { parent: document.getElementById('progress') });

const ITEMS = [
  { id: 'g-311', title: 'Garden club: new seed trays', summary: 'The club asks for 420 to replace 30 seed trays. The budget line has 1,900 left.' },
  { id: 'g-312', title: 'Reading circle: large print books', summary: 'The circle asks for 260 for 12 large print books. A quote is attached.' },
  { id: 'g-313', title: 'Youth choir: hall rent for May', summary: 'The choir asks for 600 for four evenings. The hall gave a written price.' },
];
const queue = mount('approval-queue', { label: 'Grant requests', items: ITEMS }, { parent: document.getElementById('queue') });
for (const { id, title } of ITEMS) {
  queue.bind(id, {
    approve: { tool: 'grants.approve', arguments: { request: id },
      confirm: { message: `Approve the request "${title}"?`, label: 'Confirm approval' } },
    reject: { tool: 'grants.reject', arguments: { request: id },
      confirm: { message: `Reject the request "${title}"?`, label: 'Confirm rejection' } },
  });
}

const request = document.getElementById('request');
mount('card', { title: 'Garden club: new seed trays', summary: 'Request g-311, sent on 2031-05-10.', facts: [
  fact('Amount', '420'), fact('Budget line', 'Community gardens'), fact('Left on the line', '1,900'),
] }, { parent: request });
mount('status', { state: 'passed', text: 'The club is on the register of groups.' }, { parent: request });
mount('status', { state: 'failed', text: 'The bank details check failed. The account name does not match the club name.' },
  { parent: request });
mount('diff', { title: 'Changes since the first request', parts: [fill('diff-part', { title: 'Request', changes: [
  fill('diff-change', { label: 'Amount', change: 'changed', before: '380', after: '420' }),
  fill('diff-change', { label: 'Seed trays', change: 'changed', before: '25', after: '30' }),
] })] }, { parent: request });

mount('empty-state', { title: 'No escalations', text: 'No request waits for the board this week.' },
  { parent: document.getElementById('escalations') });

onAction(document.body, async (tool) => ({ ok: true, message: tool === 'grants.approve' ? 'The request is approved.' : 'The request is rejected.' }));
