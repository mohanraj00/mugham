#!/usr/bin/env node
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { products } from '../../examples/cookbook/products.js';
import { evaluate, newPage, open, pageRules, serve, sleep, startChrome } from '../../tools/browser_check.mjs';
import { waitFor } from './wait.js';

const page = 'examples/cookbook/index.html?product=library-desk';
const { samples } = products['library-desk'];
const fixed = 'This preview uses a sample library account.';
const correction = 'root.children[1].children[0].data.source.columns[1] (unknown-column): Use one of these names: title, due, status.';
const loans = [
  ['Lantern Seeds of the Salt Marsh', '2026-11-20'],
  ['Rain Clocks of Fern Hollow', '2026-11-25'],
];
const holds = [
  ['Cloud Nets for Reed Boats', 'ready'],
  ['Clay Bells of the Dune Garden', 'waiting'],
];
const screens = {
  'overdue-notice': ['fill', ['Overdue notice']],
  'return-loan': ['arrange', ['Return a loan']],
  'check-renewal': ['arrange', ['Renewal options']],
  'overdue-loans': ['compose', []],
  'account-overview': ['compose', ['Loan summary']],
  'decline-waiver': ['fill', ['Request unavailable']],
  'decline-other-member': ['fill', ['Request unavailable']],
};

function screen() {
  const get = (id) => document.getElementById(id);
  const text = (node) => node?.textContent.trim() ?? '';
  const preview = get('preview');
  const view = preview.querySelector(':scope > div:not([hidden])');
  const visible = (selector) => [...view.querySelectorAll(selector)].filter((node) => node.checkVisibility());
  const cards = visible('mu-card');
  const tables = visible('mu-table');
  const tabs = view.querySelector('mu-tabs');
  const fact = cards[0]?.shadowRoot.querySelector('[part="bound"]');
  return {
    status: text(get('result')),
    fixed: text(preview.querySelector('[data-mu-fixed]')),
    cardTitles: cards.map((card) => text(card.shadowRoot.querySelector('[part="title"]'))),
    cardText: cards.map((card) => text(card.shadowRoot)),
    bound: fact ? [text(fact.previousElementSibling), text(fact)] : [],
    states: visible('mu-card, mu-table, mu-action-button, mu-stack, mu-tabs').map((node) => node.dataset.state),
    rows: tables.map((table) => [...table.shadowRoot.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map(text))),
    selected: tabs?.selected ?? '',
    action: text(view.querySelector('mu-action-button')?.shadowRoot.querySelector('[part="button"]')),
    errors: [...get('errors').children].map(text),
    correction: text(get('correction')),
    fits: document.documentElement.scrollWidth <= innerWidth,
  };
}

function findControls() {
  const selector = 'a[href], button, select, textarea, summary, [tabindex]';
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

    for (const width of [1000, 375]) {
      await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
      await open(session, sessionId, `http://127.0.0.1:${server.address().port}/${page}`, problems);
      assert.equal(await waitFor(() => run('!document.getElementById("workbench").hidden'), Boolean), true);
      const bad = samples.find(({ id }) => id === 'account-overview-refused');
      await paste(bad.output);
      let view = await read();
      step(`a refusal before the first answer keeps the default at ${width} px`,
        view.status.startsWith('Output refused.') && view.cardTitles[0] === 'Desk note'
        && view.correction === correction && view.fixed === fixed && view.fits, view);

      // Put a good tree before the refused one, then use the corrected answer again.
      const overview = samples.find(({ id }) => id === 'account-overview');
      const order = [...samples.filter(({ id }) => id !== bad.id && id !== overview.id), overview, bad, overview];
      for (const { id, output } of order) {
        const loaded = await run(`(() => {
          document.getElementById('samples').value = ${JSON.stringify(id)};
          document.getElementById('load-sample').click();
          return document.getElementById('model-output').value;
        })()`);
        step(`${id}: the control loads the full sample at ${width} px`, loaded === output);
        const before = await read();
        await paste(output);
        if (id === bad.id) {
          const refused = await read();
          step(`the refusal shows the code and correction and keeps the last screen at ${width} px`,
            refused.status.startsWith('Output refused.') && refused.errors.length === 1
            && refused.errors[0].startsWith('[unknown-column] ') && refused.correction === correction && refused.fits
            && refused.fixed === fixed && refused.selected === before.selected
            && JSON.stringify(refused.rows) === JSON.stringify(before.rows), refused);
          continue;
        }

        const [level, titles] = screens[id];
        const withRows = level === 'compose';
        view = await waitFor(read, (value) => !withRows || value.rows[0]?.length === 2);
        const text = view.cardText.join(' ');
        const details = {
          'check-renewal': view.action === 'Check renewal options',
          'overdue-loans': JSON.stringify(view.rows) === JSON.stringify([loans]),
          'account-overview': view.selected === 'overdue' && JSON.stringify(view.bound) === JSON.stringify(['Overdue loans', '2'])
            && JSON.stringify(view.rows) === JSON.stringify([loans]),
          'decline-waiver': text.includes('cannot waive fees'),
          'decline-other-member': text.includes('only your loans'),
        };
        step(`${id}: the pasted answer shows the expected screen at ${width} px`,
          view.status === `Preview updated. ${level}.` && view.fixed === fixed && view.fits
          && !view.errors.length && !view.correction && !view.states.includes('refused')
          && JSON.stringify(view.cardTitles) === JSON.stringify(titles) && (details[id] ?? true), view);
        await usable(id, width);

        if (id === 'check-renewal') {
          await run('document.querySelector("mu-action-button").shadowRoot.querySelector("button").click()');
          const receipt = await waitFor(() => run(`document.querySelector('mu-action-button').shadowRoot
            .querySelector('[part="status"]').textContent`), (value) => value.startsWith('Done'));
          step(`the button shows the sample receipt at ${width} px`, receipt.includes('The sample check is complete.'), receipt);
        }
        if (id === 'account-overview') {
          await run('document.querySelector("mu-tabs").shadowRoot.querySelectorAll("[role=tab]")[1].click()');
          view = await waitFor(read, (value) => value.selected === 'holds' && value.rows[0]?.length === 2);
          step(`the Holds tab shows the bound rows at ${width} px`,
            view.fits && JSON.stringify(view.rows) === JSON.stringify([holds]), view);
          await usable('Holds tab', width);
          await run('document.querySelector("mu-tabs").shadowRoot.querySelector("[role=tab]").click()');
        }
      }

      await paste(JSON.stringify({ component: 'card', version: '1.1.0', data: { title: '<b>Overdue notice</b>' } }));
      const literal = await read();
      step(`the pasted markup stays text at ${width} px`, literal.cardTitles[0] === '<b>Overdue notice</b>'
        && await run('!document.querySelector("#preview > div:not([hidden]) mu-card").shadowRoot.querySelector("b")'), literal);
      steps.push(...await pageRules(session, sessionId, page));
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

main();
