#!/usr/bin/env node
// The browser check of surface.compose and of examples/screens/composed-answer.html (mohanraj00/mugham#315). Expected
// results come from docs/contracts/tree.md, "Compose". The first part runs the functions of compose-page.js on a blank
// page. The second part uses the example with real mouse and key events, at 1000 px and at 375 px.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { evaluate, newPage, open, pageRules, serve, sleep, startChrome } from '../../tools/browser_check.mjs';
import { waitFor } from './wait.js';

const BLANK = 'tests/browser/arrange.html';
const PAGE = 'examples/screens/composed-answer.html';
const CASES = JSON.parse(readFileSync(new URL('../../conformance/v1/compose/composes.json', import.meta.url), 'utf8'));
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);

// The state of a control of the example and the size of the page. find is the text of an expression.
const control = (find) => `(() => {
  const node = ${find};
  if (!node) return null;
  const box = node.getBoundingClientRect();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  let hit = document.elementFromPoint(x, y);
  while (hit?.shadowRoot?.elementFromPoint(x, y) && hit.shadowRoot.elementFromPoint(x, y) !== hit) hit = hit.shadowRoot.elementFromPoint(x, y);
  return { x, y, hit: hit === node || node.contains(hit), hover: node.matches(':hover'), focus: node.matches(':focus-visible'),
    outline: getComputedStyle(node).outlineStyle, inside: box.left >= 0 && box.right <= innerWidth && box.height >= 24,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth };
})()`;
const AREA = `document.querySelector('[data-mu-region="answer"]')`;
const SOURCES = `(() => { const node = document.querySelector('[data-mu-fixed="sources"]');
  return { text: node.textContent.trim().replace(/\\s+/g, ' '), visible: node.checkVisibility() && node.getBoundingClientRect().height > 0 }; })()`;

async function main() {
  const steps = [];
  const problems = [];
  const step = (name, ok, detail) => steps.push({ step: name, ok: Boolean(ok), detail: ok ? undefined : detail });
  const profile = mkdtempSync(join(tmpdir(), 'mugham-compose-'));
  let chrome;
  let server;
  try {
    server = await serve();
    const base = `http://127.0.0.1:${server.address().port}`;
    const started = await startChrome(profile);
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const run = (expression) => evaluate(session, sessionId, expression);
    const call = (name, argument = null) => run(`import('/tests/browser/compose-page.js').then((page) => page.${name}(${JSON.stringify(argument)}))`);
    await open(session, sessionId, `${base}/${BLANK}`, problems);

    const cases = await call('cases', { surface: CASES.surface, cases: CASES.cases });
    const wrong = cases.filter((item) => item.first || !equal(item.page, item.expected) || !equal(item.noPage, item.expected)
      || !item.fixed || !item.area || item.refused.length);
    step('each conformance case has the same codes with and with no page, and no tree changes the fixed region', cases.length >= 50 && !wrong.length, wrong);

    const capture = await call('capture');
    step('an area gives no replay record after page code changes the elements of its tree', !capture.errors.length && capture.changed.length === 8
      && capture.changed.every(([, none, errors]) => none && errors.length === 1 && errors[0].startsWith('content.root')), capture);
    step('an area with one component gives a record of the kind compose, and the fallback view gives none', !capture.leaf.errors.length
      && capture.fallback.length === 1 && capture.leaf.content?.kind === 'compose' && capture.leaf.content.area === 'answer'
      && capture.leaf.content.root.component === 'card' && !Object.hasOwn(capture.leaf.content.root, 'children'), capture);

    const replay = await call('replayTree');
    const at = 'content.root.children[0].children[0]';
    step('a source in a closed tab that is not open gives no record', !replay.errors.length && replay.closed.record === null
      && equal(replay.closed.errors, [`${at}: the first page of the source payments is not open`]), replay.closed);
    step('the record has the tree and the source of the closed tab, and no action', !replay.taken.errors.length && replay.taken.content.kind === 'compose'
      && equal(replay.taken.at, [at]) && !JSON.stringify(replay.taken.content).includes('loans.')
      && !JSON.stringify(replay.taken.content).includes('pay-now'), replay.taken);
    const { full, leaf, layout, form, theme, notice } = replay;
    step('the replay starts with the start tab, and a person can change the tab', full.state === 'full' && !full.errors.length && full.selected === 'two'
      && full.after === 'one' && full.visible && full.words.includes('The record has 2 of 3 rows.'), full);
    const inOrder = (text, ...words) => words.reduce((from, word) => (from < 0 ? -1 : text.indexOf(word, from)), 0) >= 0;
    step('only a leaf that is not available shows as text in its tab', leaf.state === 'partial' && leaf.selected === 'two' && leaf.after === 'one' && leaf.tables === 0
      && leaf.words.includes('The component table 9.0.0 is not available.') && inOrder(leaf.words, 'First view', 'Second view', 'table 9.0.0', '2026-12-01', 'The record has 2 of 3 rows.'), leaf);
    step('tabs that are not available show each label and each child as text, in the order of the tree', layout.state === 'partial' && layout.selected === undefined
      && layout.tables === 0 && inOrder(layout.words, 'The component tabs 9.0.0 is not available.', 'tabs 9.0.0', 'First view', 'table ', '2026-12-01', '2026-12-02',
        'The record has 2 of 3 rows.', 'Second view', 'card ', 'In the second view'), layout);
    step('tabs of an unknown form show their stored data, then each child', form.state === 'partial'
      && inOrder(form.words, 'tabs 9.0.0', 'A later form', '2026-12-01', 'In the second view'), form);
    step('a different theme shows each node as text', theme.state === 'partial' && theme.selected === undefined && theme.tables === 0
      && inOrder(theme.words, 'The theme slate is not available.', 'stack ', 'tabs ', 'First view', '2026-12-01', 'Second view', 'In the second view', 'action-button '), theme);
    step('a record with a tree that is not valid shows only a notice', notice.state === 'refused' && notice.elements === 1
      && notice.words === 'The replay did not show because the record did not match the rules of the replay.', notice);
    step('each action, confirm step, follow-up, upload and form of the tree is not active', full.controls[0] >= 6 && full.controls[1].length === 0
      && equal(full.followUps, [['Ask', true]]) && full.confirm === 0, [full.controls, full.followUps, full.confirm]);
    step('a replay of a tree calls no fetch and sends no event', replay.fetches === 0 && replay.sent.length === 0, [replay.fetches, replay.sent]);

    const kept = await call('identity');
    step('a node keeps its element at the same path, and an action also at a different path', !kept.errors.length && kept.collapsed === 'collapsed'
      && kept.same && kept.done === 'done' && kept.sent === 1 && equal(kept.moved, { layout: true, card: true, action: true }) && kept.path
      && equal(kept.slots, ['one', 'two']) && kept.selected && kept.renamed && kept.returned && kept.order === 'mu-stack', kept);

    const bound = await call('boundValues');
    step('a bound field keeps its node by name, and a new surface with a new value makes new nodes', !bound.errors.length && bound.kept && bound.fresh
      && equal(bound.older, [['late-result', '(compose): a newer surface replaces this surface, so it cannot compose an area']]) && bound.value === '75.00', bound);
    step('a layout label shows as marked model text only in a surface with bound values', bound.caption === 'Model text Answer'
      && bound.name === 'Answer' && bound.plain, bound);
    step('one mark before the tab list says that the tab labels are model text, and a tab label takes no bound value',
      equal(bound.tabs, { marks: ['Model text'], before: true }) && bound.plainTabs && equal(bound.bindLabel, ['type-mismatch']), bound);

    const state = await call('pageState');
    const gone = ['(compose): the fixed region sources is not in its place'];
    step('a busy action, a moved element and an operation of the page refuse the tree', !state.first.length && state.pending === 'pending'
      && equal(state.busy, [['(compose)', 'page-state', '(compose): the area has a pending action or an open confirm step, and the tree does not keep it']])
      && state.busyStays && !state.busyKept.length && state.busyMoved && equal(state.fixedGone, gone) && equal(state.fixedInside, gone)
      && state.fixedStays && !state.back.length && equal(state.areaMoved, ['(compose): the area answer is not below the root of this surface'])
      && equal(state.outside, [['root.children[1].action', 'duplicate-value']]) && state.fallback === 'Fallback', state);
    const breaks = [['page-state', '(compose): the tree moves a pending action or an open confirm step']];
    step('a tree that moves a busy action to a new place is refused', equal(state.busyBreaks, [breaks, breaks, breaks]) && state.busyInPlace
      && state.confirm === 'confirm' && state.orderStays && state.orderKept && equal(state.orders, [[], ['page-state'], []]), state);
    const binds = await call('bindings');
    const refusedWith = (item, path, code) => item.kept && equal(item.errors, [[path, code]]);
    const shows = (item) => !item.errors.length && item.states.length === 3 && !item.states.includes('refused');
    step('a source that the page did not bind refuses the full tree, and the same tree shows after the bind',
      refusedWith(binds.unbound, 'root.children[1].data.source', 'page-state') && shows(binds.bound), binds);
    step('a bound source with no such column refuses the full tree and gets no fetch',
      refusedWith(binds.column, 'root.children[1].data.source.columns[1]', 'page-state') && binds.calls === 0, binds);
    step('rows of an earlier session refuse the full tree until the page binds new rows',
      refusedWith(binds.earlier, 'root.children[1].data.source', 'page-state') && shows(binds.now), binds);
    step('a filter or a series that does not agree with the type of a bound column refuses the full tree',
      refusedWith(binds.contains, 'root.children[1].data.source.view.filter.contains', 'not-allowed-value')
      && refusedWith(binds.series, 'root.children[1].data.source.columns[1]', 'not-allowed-value') && shows(binds.number), binds);
    step('a follow-up that the page did not bind refuses the full tree, and the same tree shows after the bind',
      refusedWith(binds.noFollowUp, 'root.children[1].data.follow_up.followUp', 'not-allowed-value') && shows(binds.followUp), binds);

    step('the page elements of a surface that are not valid cause a TypeError', state.noArea === 'TypeError: surface: the area answer must have exactly one element'
      && state.noFixed === 'TypeError: surface: the fixed region sources must have exactly one element' && state.twoFixed === state.noFixed
      && state.fixedInArea === 'TypeError: surface: answer holds the fixed region sources'
      && state.areaInFixed === 'TypeError: surface: the fixed region sources holds answer'
      && state.areaInArea === 'TypeError: surface: the region answer holds the region other', state);

    const late = await call('sessions');
    step('a late tree of an old session does not show', equal(late.missing, [['late-result', '(compose): the tree does not belong to the current session']])
      && !late.own.length && late.shown === 'mu-stack' && late.cleared === 'Fallback' && equal(late.late, ['late-result']) && late.stays === 'Fallback'
      && !late.next.length && equal(late.ended, ['late-result']) && late.end === 'Fallback' && equal(late.kinds, ['compose', 'compose', 'compose'])
      && late.fixed === 'SourcesLedger', late);

    const key = async (name, code) => {
      for (const type of ['rawKeyDown', 'keyUp']) await session.send('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: code }, sessionId);
    };
    const ask = async (index) => {
      await run(`document.querySelectorAll('#questions button')[${index}].click()`);
      return run(`document.getElementById('result').textContent`);
    };
    const usable = async (name, find, width) => {
      await run(`${find}.scrollIntoView({ block: 'center' })`);
      const at = await run(control(find));
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId);
      const hovered = await waitFor(() => run(control(find)), (value) => value.hover);
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
      await run(`${find}.focus({ focusVisible: true })`);
      const focused = await run(control(find));
      step(`${name} is usable on hover and on focus at ${width} px`, [at, hovered, focused].every((value) => value.inside && !value.overflow)
        && hovered.hover && hovered.hit && focused.focus && focused.outline !== 'none', { at, hovered, focused });
    };
    for (const width of [1000, 375]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
      await open(session, sessionId, `${base}/${PAGE}`, problems);
      const look = await call('replayLook');
      const far = look.live.filter((item, index) => item[0] !== look.stored[index]?.[0]
        || item.slice(1).some((value, part) => Math.abs(value - look.stored[index][part + 1]) > 1));
      step(`the replay has the layout and the marks of the live tree at ${width} px`, !look.errors.length && look.state === 'full' && !look.overflow
        && look.live.length === look.stored.length && look.live.length >= 10 && !far.length && equal(look.liveMarks, look.storedMarks)
        && equal(look.storedMarks, ['Model text Answer', 'Model text Cards', 'Model text Row', 'Model text']), look);

      const sources = await run(SOURCES);
      const refused = await ask(2);
      step(`a refused tree before the first valid tree leaves the fallback view and the sources at ${width} px`, refused.startsWith('The tree is refused. root.children[0]')
        && (await run(`${AREA}.textContent.trim()`)).startsWith('Select a question.') && sources.visible && equal(await run(SOURCES), sources), refused);

      step(`the balance shows at ${width} px`, await ask(0) === 'The answer is ready.' && equal(await run(`[...${AREA}.querySelectorAll('*')].map((node) => node.localName)`),
        ['mu-stack', 'mu-grid', 'mu-card', 'mu-card', 'mu-action-button']), await run(`${AREA}.innerHTML`));
      await usable('Open source', `${AREA}.querySelector('mu-card').shadowRoot.querySelector('[part="bound"] [part="open"]')`, width);
      await usable('the action button', `${AREA}.querySelector('mu-action-button').shadowRoot.querySelector('button')`, width);
      steps.push(...await pageRules(session, sessionId, PAGE));

      const views = await ask(1);
      const tabs = `${AREA}.querySelector('mu-tabs')`;
      const rows = await waitFor(() => run(`${tabs}.querySelector('mu-table').shadowRoot.querySelectorAll('tbody tr').length`), (count) => count === 4);
      step(`the tabs show the table and the chart of one source at ${width} px`, views === 'The answer is ready.' && rows === 4
        && await run(`${tabs}.querySelector('mu-table').checkVisibility() && !${tabs}.querySelector('mu-chart').checkVisibility()`), { views, rows });
      await usable('the first tab', `${tabs}.shadowRoot.querySelector('[role="tab"]')`, width);
      await key('ArrowRight', 39);
      const moved = await run(`({ selected: ${tabs}.selected, focus: ${tabs}.shadowRoot.activeElement?.textContent,
        chart: ${tabs}.querySelector('mu-chart').checkVisibility(), table: ${tabs}.querySelector('mu-table').checkVisibility(), state: ${tabs}.querySelector('mu-chart').dataset.state })`);
      step(`the arrow key selects the next tab at ${width} px`, moved.selected === 'chart' && moved.focus === 'Chart' && moved.chart && !moved.table
        && moved.state === 'default', moved);
      const before = await run(`(window.composedTabs = ${tabs}, true)`);
      const again = await ask(2);
      step(`a refused tree leaves the last valid tree and the sources at ${width} px`, before && again.startsWith('The tree is refused.')
        && await run(`composedTabs === ${tabs} && composedTabs.selected === 'chart'`) && equal(await run(SOURCES), sources), again);
      steps.push(...await pageRules(session, sessionId, PAGE));
    }
    await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' },
      { name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
    await open(session, sessionId, `${base}/${PAGE}`, problems);
    await ask(1);
    const forced = await run(`(() => {
      const root = ${AREA}.querySelector('mu-tabs').shadowRoot;
      const mark = getComputedStyle(root.querySelector('[part="model-mark"]'));
      const tab = getComputedStyle(root.querySelector('[role="tab"]'));
      return { active: matchMedia('(forced-colors: active)').matches, mark: mark.borderTopStyle, tab: tab.borderTopStyle,
        transition: parseFloat(tab.transitionDuration) || 0 };
    })()`);
    step('the mark and the tabs keep their borders in forced colors, with no motion', forced.active && forced.mark === 'dashed'
      && forced.tab === 'solid' && forced.transition === 0, forced);
    for (const problem of problems) step('no page error', false, problem);
  } catch (error) {
    steps.push({ step: 'the check ran to the end', ok: false, detail: String(error.stack || error) });
  } finally {
    if (chrome) chrome.kill();
    if (server) server.close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  const report = { passed: steps.length > 0 && steps.every((item) => item.ok), steps };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
}

main();
