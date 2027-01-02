// The browser checks of the update helper, with real service workers and two tabs.
// Each expected result comes from "The update helper" in docs/contracts/offline-queue.md.
export const UPDATE_PAGE = 'tests/browser/update/page.html';
const OUTSIDE_PAGE = 'tests/browser/data-grid.html';

export async function updateChecks(session, base, { evaluate, newPage, open, sleep }) {
  const steps = [];
  const check = (step, ok, detail) => steps.push({ page: UPDATE_PAGE, step, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const tab = async (path) => {
    const { sessionId, targetId } = await newPage(session);
    await session.send('Page.enable', {}, sessionId);
    await session.send('Runtime.enable', {}, sessionId);
    await open(session, sessionId, `${base}/${path}`);
    const run = (expression) => evaluate(session, sessionId, expression);
    // A reload removes the page for a moment, so a read can fail.
    const read = () => run('window.muUpdate?.read() ?? null').catch(() => null);
    const until = async (test) => {
      let value = await read();
      for (let i = 0; i < 100 && !(value && test(value)); i += 1) {
        await sleep(50);
        value = await read();
      }
      return value;
    };
    return { run, read, until, targetId };
  };
  const tabs = [];
  try {
    const first = await tab(UPDATE_PAGE);
    tabs.push(first);
    await first.until(() => true);
    await first.run("muUpdate.register('41')");
    let found = await first.until((value) => value.worker === '41');
    check('the first worker is no update', found?.worker === '41' && found.reports.length === 0, found);
    const second = await tab(UPDATE_PAGE);
    tabs.push(second);
    await second.until((value) => value.worker === '41');

    await first.run("muUpdate.register('42')");
    await first.until((value) => value.reports.length > 0);
    await second.until((value) => value.reports.length > 0);
    await sleep(300);
    const both = [await first.read(), await second.read()];
    check('a waiting worker gives one report with its version in each tab', both.every((value) => value.reports.join('|') === 'waiting,42,' && value.worker === '41' && value.loads === 1), both);

    const outside = await tab(OUTSIDE_PAGE);
    tabs.push(outside);
    const sent = await outside.run(`navigator.serviceWorker.getRegistration('/${UPDATE_PAGE}').then(({ waiting }) => { waiting.postMessage({ type: 'mugham-activate' }); return true; })`);
    await sleep(500);
    found = await first.read();
    check('the worker ignores the activation message from a page outside its scope', sent && found.worker === '41' && found.reports.length === 1, found);
    const moved = await outside.run(`(history.replaceState(null, '', '/${UPDATE_PAGE}'), navigator.serviceWorker.getRegistration()).then(({ waiting }) => { waiting.postMessage({ type: 'mugham-activate' }); return location.pathname; })`);
    await sleep(500);
    found = await first.read();
    check('a page outside the scope that only changes its URL in the history cannot activate the worker', moved === `/${UPDATE_PAGE}` && found.worker === '41' && found.reports.length === 1, found);

    await first.run('muUpdate.apply({ check: () => false })');
    found = await first.until((value) => value.results.length === 1);
    check('a check that says no changes nothing', found?.results[0]?.reason === 'check' && found.worker === '41' && found.loads === 1 && found.reports.at(-1) === 'refused,42,check', found);

    await first.run('muUpdate.send()');
    await first.until((value) => value.sending);
    await first.run('muUpdate.apply()');
    found = await first.until((value) => value.results.length === 2);
    check('an active try of a queue refuses the reload', found?.results[1]?.reason === 'active' && found.sending && found.worker === '41' && found.loads === 1, found);
    await first.run('muUpdate.end()');
    await first.until((value) => !value.sending);

    await first.run('muUpdate.apply({ check: () => true })');
    await first.until((value) => value.loads > 1);
    await sleep(500);
    found = await first.read();
    check('apply loads the page again one time with the new worker', found?.loads === 2 && found.worker === '42' && found.reports.length === 0, found);

    found = await second.until((value) => value.reports.length > 1);
    check('the second tab gets a report and does not load again', found?.reports.join('|') === 'waiting,42,|replaced,42,' && found.loads === 1 && found.worker === '42', found);
    await second.run('muUpdate.apply()');
    await second.until((value) => value.loads > 1);
    await sleep(300);
    found = await second.read();
    check('the second tab loads again after its own apply', found?.loads === 2 && found.worker === '42' && found.reports.length === 0, found);
  } finally {
    for (const { targetId } of tabs) await session.send('Target.closeTarget', { targetId }).catch(() => {});
  }
  return steps;
}
