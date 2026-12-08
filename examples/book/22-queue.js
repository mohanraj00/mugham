import { mount, queueActions } from '../../src/kit.js';
import { memoryStore, openQueue, queueFill } from '../../src/offline/queue.js';

const minute = 60_000;

export function makeLoanQueue(root) {
  const store = memoryStore();
  const receipts = new Map();
  const pending = document.getElementById('pending-actions');
  const connection = document.getElementById('connection-state');
  const label = 'Renew River maps';
  mount('action-button', { label }, {
    parent: document.getElementById('queued-renewal'),
    action: { tool: 'loan.renew', label, arguments: { loan_id: 'L-3' } },
  });

  let online = false;
  let time = Date.parse('2026-05-01T10:00:00Z');
  let activePrincipal;
  let queue;
  let stopWatching;

  function send(request, { principal }) {
    if (principal !== activePrincipal) throw new Error('The reader has changed.');
    if (request.tool !== 'loan.renew' || request.arguments.loan_id !== 'L-3') {
      return { ok: false, message: 'This fixture cannot renew that loan.' };
    }
    const key = JSON.stringify([principal, request.key]);
    if (!receipts.has(key)) {
      receipts.set(key, { ok: true, message: 'Return River maps by 2026-05-26.', reference: 'R-3' });
    }
    return receipts.get(key);
  }

  async function openFor(principal) {
    stopWatching?.();
    queue?.close();
    activePrincipal = principal;
    queue = await openQueue({
      principal, store, send, online: () => online, now: () => time,
      maxAge: 15 * minute, retention: 24 * 60 * minute,
    });
    queueActions(root, queue);
    stopWatching = queue.watch((entries) => { pending.fill = queueFill('Pending renewals', entries); });
    pending.fill = queueFill('Pending renewals', queue.entries);
  }

  document.getElementById('go-online').addEventListener('click', () => {
    online = true;
    connection.textContent = 'Connected fixture';
    return queue.flush();
  });
  document.getElementById('age-queue').addEventListener('click', () => {
    time += 60 * minute;
    return queue.flush();
  });

  return { openFor, store };
}
