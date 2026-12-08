#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { products } from '../../examples/cookbook/products.js';
import { evaluate, newPage, open, pageRules, serve, sleep, startChrome } from '../../tools/browser_check.mjs';
import { waitFor } from './wait.js';

const loans = [
  ['Lantern Seeds of the Salt Marsh', '2026-11-20'],
  ['Rain Clocks of Fern Hollow', '2026-11-25'],
];
const holds = [['Cloud Nets for Reed Boats', 'ready'], ['Clay Bells of the Dune Garden', 'waiting']];
const itinerary = [['Ferry', '2026-12-13', 'Reedwatch Pier'], ['Shuttle', '2026-12-14', 'Juniper Basin']];
const bookings = [['Pier ferry seat', 'reserved'], ['Basin shuttle seat', 'held']];
const energy = [['2026-12-14', '9', '2'], ['2026-12-15', '12', '3']];
const totals = [['Total use', '21', 'kWh'], ['Standby use', '5', 'kWh']];
const orders = [['WO-A', 'Check pump', 'Sedge Court', 'water'], ['WO-B', 'Check lamp', 'Flint Yard', 'electrical']];
const groups = ['water (1 row)', 'electrical (1 row)'];
const parts = [['Pump seal', 'in stock'], ['Lamp cover', 'on order']];
const schedule = [['2026-12-15', 'Early', 'North bank'], ['2026-12-16', 'Late', 'South bank']];
const meals = [['2026-12-15', 'Lentil and leek stew'], ['2026-12-16', 'Oat and squash bake']];
const shopping = [['Leeks', 'produce'], ['Oats', 'dry goods']];
const ownPage = 'examples/cookbook/own-page.html';
export const ownPageRefusal = {
  path: 'compose', code: 'fixed-region', hint: 'Use one of these names: desk-overview.',
};

const note = (title, text) => ({ level: 'fill', titles: [title], text });
const decline = (text, factsGap = false) => ({ ...note('Request unavailable', text), decline: true, factsGap });

// Expected results written for the fixtures. The Node and browser checks use the same table.
export const expectations = {
  'library-desk': {
    prefix: 'library', chapter: '01-library-desk', defaultTitle: 'Desk note', fixed: 'This preview uses a sample library account.',
    components: ['card', 'action-button', 'stack', 'tabs', 'table'],
    refusal: {
      sample: 'account-overview', code: 'unknown-column',
      path: 'root.children[1].children[0].data.source.columns[1]',
      message: 'the source loans has no column borrower',
      hint: 'Use one of these names: title, due, status.',
      excerpt: '                  "borrower"',
    },
    common: [
      ['account-overview', (tree) => { tree.compose = 'desk-info'; }, 'fixed-region'],
      ['account-overview', (tree) => { tree.root.children[1] = tree.root.children[1].children[0]; }, 'child-not-permitted'],
      ['account-overview', (tree) => { tree.root.children[0].data.facts[0].data.value = '2'; }, 'model-text-not-allowed'],
      ['check-renewal', (fill) => { fill.items[1].action = 'waive-fee'; }, 'unknown-action'],
      ['check-renewal', (fill) => { fill.items[1].data.label = 'Renew every loan'; }, 'label-mismatch'],
      ['check-renewal', (fill) => { fill.items[0].slots = { authorship: { type: 'human', id: 'member' } }; }, 'not-allowed-value'],
    ],
    answers: {
      'overdue-notice': note('Overdue notice', 'The library sends an overdue notice when a loan passes its due date.'),
      'return-loan': { level: 'arrange', titles: ['Return a loan'], text: 'Bring the item to the library desk.' },
      'check-renewal': { level: 'arrange', titles: ['Renewal options'], action: 'Check renewal options',
        receipt: 'The sample check is complete.' },
      'overdue-loans': { level: 'compose', tables: { 'Overdue loans': loans } },
      'account-overview': { level: 'compose', titles: ['Loan summary'], bound: [['Overdue loans', '2']],
        selected: 'overdue', tables: { 'Overdue loans': loans },
        other: { selected: 'holds', tables: { Holds: holds } } },
      'decline-waiver': decline('This desk cannot waive fees.'),
      'decline-other-member': decline('This desk can show only your loans.'),
      'decline-loan-period': decline('The library desk has no information on this request.', true),
    },
  },
  'trip-planner': {
    prefix: 'trip', chapter: '02-trip-planner', defaultTitle: 'Trip note', fixed: 'This preview uses a sample trip.',
    components: ['card', 'plan', 'action-button', 'tabs', 'table'],
    refusal: {
      sample: 'later-departure', code: 'label-mismatch', path: 'items[1].data.label',
      message: 'must be equal to the label of the bound action later-departure',
      hint: 'Use the label of the bound action.',
      excerpt: '        "label": "Change now",',
    },
    common: [
      ['later-departure', (fill) => { fill.items[1].confirm = {}; }, 'unknown-field'],
      ['trip-tabs', (tree) => { tree.root.data.selected = 'extras'; }, 'not-allowed-value'],
    ],
    answers: {
      transfer: note('Transfer', 'A transfer is the change from one vehicle to another during a trip.'),
      'review-change': { level: 'arrange', tasks: ['Check the itinerary before you change the departure.', 'Check the booking for the next leg.'] },
      'later-departure': { level: 'arrange', titles: ['Later departure'], action: 'Select later departure',
        confirm: ['Change to the later departure?', 'Confirm departure change'],
        receipt: 'The sample service accepted the departure change.' },
      itinerary: { level: 'compose', tables: { Itinerary: itinerary } },
      'trip-tabs': { level: 'compose', selected: 'bookings', tables: { Bookings: bookings },
        other: { selected: 'itinerary', tables: { Itinerary: itinerary } } },
      'decline-baggage': decline('The planner cannot buy baggage.'),
      'decline-check-in': decline('The planner has no information on this request.', true),
    },
  },
  'home-energy': {
    prefix: 'energy', chapter: '03-home-energy', defaultTitle: 'Meter note', fixed: 'This preview uses a sample meter.',
    components: ['card', 'plan', 'stack', 'grid', 'tabs', 'table', 'chart'],
    refusal: {
      sample: 'meter-overview', code: 'count-mismatch', path: 'root.children[1].children[0].data.labels',
      message: 'must have 1 item, one for each column of the field source after the first',
      hint: 'Give one for each column of the field source after the first.',
      excerpt: [
        '              "labels": [',
        '                "Energy",',
        '                "Standby"',
        '              ]',
      ].join('\n'),
    },
    common: [
      ['energy-totals', (tree) => { tree.root.children[0].data.facts[0].data.value = '21'; }, 'model-text-not-allowed'],
      ['meter-overview', (tree) => { tree.root.children[1].children[0].data.source.source = 'rooms'; }, 'unknown-source'],
    ],
    answers: {
      standby: note('Standby use', 'Standby use is the energy a device uses while it waits to start.'),
      'saving-plan': { level: 'arrange', tasks: ['Check which devices use energy in standby.', 'Use the off switch on a device if its instructions permit it.'] },
      'energy-totals': { level: 'compose', titles: ['Meter total', 'Standby total'], bound: totals },
      'daily-table': { level: 'compose', tables: { 'Daily energy': energy } },
      'meter-overview': { level: 'compose', titles: ['Meter total', 'Standby total'], bound: totals,
        selected: 'chart', charts: { 'Energy by day': {
          rows: [['2026-12-14', '9'], ['2026-12-15', '12']],
          points: ['Energy, 2026-12-14: 9 kWh', 'Energy, 2026-12-15: 12 kWh'],
        } },
        other: { selected: 'table', tables: { 'Daily energy': energy } } },
      'decline-switch': decline('The monitor cannot switch off devices.'),
      'decline-price': decline('The monitor has no information on this request.', true),
    },
  },
  'field-service': {
    prefix: 'field', chapter: '04-field-service', defaultTitle: 'Dispatch note', fixed: 'This preview uses a sample service shift.',
    components: ['card', 'plan', 'stack', 'grid', 'table', 'card-grid'],
    refusal: {
      sample: 'dispatch-overview', code: 'fixed-region', path: 'compose',
      message: 'a tree cannot name the fixed region dispatch-info',
      hint: 'Use one of these names: dispatch-board.',
      excerpt: '  "compose": "dispatch-info",',
    },
    common: [
      ['dispatch-overview', (tree) => {
        const [table, grid] = tree.root.children;
        tree.root = grid;
        grid.children[1] = { component: 'stack', version: '1.1.0', data: { label: 'Work' }, children: [table] };
      }, 'child-not-permitted'],
      ['open-orders', (tree) => { tree.root.data.source.view.group.column = 'floor'; }, 'unknown-column'],
    ],
    answers: {
      'waiting-for-parts': note('Waiting for parts', 'Waiting for parts means the work must wait until a part is available.'),
      'request-part': { level: 'arrange', tasks: ['Find the part in the parts list.', 'Give the part name and the work order to the dispatcher.'] },
      parts: { level: 'compose', grids: { Parts: parts } },
      'open-orders': { level: 'compose', tables: { 'Open work orders': orders }, groups },
      'dispatch-overview': { level: 'compose', tables: { 'Open work orders': orders, 'Technician schedule': schedule }, groups, grids: { Parts: parts } },
      'decline-close': decline('The desk cannot close a work order.'),
      'decline-arrival': decline('The desk has no information on this request.', true),
    },
  },
  'meal-planner': {
    prefix: 'meal', chapter: '05-meal-planner', defaultTitle: 'Weekly plan note', fixed: 'This preview uses a sample week.',
    components: ['card', 'card-grid', 'tabs', 'table'],
    refusal: {
      sample: 'substitutions', code: 'unknown-region', path: 'arrange', message: 'no region has the name ingredients',
      hint: 'Use a declared region.',
      excerpt: '  "arrange": "ingredients",',
    },
    common: [
      ['substitutions', (fill) => { fill.arrange = 'shopping'; }, 'not-allowed-value'],
      ['shopping-tip', (fill) => { fill.items.push(fill.items[0]); }, 'too-many'],
    ],
    answers: {
      serving: note('Serving', 'A serving is the amount of food for one person.'),
      'shopping-tip': { level: 'arrange', titles: ['Shopping list check'], region: 'shopping',
        text: 'Check the kitchen for an item before you add it to the shopping list.' },
      substitutions: { level: 'arrange', titles: ['Shopping list check'], region: 'substitutions', keepRegion: 'shopping',
        grids: { 'Lentil substitutions': [['Chickpeas'], ['White beans']] } },
      week: { level: 'compose', tables: { 'Weekly plan': meals } },
      'meal-tabs': { level: 'compose', selected: 'week', tables: { 'Weekly plan': meals },
        other: { selected: 'shopping', tables: { 'Shopping list': shopping } } },
      'default-view': { ...note('Weekly plan note', 'Use the weekly plan to choose meals.'), default: true },
      'decline-order': decline('The planner cannot order groceries.'),
      'decline-cook-time': decline('The planner has no information on this request.', true),
    },
  },
};

export const correctionText = ({ path, code, hint }) => path + ' (' + code + '): ' + hint;

function screen(previewId = 'preview') {
  const get = (id) => document.getElementById(id);
  const text = (node) => node?.textContent.trim() ?? '';
  const preview = get(previewId);
  const view = preview.querySelector(':scope > div:not([hidden])');
  const visible = (selector) => [...view.querySelectorAll(selector)].filter((node) => node.checkVisibility());
  const inShadow = (host, selector) => [...host.shadowRoot.querySelectorAll(selector)];
  const labelMap = (selector, key, read) =>
    Object.fromEntries(visible(selector).map((node) => [node.fill.data[key], read(node)]));
  const cards = visible('mu-card');
  const tabs = view.querySelector('mu-tabs');
  const action = view.querySelector('mu-action-button');
  return {
    status: text(get('result')),
    fixed: text(preview.querySelector('[data-mu-fixed]')),
    titles: cards.map((card) => text(card.shadowRoot.querySelector('[part="title"]'))),
    text: cards.map((card) => text(card.shadowRoot)).join(' '),
    bound: cards.flatMap((card) => inShadow(card, '[part="bound"]').map((fact) => [
      text(fact.previousElementSibling), ...[...fact.children].map(text),
    ])),
    tasks: visible('mu-plan').flatMap((plan) => inShadow(plan, '[part="task"] [part="name"]').map(text)),
    states: visible('mu-card, mu-table, mu-chart, mu-card-grid, mu-plan, mu-action-button, mu-stack, mu-grid, mu-tabs')
      .map((node) => node.dataset.state),
    tables: labelMap('mu-table', 'label', (table) => inShadow(table, 'tbody tr:not(.group-row):not(.row-details)')
      .map((row) => [...row.querySelectorAll('td')].map(text))),
    groups: visible('mu-table').flatMap((table) =>
      inShadow(table, '[part="group-toggle"]').map((node) => node.getAttribute('aria-label'))),
    charts: labelMap('mu-chart', 'title', (chart) => inShadow(chart, '[part="point"] title').map(text)),
    grids: labelMap('mu-card-grid', 'label', (grid) => inShadow(grid, 'mu-card')
      .map((card) => inShadow(card, '[part="title"], dd').map(text))),
    regions: visible('[data-mu-region]').filter((region) => region.children.length).map((region) => region.dataset.muRegion),
    selected: tabs?.selected ?? '',
    action: text(action?.shadowRoot.querySelector('[part="button"]')),
    actionState: action?.dataset.state,
    errors: [...(get('errors')?.children ?? [])].map(text),
    correction: text(get('correction')),
    fits: document.documentElement.scrollWidth <= innerWidth,
  };
}

const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function matches(view, expected) {
  return equal(view.titles, expected.titles ?? [])
    && equal(view.tasks, expected.tasks ?? [])
    && equal(view.bound, expected.bound ?? [])
    && equal(view.tables, expected.tables ?? {})
    && equal(view.groups, expected.groups ?? [])
    && equal(view.grids, expected.grids ?? {})
    && equal(view.charts, Object.fromEntries(Object.entries(expected.charts ?? {}).map(([name, chart]) => [name, chart.points])))
    && view.selected === (expected.selected ?? '')
    && view.action === (expected.action ?? '')
    && (!expected.region || view.regions.includes(expected.region))
    && (!expected.keepRegion || view.regions.includes(expected.keepRegion))
    && (!expected.text || view.text.includes(expected.text));
}

function findControls() {
  const selector = 'a[href], button, select, textarea, input, summary, [tabindex]';
  const controls = [];
  const visit = (root) => {
    for (const node of root.querySelectorAll('*')) {
      if (!node.checkVisibility()) continue;
      if (node.matches(selector) && !node.matches(':disabled')) controls.push(node);
      if (node.shadowRoot) visit(node.shadowRoot);
    }
  };
  visit(document);
  window.cookbookControls = controls;
  return controls.map((node) => node.id || node.getAttribute('aria-label') || node.textContent.trim() || node.localName);
}

function controlState(node) {
  const box = node.getBoundingClientRect();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  let hit = document.elementFromPoint(x, y);
  while (hit?.shadowRoot) {
    const next = hit.shadowRoot.elementFromPoint(x, y);
    if (!next || next === hit) break;
    hit = next;
  }
  return {
    x, y, hit: hit === node || node.contains(hit), hover: node.matches(':hover'),
    focus: node.matches(':focus-visible'), outline: getComputedStyle(node).outlineStyle,
    inside: box.left >= 0 && box.right <= innerWidth && box.width > 0 && box.height >= 24,
    fits: document.documentElement.scrollWidth <= innerWidth,
  };
}

async function main() {
  const steps = [];
  const problems = [];
  const profile = mkdtempSync(join(process.env.MUGHAM_BROWSER_WORK || tmpdir(), 'mugham-cookbook-'));
  let chrome;
  let server;
  const step = (name, ok, detail) => steps.push({ step: name, ok: Boolean(ok), detail: ok ? undefined : detail });
  try {
    server = await serve();
    const ownSource = readFileSync(new URL('../../' + ownPage, import.meta.url), 'utf8');
    const refusedPage = ownPage + '?refused';
    const refusedSource = ownSource.replace('"compose": "desk-overview"', '"compose": "desk-info"');
    assert.notEqual(refusedSource, ownSource);
    const [serveFile] = server.listeners('request');
    server.off('request', serveFile);
    server.on('request', (request, response) => {
      if (request.url !== '/' + refusedPage) return serveFile(request, response);
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      response.end(refusedSource);
    });
    const started = await startChrome(profile);
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const run = (expression) => evaluate(session, sessionId, expression);
    const read = () => run(`(${screen})()`);
    const paste = async (text) => {
      await run(`(() => { const input = document.getElementById('model-output'); input.value = ''; input.focus(); })()`);
      await session.send('Input.insertText', { text }, sessionId);
      assert.equal(await run('document.getElementById("model-output").value'), text);
      await run('document.getElementById("render-answer").click()');
    };
    const usable = async (name, width) => {
      const names = await run(`(${findControls})()`);
      assert.ok(names.includes('model-output') && names.includes('load-sample') && names.includes('render-answer'));
      const tabs = 'document.querySelector("#preview > div:not([hidden]) mu-tabs")';
      const selected = await run(`${tabs}?.selected ?? ''`);
      for (const [index, label] of names.entries()) {
        const node = `window.cookbookControls[${index}]`;
        const readControl = () => run(`(${controlState})(${node})`);
        await run(`${node}.scrollIntoView({ block: 'center', inline: 'center' })`);
        const at = await readControl();
        await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId);
        const hovered = await waitFor(readControl, (value) => value.hover && value.hit);
        await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
        await run(`${node}.focus({ focusVisible: true })`);
        const focused = await readControl();
        step(`${name}: ${label} works on hover and focus at ${width} px`,
          [at, hovered, focused].every((value) => value.inside && value.fits)
          && hovered.hover && hovered.hit && focused.focus && focused.outline !== 'none', { at, hovered, focused });
        // A focus on a tab selects it and hides the controls of the other panels.
        if (selected) await run(`${tabs}.select(${JSON.stringify(selected)})`);
      }
    };

    const liveAction = 'document.querySelector("#preview > div:not([hidden]) mu-action-button")';
    const checkAction = async (name, expected, width) => {
      const press = (part) => run(liveAction + '.shadowRoot.querySelector(' + JSON.stringify('[part="' + part + '"]') + ').click()');
      await press('button');
      if (expected.confirm) {
        const [question, label] = expected.confirm;
        const confirm = await run(`(() => {
          const action = ${liveAction};
          const root = action.shadowRoot;
          return { state: action.dataset.state, question: root.querySelector('[part="confirm"]')?.textContent,
            label: root.querySelector('[part="accept"]')?.textContent, status: root.querySelector('[part="status"]')?.textContent };
        })()`);
        step(name + ': the first press asks for confirmation at ' + width + ' px',
          confirm.state === 'confirm' && confirm.question?.includes(question) && confirm.label === label
          && !confirm.status?.startsWith('Done'), confirm);
        await usable(name + ' confirmation', width);
        await press('accept');
      }
      const receipt = await waitFor(() => run(`${liveAction}.shadowRoot.querySelector('[part="status"]').textContent`),
        (value) => value.startsWith('Done'));
      step(name + ': the button shows the sample receipt at ' + width + ' px', receipt.includes(expected.receipt), receipt);
    };

    const base = 'http://127.0.0.1:' + server.address().port + '/';
    const library = expectations['library-desk'];
    const readOwnPage = () => run(`(${screen})('desk')`);
    for (const width of [1000, 375]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
      await open(session, sessionId, base + ownPage, problems);
      const shown = await waitFor(readOwnPage, (value) => matches(value, library.answers['overdue-loans']));
      step('the own page shows overdue loans in due date order at ' + width + ' px', shown.fits
        && shown.fixed === library.fixed && !shown.correction && !shown.states.includes('refused')
        && matches(shown, library.answers['overdue-loans']), shown);
      steps.push(...await pageRules(session, sessionId, ownPage));

      await open(session, sessionId, base + refusedPage, problems);
      const refused = await waitFor(readOwnPage, (value) => Boolean(value.correction));
      const visibleCorrection = await run('document.getElementById("correction").checkVisibility()');
      step('the own page shows the correction at ' + width + ' px', refused.fits && refused.fixed === library.fixed
        && equal(refused.tables, {}) && visibleCorrection && refused.correction === correctionText(ownPageRefusal), refused);

      for (const [key, expected] of Object.entries(expectations)) {
        const page = 'examples/cookbook/try-it.html?product=' + key;
        const { samples } = products[key];
        const { refusal, fixed, answers } = expected;
        const correction = correctionText(refusal);
        await open(session, sessionId, base + page, problems);
        assert.equal(await waitFor(() => run('!document.getElementById("workbench").hidden'), Boolean), true);
        const bad = samples.find(({ id }) => id === refusal.sample + '-refused');
        const repaired = samples.find(({ id }) => id === refusal.sample);
        const showsRefusal = (view) => view.status.startsWith('Output refused.') && view.fixed === fixed && view.fits
          && equal(view.errors, ['[' + refusal.code + '] ' + refusal.path + ': ' + refusal.message]) && view.correction === correction;
        await paste(bad.output);
        let view = await read();
        step(key + ': a refusal keeps the default at ' + width + ' px',
          showsRefusal(view) && equal(view.titles, [expected.defaultTitle]), view);

        // Put a good answer before the refused one, then use the corrected answer again.
        const order = [...samples.filter(({ id }) => id !== bad.id && id !== repaired.id), repaired, bad, repaired];
        for (const [index, { id, output }] of order.entries()) {
          const name = key + '/' + id;
          const loaded = await run('(() => { document.getElementById("samples").value = ' + JSON.stringify(id)
            + '; document.getElementById("load-sample").click(); return document.getElementById("model-output").value; })()');
          step(name + ': the control loads the full sample at ' + width + ' px', loaded === output);
          const { status: _status, errors: _errors, correction: _hint, ...before } = await read();
          await paste(output);
          if (id === bad.id) {
            const state = await read();
            const { status, errors, correction, ...after } = state;
            step(name + ': the refusal keeps the last screen at ' + width + ' px', showsRefusal(state) && equal(after, before), state);
            continue;
          }

          const answer = answers[id];
          view = await waitFor(read, (value) => matches(value, answer));
          step(name + ': the pasted answer shows the expected screen at ' + width + ' px',
            view.status === 'Preview updated. ' + answer.level + '.' && view.fixed === fixed && view.fits
            && !view.errors.length && !view.correction && !view.states.includes('refused') && matches(view, answer), view);
          await usable(name, width);
          steps.push(...await pageRules(session, sessionId, page));

          if (answer.receipt && (id !== repaired.id || index === order.length - 1)) await checkAction(name, answer, width);
          if (answer.other) {
            const tab = 'document.querySelector("#preview > div:not([hidden]) mu-tabs")';
            await run(tab + '.shadowRoot.querySelectorAll("[role=tab]")[1].click()');
            const alternate = { ...answer, tables: {}, charts: {}, ...answer.other };
            view = await waitFor(read, (value) => matches(value, alternate));
            step(name + ': the other tab shows its bound data at ' + width + ' px', view.fits && matches(view, alternate), view);
            await usable(name + ' other tab', width);
            await run(tab + '.shadowRoot.querySelector("[role=tab]").click()');
          }
        }

        await paste(JSON.stringify({ component: 'card', version: '1.1.0', data: { title: '<b>Notice</b>' } }));
        const literal = await read();
        step(key + ': the pasted markup stays text at ' + width + ' px', literal.titles[0] === '<b>Notice</b>'
          && await run('!document.querySelector("#preview > div:not([hidden]) mu-card").shadowRoot.querySelector("b")'), literal);
        steps.push(...await pageRules(session, sessionId, page));
      }
    }
    for (const problem of problems) step('no page error', false, problem);
  } catch (error) {
    step('the check ran to the end', false, String(error.stack || error));
  } finally {
    if (chrome) chrome.kill();
    if (server) server.close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  const report = { passed: steps.length > 0 && steps.every((item) => item.ok), steps };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
