// The steps of the phone offline check (issue 205). Each step must fail for its defect: a page that the service
// worker does not control, an offline reload from the network, a queued action that goes to the API two times,
// a horizontal scroll at 375 px, a small touch target, and a slow run.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phoneSteps } from './browser/phone-queue.mjs';

const tools = (ladder) => ({ Ladder: ladder, Drill: { status: 'Reserved', state: 'default', wait: '', text: '', exits: [] } });
const page = (online, ladder, rows, summary) => ({ ready: 'ready', worker: 'ready', controlled: true, online, heading: 'Tool library',
  source: online ? 'Ready' : 'Stale', tools: tools(ladder), summary, rows });
const layout = (targets) => ({ width: 375, clientWidth: 375, scrollWidth: 375, scrolled: 0, scale: 2, coarse: true, touch: 5, targets });
const cancel = (where) => ({ where, name: 'Cancel', width: 73, height: 44 });

function good() {
  const request = { id: 'R-1', key: 'K-1', tool_id: 'T-01' };
  return {
    device: layout([]),
    online: page(true, { status: 'Free', state: 'default', wait: '', text: '', exits: [] }, [], 'No pending actions.'),
    reload: { document: { url: 'http://127.0.0.1/examples/cards/queue.html', fromServiceWorker: true },
      state: page(false, { status: 'Free', state: 'default', wait: '', text: '', exits: [] }, [], 'No pending actions.') },
    pending: page(false, { status: 'Free', state: 'pending', wait: 'queued', text: 'Pending: Waiting for a connection.', exits: ['Cancel'] },
      ['Reserve Ladder|Pending: Waiting for a connection.|Cancel'], '1 pending.'),
    offlineLog: { requests: [], applied: [] },
    done: page(true, { status: 'Reserved', state: 'done', wait: '', text: 'Done: The tool T-01 is reserved.', exits: [] }, [], 'No pending actions.'),
    log: { requests: [request], applied: ['K-1'] },
    layouts: [layout([cancel('queue view'), cancel('card')]), layout([])],
    errors: [],
    ms: 2000,
  };
}

const failed = (found) => phoneSteps(found).filter((step) => !step.ok).map((step) => step.step);

test('the facts of a good run pass each step', () => {
  assert.deepEqual(failed(good()), []);
});

test('a page that the service worker does not control fails', () => {
  const found = good();
  found.online.controlled = false;
  assert.deepEqual(failed(found), ['online: the service worker controls the page']);
});

test('an offline reload that does not come from the service worker fails', () => {
  const found = good();
  found.reload.document.fromServiceWorker = false;
  assert.deepEqual(failed(found), ['offline reload: the page loads from the service worker']);
});

test('a queued action that goes to the API two times fails', () => {
  const found = good();
  found.log.requests.push({ id: 'R-2', key: 'K-1', tool_id: 'T-01' });
  assert.deepEqual(failed(found), ['reconnect: the queued action goes to the API one time']);
});

test('an offline action that shows as done or that goes to the API fails', () => {
  const found = good();
  found.pending.tools.Ladder.text = 'Done: The tool T-01 is reserved.';
  found.offlineLog.requests.push({ id: 'R-1', key: 'K-1', tool_id: 'T-01' });
  assert.deepEqual(failed(found), ['offline tap: the action shows as pending with a cancel, never as done', 'offline tap: the API got no request']);
});

test('a horizontal scroll at 375 px fails', () => {
  const found = good();
  found.layouts[1].scrollWidth = 420;
  assert.deepEqual(failed(found), ['at 375 px, the page has no horizontal scroll']);
  found.layouts[1].scrollWidth = 375;
  found.layouts[0].scrolled = 45;
  assert.deepEqual(failed(found), ['at 375 px, the page has no horizontal scroll']);
});

test('a small control of the queue view, or no control, fails', () => {
  const found = good();
  found.layouts[0].targets[0].height = 32;
  assert.deepEqual(failed(found), ['each control of the queue view has a touch target of 44 by 44 CSS px or more']);
  found.layouts = [layout([]), layout([])];
  assert.deepEqual(failed(found), ['each control of the queue view has a touch target of 44 by 44 CSS px or more']);
});

test('a page with no mobile emulation fails', () => {
  const found = good();
  found.device.coarse = false;
  assert.deepEqual(failed(found), ['the page runs at 375 CSS px with touch, a coarse pointer and a device scale factor of 2']);
});

test('a run of more than 60 s fails', () => {
  const found = good();
  found.ms = 60001;
  assert.deepEqual(failed(found), ['the check runs in 60 s or less']);
});
