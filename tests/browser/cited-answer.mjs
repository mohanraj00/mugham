#!/usr/bin/env node
// The browser check of the cited answer app, examples/apps/cited-answer/, against its fixture API,
// tools/cited_answer_server.py. It runs in the light theme, in the dark theme and at 375 CSS px in each theme.
// Expected results in each view:
// - A question about the east branch gives an answer with two parts. Each part is a citation with a quote.
// - A press on Open source of one part shows the excerpt of that part and the host of the locator. The page does not
//   open the locator. A press on Open source of the excerpt opens the locator one time.
// - A question about the west branch gives a refusal card with the reason no_match.
// - If two parts cite the same page with different sentences, a press shows the excerpt of the pressed part.
// - The page has no horizontal scroll, the theme is correct, and the body text has a contrast of 4.5 or more.
// - The accessibility tree has the roles and names of the page, and the generic page rules pass.
// - Each visible control stays in the viewport and keeps its size on hover and on keyboard focus. A control of the
//   page shows a focus ring.
// If no step comes in 20 minutes, the check stops and fails with a clear message.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coverSteps, evaluate, newPage, open, pageRules, pythonServer, sleep, stallWatch, startChrome } from '../../tools/browser_check.mjs';

const PAGE = 'examples/apps/cited-answer/';
const VIEWS = {
  light: ['light', null], dark: ['dark', null], 'phone light': ['light', 375], 'phone dark': ['dark', 375],
};
const EXPECTED = [['main', 'Library hours'], ['heading', 'Library hours'], ['combobox', 'Branch'], ['textbox', 'Question'],
  ['button', 'Ask'], ['list', 'Thread']];
const LOCATORS = ['https://library.example/hours/east', 'https://library.example/notices/east-december'];

// The page records each open of a locator and opens nothing.
const STUB = `window.muOpened = []; window.open = (url) => { window.muOpened.push(String(url)); return null; };`;

// Helpers in the page: find kit elements in shadow roots, read the thread, press a button, measure the controls.
const HELPERS = `window.mu = {
  all(selector, root = document) {
    const found = [...root.querySelectorAll(selector)];
    for (const node of root.querySelectorAll('*')) if (node.shadowRoot) found.push(...window.mu.all(selector, node.shadowRoot));
    return found;
  },
  thread() {
    const root = document.querySelector('mu-thread')?.shadowRoot;
    const text = (node) => node.shadowRoot?.textContent ?? '';
    return { text: root?.textContent ?? '', citations: window.mu.all('mu-citation').filter((node) => !node.closest('mu-excerpt'))
      .map(text), excerpts: window.mu.all('mu-excerpt').map(text), cards: window.mu.all('mu-card').map(text),
      refused: window.mu.all('*').filter((node) => node.localName.startsWith('mu-') && node.dataset.state === 'refused').length,
      status: document.getElementById('status').textContent, opened: [...window.muOpened] };
  },
  openButton(host) { return [...host.shadowRoot.querySelectorAll('button')].find((node) => node.textContent.trim() === 'Open source'); },
  deep() { let node = document.activeElement; while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement; return node; },
  controls() {
    return window.mu.all('button, input, select, summary, a[href]').filter((node) => {
      const box = node.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && getComputedStyle(node).visibility !== 'hidden';
    });
  },
  measure(node) {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const ids = window.muIds ??= new WeakMap();
    if (!ids.has(node)) ids.set(node, (window.muNext = (window.muNext ?? 0) + 1));
    return { id: ids.get(node), name: (node.getAttribute('aria-label') || node.id || node.textContent || node.localName).trim().slice(0, 40),
      page: node.getRootNode() === document, link: node.localName === 'a', left: Math.round(box.left), right: Math.round(box.right),
      width: Math.round(box.width * 100) / 100, height: Math.round(box.height * 100) / 100, least: window.muControlSize(node),
      viewport: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      hovered: node.matches(':hover'), focused: window.mu.deep() === node,
      ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
  },
}, true`;

// The theme, the scroll and the contrast of the body text, as tools/browser_check.mjs checks the other apps.
const LOOK = `(() => {
  const rgb = (value) => value.match(/[0-9.]+/g).slice(0, 3).map(Number);
  const lum = (value) => { const [r, g, b] = rgb(value).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const style = getComputedStyle(document.body);
  const [light, dark] = [lum(style.color), lum(style.backgroundColor)].sort((a, b) => b - a);
  return { width: innerWidth, scroll: document.documentElement.scrollWidth - innerWidth,
    dark: matchMedia('(prefers-color-scheme: dark)').matches, background: lum(style.backgroundColor),
    contrast: Math.round(((light + 0.05) / (dark + 0.05)) * 10) / 10 };
})()`;

// A control keeps its place: it stays in the viewport, it has the control size, and the page has no horizontal scroll.
// A link in a line of text has the size of its text (WCAG 2.5.8, the inline exception).
const inPlace = (item) => item.left >= 0 && item.right <= item.viewport && item.scroll <= 0
  && (item.link || (item.width >= item.least && item.height >= item.least));

async function main() {
  const report = { page: PAGE, steps: [], errors: [] };
  const step = (where, name, ok, detail) => report.steps.push({ page: `${PAGE} ${where}`, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
  const problems = [];
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  let starting = null;
  let api;
  const close = () => {
    chrome?.kill();
    api?.kill();
  };
  const finish = () => {
    report.passed = report.errors.length === 0 && report.steps.length > 0 && report.steps.every((item) => item.ok);
    process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
  };
  const watch = stallWatch(async (message) => {
    report.errors.push(`stall: ${message}`);
    close();
    if (!chrome && starting) await Promise.race([starting.then((item) => item.chrome.kill(), () => {}), sleep(12000)]);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    finish();
  }, { limit: Number(process.env.MUGHAM_STALL_MS) || undefined });
  try {
    watch.beat('start the fixture API and Chrome');
    const server = await pythonServer('cited_answer_server.py', ['--port', '0']);
    api = server.server;
    starting = startChrome(profile);
    const started = await starting;
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Page.addScriptToEvaluateOnNewDocument', { source: STUB }, sessionId);
    // The page has the focus also when the window of the browser does not, so that Tab moves the focus in the page.
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const run = (expression) => evaluate(session, sessionId, expression);
    // Waits until the expression gives a true value, for 10 seconds at most. Gives the last value.
    const until = async (expression) => {
      let value = await run(expression);
      for (let i = 0; i < 200 && !value; i += 1) {
        await sleep(50);
        value = await run(expression);
      }
      return value;
    };
    const key = async (code, key, virtual) => {
      await session.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: virtual }, sessionId);
      await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: virtual }, sessionId);
    };
    const ask = async (branch, question) => {
      await run(`(() => { document.getElementById('branch').value = ${JSON.stringify(branch)}; document.getElementById('question').focus(); return true; })()`);
      await session.send('Input.insertText', { text: question }, sessionId);
      await run(`document.getElementById('send').click(), true`);
    };
    const named = async () => {
      const { nodes } = await session.send('Accessibility.getFullAXTree', {}, sessionId);
      const found = nodes.filter((node) => !node.ignored).map((node) => [node.role?.value, node.name?.value]);
      return EXPECTED.filter(([role, name]) => !found.some(([r, n]) => r === role && n === name));
    };

    for (const [view, [scheme, width]] of Object.entries(VIEWS)) {
      watch.beat(`${view}: open ${PAGE}`);
      await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }, sessionId);
      if (width) await session.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 2, mobile: true }, sessionId);
      else await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
      await open(session, sessionId, `${server.url.slice(0, server.url.indexOf('/examples/'))}/${PAGE}`);
      const ready = await until(`document.getElementById('main')?.dataset.state === 'ready' && document.getElementById('branch').options.length === 3`);
      await run(HELPERS);
      step(view, 'the page loads and gives the three branches', ready, ready);

      watch.beat(`${view}: ask about the east branch`);
      await ask('east', 'When does the east branch open on Saturday?');
      const answer = await until(`(() => { const t = mu.thread(); return t.citations.length === 2 && t.status.startsWith('The answer') ? t : null; })()`);
      step(view, 'a question gives an answer with two cited parts', answer && answer.text.includes('When does the east branch open on Saturday?')
        && answer.citations.some((text) => text.includes('East branch opening hours') && text.includes('On Saturday the east branch is open from 09:00 to 13:00.'))
        && answer.citations.some((text) => text.includes('East branch holiday notice') && text.includes('open from 10:00 to 12:00 only.'))
        && answer.excerpts.length === 0 && answer.refused === 0 && answer.status === 'The answer has 2 cited parts.', answer);

      watch.beat(`${view}: press Open source on the first part`);
      const pressed = await run(`(() => {
        const part = mu.all('mu-citation').find((node) => !node.closest('mu-excerpt'));
        mu.openButton(part).click();
        return { part: part.shadowRoot.textContent };
      })()`);
      const shown = await until(`(() => { const t = mu.thread(); return t.excerpts.length === 1 ? t : null; })()`);
      step(view, 'the press shows the excerpt and the host of the locator, and opens nothing', shown && shown.opened.length === 0
        && shown.status.includes('library.example') && pressed.part.includes('library.example')
        && shown.excerpts[0].includes('Open source'), { pressed, status: shown?.status, opened: shown?.opened, excerpts: shown?.excerpts });
      await run(`mu.openButton(mu.all('mu-excerpt')[0]).click(), true`);
      const opened = await until(`(() => { const t = mu.thread(); return t.opened.length ? t.opened : null; })()`);
      step(view, 'a press on Open source of the excerpt opens its locator one time', opened?.length === 1 && LOCATORS.includes(opened[0]), opened);

      watch.beat(`${view}: ask about the west branch`);
      await ask('west', 'When does the west branch open on Saturday?');
      const refusal = await until(`(() => { const t = mu.thread(); return t.cards.length === 1 && t.status.startsWith('The service gave no answer') ? t : null; })()`);
      step(view, 'a question with no match gives a refusal with the reason', refusal && refusal.cards[0].includes('No answer')
        && refusal.cards[0].includes('Refused') && refusal.cards[0].includes('no_match') && refusal.cards[0].includes('west')
        && refusal.citations.length === 2 && refusal.refused === 0, refusal?.cards);

      // The Saturday part of the opening hours page is not shown yet. A new part cites the same page with a different
      // sentence. Its press must show its own excerpt, not the excerpt of the Saturday part.
      watch.beat(`${view}: press Open source on a part that cites the same page`);
      await ask('east', 'When is the east branch open from Monday to Friday?');
      const week = await until(`(() => { const t = mu.thread(); return t.citations.length === 3 && t.status === 'The answer has 1 cited part.' ? t : null; })()`);
      await run(`(() => { const parts = mu.all('mu-citation').filter((node) => !node.closest('mu-excerpt')); mu.openButton(parts.at(-1)).click(); return true; })()`);
      const marked = await until(`(() => {
        const excerpts = mu.all('mu-excerpt');
        return excerpts.length === 2 ? excerpts.at(-1).shadowRoot.querySelector('[part="mark"]')?.textContent ?? '' : null;
      })()`);
      step(view, 'the press shows the excerpt of the pressed part when two parts cite the same page', Boolean(week)
        && marked === 'From Monday to Friday the east branch is open from 09:00 to 20:00.'
        && (await run('mu.thread().opened.length')) === 1, { marked });

      watch.beat(`${view}: the look and the accessibility tree`);
      const look = await run(LOOK);
      const theme = scheme === 'dark' ? look.dark && look.background < 0.1 : !look.dark && look.background > 0.8;
      step(view, 'no horizontal scroll, the theme and a body text contrast of 4.5 or more', look.scroll <= 0
        && (!width || look.width === width) && theme && look.contrast >= 4.5, look);
      const missing = await named();
      step(view, 'the accessibility tree has the roles and names of the page', missing.length === 0, missing);
      report.steps.push(...(await pageRules(session, sessionId, `${PAGE} ${view}`)));

      watch.beat(`${view}: hover each control`);
      const count = await run(`mu.controls().length`);
      const hovered = [];
      for (let index = 0; index < count; index += 1) {
        const center = await run(`(() => { const node = mu.controls()[${index}]; node.scrollIntoView({ block: 'center' });
          const box = node.getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2 }; })()`);
        await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: center.x, y: center.y }, sessionId);
        hovered.push(await run(`mu.measure(mu.controls()[${index}])`));
      }
      await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
      const badHover = hovered.filter((item) => !item.hovered || !inPlace(item));
      step(view, 'on hover, each visible control stays in the viewport with the control size', count >= 6 && badHover.length === 0,
        badHover.length ? badHover : hovered.map((item) => item.name));

      watch.beat(`${view}: focus each control with the keyboard`);
      // The focus starts on the body, so the first Tab goes to the first control of the page.
      await run(`(() => { document.activeElement?.blur(); window.scrollTo(0, 0); document.body.tabIndex = -1; document.body.focus();
        document.body.removeAttribute('tabindex'); return true; })()`);
      const focused = [];
      for (let index = 0; index < count + 4; index += 1) {
        await key('Tab', 'Tab', 9);
        const item = await run(`(() => { const node = mu.deep(); if (!node || node === document.body) return null;
          node.scrollIntoView({ block: 'nearest' }); return mu.measure(node); })()`);
        // The focus goes back to the first control, or out of the page: each control had the focus one time.
        if (!item || focused.some((seen) => seen.id === item.id)) break;
        focused.push(item);
      }
      const badFocus = focused.filter((item) => !item.focused || !inPlace(item) || (item.page && !item.ring));
      step(view, 'Tab reaches the form controls first, and each focused control stays in the viewport with a focus ring',
        focused.filter((item) => !item.link).slice(0, 3).map((item) => item.name).join('|') === 'branch|question|send' && focused.length >= 6 && badFocus.length === 0,
        badFocus.length ? badFocus : focused.map((item) => item.name));
    }
    await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
    report.steps.push(...await coverSteps(session, sessionId));
    for (const problem of problems) step('', 'no page error', false, problem);
    watch.beat('done');
  } catch (error) {
    report.errors.push(String(error.message || error));
  } finally {
    watch.stop();
    close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  finish();
}

main();
