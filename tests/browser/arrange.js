// The flow of the arrange example: two questions give two arrangements of the answer region, a fill that is not
// valid leaves the region as it was, and the bound action of an item sends its request (docs/contracts/tree.md).
// The last two checks use a second region below the page: an item that its element refuses, and an action that
// keeps its node while it is pending or done.
import { waitFor } from './wait.js';

export const ARRANGE_PAGE = 'examples/screens/arranged-answers.html';

function readRegion() {
  const region = document.querySelector('[data-mu-region="answer"]');
  return {
    items: [...region.children].map((node) => node.localName),
    states: [...region.children].map((node) => node.dataset.state ?? null),
    status: document.getElementById('result').textContent,
    form: region.querySelector('mu-editable-form')?.dataset.state ?? null,
  };
}

// An item that passes the arrange check, but its element refuses it: the title of the form is not the title of
// the binding. The region keeps its content, with no change on the page and no refusal event.
async function lateRefusal() {
  const { fill, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const root = document.createElement('div');
  root.innerHTML = '<section aria-label="Late check" data-mu-region="late"><p>Earlier content</p></section>';
  document.body.append(root);
  const region = root.firstElementChild;
  const before = region.innerHTML;
  const changes = [];
  const observer = new MutationObserver((records) => changes.push(...records.map((record) => record.type)));
  observer.observe(region, { childList: true, subtree: true, attributes: true });
  let refusals = 0;
  const count = () => { refusals += 1; };
  document.addEventListener('mu-refused', count);
  const late = surface(root, {
    regions: [{ name: 'late', allow: ['card', 'editable-form'], max: 2 }],
    actions: { renew: { tool: 'loans.renew', label: 'Renew', title: 'Renew the due loans', editable: { note: 'Note' } } },
    actor: { type: 'agent', id: 'desk-helper' },
  });
  const errors = late.arrange({ arrange: 'late', items: [
    fill('card', { title: 'Loans due this week' }),
    { ...fill('editable-form', { title: 'Renew every loan', submit_label: 'Renew',
      fields: [fill('field', { name: 'note', label: 'Note', value: '' })] }), action: 'renew' },
  ] });
  await new Promise((done) => setTimeout(done, 50));
  observer.disconnect();
  document.removeEventListener('mu-refused', count);
  root.remove();
  return { errors, same: region.innerHTML === before, changes, refusals };
}

// A pending action keeps its node when the same item comes again, and the region refuses a fill that drops it.
// A done action also keeps its node, so a second press cannot send the same action with a new key.
async function keptAction() {
  const { fill, onAction, surface } = await import(new URL('../../src/kit.js', location.href).href);
  const root = document.createElement('div');
  root.innerHTML = '<section aria-label="Kept action" data-mu-region="work"><p>Earlier content</p></section>';
  document.body.append(root);
  const region = root.firstElementChild;
  const keys = [];
  let release = null;
  onAction(root, (tool, args, id, request) => {
    keys.push(request.key);
    return new Promise((done) => { release = () => done({ ok: true, id }); });
  });
  const work = surface(root, {
    regions: [{ name: 'work', allow: ['card', 'editable-form'], max: 2 }],
    actions: { renew: { tool: 'loans.renew', label: 'Renew', title: 'Renew the due loans', editable: { note: 'Note' } } },
    actor: { type: 'agent', id: 'desk-helper' },
  });
  const form = { ...fill('editable-form', { title: 'Renew the due loans', submit_label: 'Renew',
    fields: [fill('field', { name: 'note', label: 'Note', value: 'Due this week' })] }), action: 'renew' };
  const wait = async (test) => {
    for (let i = 0; i < 100 && !test(); i += 1) await new Promise((done) => setTimeout(done, 20));
  };
  work.arrange({ arrange: 'work', items: [form] });
  const first = region.firstElementChild;
  first.shadowRoot.querySelector('button[type="submit"]').click();
  await wait(() => first.dataset.state === 'pending');
  const pending = first.dataset.state;
  const again = work.arrange({ arrange: 'work', items: [form] });
  const keptPending = region.firstElementChild === first;
  const dropped = work.arrange({ arrange: 'work', items: [fill('card', { title: 'Loans due this week' })] });
  const stayed = region.firstElementChild === first;
  release();
  await wait(() => first.dataset.state === 'done');
  const done = first.dataset.state;
  const afterDone = work.arrange({ arrange: 'work', items: [fill('card', { title: 'Due loans' }), form] });
  const keptDone = region.children[1] === first && first.dataset.state === 'done';
  first.shadowRoot.querySelector('button[type="submit"]').click();
  await new Promise((resolve) => setTimeout(resolve, 50));
  root.remove();
  return { pending, again, keptPending, dropped, stayed, done, afterDone, keptDone, sent: keys.length };
}

export async function arrangeExampleChecks(session, sessionId, base, { evaluate, open, key, pageRules }, problems) {
  const steps = [];
  const page = (code) => evaluate(session, sessionId, code);
  const read = () => page(`(${readRegion})()`);
  const ask = async (text) => {
    await page(`[...document.querySelectorAll('#questions button')].find((node) => node.textContent === ${JSON.stringify(text)}).focus()`);
    await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  };
  await open(session, sessionId, `${base}/${ARRANGE_PAGE}`, problems);
  const start = await read();
  steps.push({ page: ARRANGE_PAGE, step: 'show the default content of the page before the first fill',
    ok: JSON.stringify(start.items) === '["p"]', detail: JSON.stringify(start) });

  await ask('Send a fill that is not valid');
  const first = await waitFor(read, (value) => value.status.startsWith('The answer was refused'));
  steps.push({ page: ARRANGE_PAGE, step: 'a fill that is not valid before the first valid fill keeps the default content',
    ok: JSON.stringify(first.items) === '["p"]', detail: JSON.stringify(first) });

  await ask('Which loans are due this week?');
  const loans = await waitFor(read, (value) => value.items.length === 3);
  steps.push({ page: ARRANGE_PAGE, step: 'the loans question gives a card, a table and the bound form',
    ok: JSON.stringify(loans.items) === '["mu-card","mu-table","mu-editable-form"]'
      && !loans.states.includes('refused') && loans.status === 'The answer shows 3 items.', detail: JSON.stringify(loans) });

  await ask('Send a fill that is not valid');
  const refused = await waitFor(read, (value) => value.status.startsWith('The answer was refused')
    && value.status.includes('badge'));
  steps.push({ page: ARRANGE_PAGE, step: 'a fill that is not valid leaves the earlier arrangement',
    ok: JSON.stringify(refused.items) === JSON.stringify(loans.items)
      && refused.status.includes('items[1].component: the region answer does not permit badge'),
    detail: JSON.stringify(refused) });

  await page(`document.querySelector('mu-editable-form').shadowRoot.querySelector('button[type="submit"]').focus()`);
  await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  const done = await waitFor(read, (value) => value.form === 'done');
  steps.push({ page: ARRANGE_PAGE, step: 'the bound action of an item gets its receipt',
    ok: done.form === 'done', detail: JSON.stringify(done) });

  await ask('How do I renew a loan?');
  const renew = await waitFor(read, (value) => value.items.length === 1);
  steps.push({ page: ARRANGE_PAGE, step: 'the renew question gives one card in place of the earlier items',
    ok: JSON.stringify(renew.items) === '["mu-card"]' && renew.status === 'The answer shows 1 item.',
    detail: JSON.stringify(renew) });

  const late = await page(`(${lateRefusal})()`);
  steps.push({ page: ARRANGE_PAGE, step: 'an item that its element refuses after the check leaves the region with no change',
    ok: JSON.stringify(late.errors) === JSON.stringify(['items[1].data.title: the title is not the title of the application'])
      && late.same && late.changes.length === 0 && late.refusals === 0, detail: JSON.stringify(late) });

  const kept = await page(`(${keptAction})()`);
  steps.push({ page: ARRANGE_PAGE, step: 'a pending or done action keeps its node, and a fill cannot drop a pending action',
    ok: kept.pending === 'pending' && kept.again.length === 0 && kept.keptPending
      && kept.dropped.length === 1 && kept.dropped[0].startsWith('(arrange): the region has a pending action') && kept.stayed
      && kept.done === 'done' && kept.afterDone.length === 0 && kept.keptDone && kept.sent === 1,
    detail: JSON.stringify(kept) });
  steps.push(...await pageRules(session, sessionId, ARRANGE_PAGE));
  return steps;
}
