// The flow of the arrange example: two questions give two arrangements of the answer region, a fill that is not
// valid leaves the region as it was, and the bound action of an item sends its request (docs/contracts/tree.md).
import { waitFor } from './wait.js';

export const ARRANGE_PAGE = 'examples/screens/arranged-answers.html';

function readRegion() {
  const region = document.querySelector('[data-mu-region="answer"]');
  return {
    items: [...region.children].map((node) => node.localName),
    states: [...region.children].map((node) => node.dataset.state ?? null),
    status: document.getElementById('result').textContent,
    button: region.querySelector('mu-action-button')?.shadowRoot?.textContent ?? '',
  };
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
  steps.push({ page: ARRANGE_PAGE, step: 'the loans question gives a card, a table and the bound action',
    ok: JSON.stringify(loans.items) === '["mu-card","mu-table","mu-action-button"]'
      && !loans.states.includes('refused') && loans.status === 'The answer shows 3 items.', detail: JSON.stringify(loans) });

  await ask('Send a fill that is not valid');
  const refused = await waitFor(read, (value) => value.status.startsWith('The answer was refused'));
  steps.push({ page: ARRANGE_PAGE, step: 'a fill that is not valid leaves the earlier arrangement',
    ok: JSON.stringify(refused.items) === JSON.stringify(loans.items)
      && refused.status.includes('items[1].component: the region answer does not permit badge'),
    detail: JSON.stringify(refused) });

  await page(`document.querySelector('mu-action-button').shadowRoot.querySelector('button').focus()`);
  await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  const done = await waitFor(read, (value) => value.button.includes('Done'));
  steps.push({ page: ARRANGE_PAGE, step: 'the bound action of an item gets its receipt',
    ok: done.button.includes('Done'), detail: JSON.stringify(done) });

  await ask('How do I renew a loan?');
  const renew = await waitFor(read, (value) => value.items.length === 1);
  steps.push({ page: ARRANGE_PAGE, step: 'the renew question gives one steps item in place of the earlier items',
    ok: JSON.stringify(renew.items) === '["mu-steps"]' && renew.status === 'The answer shows 1 item.',
    detail: JSON.stringify(renew) });
  steps.push(...await pageRules(session, sessionId, ARRANGE_PAGE));
  return steps;
}
