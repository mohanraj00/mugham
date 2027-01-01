// The compact questions, the long question and the explanation (mohanraj00/mugham#384 and #385). The expected results come
// from the two issues and catalog/README.md, "Compact questions" and "Long questions".
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { waitFor } from './wait.js';

export const CARD_PAGE = 'examples/forms/library-card.html';
const INPUTS_PAGE = 'examples/forms/inputs.html';
const NAMES = ['city', 'earlier_card', 'school', 'children', 'reminders', 'large_print', 'other_branch', 'newsletter'];
const LONG_CHOICE = 'No, but a person in my home used a card that the library gave to the full family for the reading program';

const HELPERS = `
  const forms = [...document.querySelectorAll('mu-editable-form')];
  const field = (name) => forms.flatMap((form) => [...form.shadowRoot.querySelectorAll('mu-yes-no-field, mu-choice-field')])
    .find((node) => node.fill.data.name === name);
  const part = (name, part) => field(name).shadowRoot.querySelector('[part="' + part + '"]');
  const parts = (name, part) => [...field(name).shadowRoot.querySelectorAll('[part="' + part + '"]')];
  const box = (node) => node.getBoundingClientRect();
  const question = (name) => field(name).shadowRoot.querySelector('.question');
  const layout = (name) => (question(name).classList.contains('inline') ? 'inline' : question(name).classList.contains('joined') ? 'joined' : 'stacked');
  const described = (node) => (node.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean)
    .map((id) => node.getRootNode().getElementById(id).textContent).filter(Boolean);
  const focused = () => {
    let node = document.activeElement;
    while (node?.shadowRoot?.activeElement) node = node.shadowRoot.activeElement;
    return node;
  };
`;

export async function compactFieldChecks(session, sessionId, base, modes, { evaluate, open, key, pageRules, axErrors }, problems) {
  const steps = [];
  const send = (method, params = {}) => session.send(method, params, sessionId);
  const page = (expression) => evaluate(session, sessionId, `(() => { ${HELPERS} return (${expression}); })()`);
  let where = CARD_PAGE;
  const check = (step, ok, detail) => steps.push({ page: where, step, ok: Boolean(ok), detail: JSON.stringify(detail)?.slice(0, 800) });
  const tap = async (expression) => {
    const point = await page(`(() => { const node = ${expression}; node.scrollIntoView({ block: 'center' }); const rect = box(node); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  };
  const picture = async (name, viewport) => {
    if (!process.env.MUGHAM_GALLERY_SHOTS) return;
    const snapshot = () => page(`({ width: document.documentElement.clientWidth,
      questions: ${JSON.stringify([...NAMES, 'borrowed', 'pickup'])}.map((name) =>
        [name, layout(name), Math.round(box(question(name)).width), Math.round(box(question(name)).height)]) })`);
    const before = await snapshot();
    const height = await page('Math.ceil(box(document.querySelector("main")).bottom + scrollY)');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: viewport.width, height, scale: 1 } });
    writeFileSync(join(process.env.MUGHAM_GALLERY_SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
    // A full-page capture can leave the emulated viewport without its vertical scrollbar. Restore the
    // device metrics and the native scrollbars before checking the layout and sending pointer input.
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setDeviceMetricsOverride', viewport);
    await send('Emulation.setScrollbarsHidden', { hidden: false });
    const restored = (value) => JSON.stringify(value) === JSON.stringify(before);
    const after = await waitFor(async () => {
      await page('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
      return snapshot();
    }, restored);
    check('The full-page screenshot restores the compact question layouts before interaction', restored(after), { before, after });
  };
  const ready = () => waitFor(() => page('forms.length === 2 && Boolean(field("pickup"))'), Boolean);
  try {
    for (const [width, mode, zoom] of [[390, 'light', 1], [390, 'dark', 1], [390, 'forced-colors', 1], [390, 'light', 2], [1280, 'light', 1], [1280, 'dark', 1]]) {
      const viewport = { width, height: width === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: false };
      await send('Emulation.setDeviceMetricsOverride', viewport);
      await send('Emulation.setEmulatedMedia', { features: modes[mode] });
      where = `${CARD_PAGE} at ${width} px, ${mode}, text ${zoom * 100}%`;
      await open(session, sessionId, `${base}/${CARD_PAGE}`, problems);
      await ready();
      if (zoom !== 1) await page(`document.documentElement.style.setProperty('font-size', '${zoom * 100}%')`);
      await page('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
      steps.push(...await pageRules(session, sessionId, where));
      const start = await page(`({ side: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        layouts: Object.fromEntries(${JSON.stringify([...NAMES, 'borrowed', 'pickup'])}.map((name) => [name, layout(name)])),
        cut: ${JSON.stringify([...NAMES, 'borrowed', 'pickup'])}.flatMap((name) => [question(name), ...parts(name, 'choice')]).filter((node) => node.scrollWidth > node.clientWidth + 1).length,
        rows: parts('borrowed', 'choice').map((node) => Math.round(box(node).top)),
        target: ${JSON.stringify(NAMES)}.flatMap((name) => [...parts(name, 'choice'), part(name, 'clear')]).every((node) => box(node).height >= 31.5 && box(node).width >= 31.5) })`);
      check('The page does not scroll to the side, and no question and no choice is cut', start.side && start.cut === 0, start);
      check('Each short yes or no question has its choices in one row', zoom !== 1 || NAMES.every((name) => start.layouts[name] !== 'stacked'), start.layouts);
      check('A question with one long choice has all its choices below each other', start.layouts.borrowed === 'stacked'
        && start.rows[0] < start.rows[1] && start.rows[1] < start.rows[2], start.rows);
      check('Each choice and each remove button keeps the target size', start.target, start.target);
      if (width === 1280) check('On a wide screen, a short question and its choices are on one line', NAMES.every((name) => start.layouts[name] === 'inline'), start.layouts);
      if (zoom === 1 && mode !== 'forced-colors') await picture(`library-card-${width}-${mode}`, viewport);
      if (width === 390 && zoom === 1) {
        const visible = await page(`(() => { forms[0].scrollIntoView(); return ${JSON.stringify(NAMES)}.filter((name) => { const rect = box(field(name)); return rect.top >= 0 && rect.bottom <= innerHeight; }).length; })()`);
        check('At least five of the eight questions are visible at the same time', visible >= 5, visible);
      }
      const state = (name) => page(`({ value: field('${name}').value, on: parts('${name}', 'choice').map((node) => node.querySelector('input').checked),
        clear: part('${name}', 'clear').disabled, hidden: getComputedStyle(part('${name}', 'clear')).visibility, status: part('${name}', 'answer-status').textContent,
        boxes: parts('${name}', 'choice').map((node) => [Math.round(box(node).width), Math.round(box(node).height)]), layout: layout('${name}'),
        focus: focused() === field('${name}').shadowRoot.querySelector('input') })`);
      const empty = await state('school');
      check('A question with no answer shows no selected choice and says it to a screen reader', JSON.stringify(empty.value) === '{"state":"unanswered"}'
        && empty.on.every((on) => !on) && empty.clear && empty.hidden === 'hidden' && empty.status === 'Not answered', empty);
      await tap("parts('school', 'choice')[1]");
      const no = await state('school');
      check('One tap answers one question, and no choice moves', no.value === false && !no.clear && no.hidden === 'visible' && no.status === ''
        && JSON.stringify(no.boxes) === JSON.stringify(empty.boxes) && no.layout === empty.layout, no);
      await tap("part('school', 'clear')");
      const removed = await state('school');
      check('The remove button gives the unanswered state again, and the focus goes to the first choice', JSON.stringify(removed.value) === '{"state":"unanswered"}'
        && removed.on.every((on) => !on) && removed.clear && removed.focus && JSON.stringify(removed.boxes) === JSON.stringify(empty.boxes), removed);
      await key(session, sessionId, 'ArrowRight', 'ArrowRight', 39);
      check('An arrow key selects the next choice', (await state('school')).value === false, await state('school'));
      await tap("part('city', 'clear')");
      await tap("forms[0].shadowRoot.querySelector('button[type=\"submit\"]')");
      const request = await waitFor(() => page("JSON.parse(document.querySelector('#main pre').textContent || '{}')"), (value) => 'city' in value);
      check('A removed answer does not stay in the request', JSON.stringify(request.city) === '{"state":"unanswered"}' && request.earlier_card === false, request);
      // The long question.
      const text = await page(`({ label: part('borrowed', 'label').textContent.length, choices: parts('borrowed', 'choice').map((node) => node.textContent),
        open: field('borrowed').shadowRoot.querySelector('details').open, described: described(part('borrowed', 'choices')),
        order: part('borrowed', 'label').compareDocumentPosition(field('borrowed').shadowRoot.querySelector('details')) === 4
          && field('borrowed').shadowRoot.querySelector('details').compareDocumentPosition(part('borrowed', 'choices')) === 4,
        hint: described(part('pickup', 'choices')) })`);
      check('The long question and its long choice show in full', text.label > 140 && text.choices[2] === LONG_CHOICE, text);
      check('The long explanation starts closed, and the description of the choices has its full text', !text.open && text.described[0].endsWith('in September.')
        && text.described[0].length > 300 && text.order, text);
      check('The description of a question has its hint', text.hint.includes('You can change this later.'), text.hint);
      await tap("part('borrowed', 'explanation-toggle')");
      const opened = await page(`({ open: field('borrowed').shadowRoot.querySelector('details').open, height: box(part('borrowed', 'explanation')).height,
        side: document.documentElement.scrollWidth <= document.documentElement.clientWidth })`);
      check('The control opens the explanation', opened.open && opened.height > 30 && opened.side, opened);
      for (const item of await axErrors(session, sessionId, [['radiogroup', 'Do you live in this city?'], ['radio', 'Yes'], ['button', 'Remove the answer: Did you have a card of this library before?']], where)) {
        check(`The accessibility tree has ${item.role} ${item.name}`, item.ok, item.name);
      }
      if (mode === 'forced-colors') {
        const colors = await page(`(() => { const [first, second] = parts('earlier_card', 'choice').map((node) => getComputedStyle(node)); return { selected: second.backgroundColor, other: first.backgroundColor }; })()`);
        check('In forced colors, a system color shows the selected choice', colors.selected !== colors.other, colors);
      }
    }
    // Enter on the control of the explanation opens it. Enter in the number input sends the form (review of PR 394).
    // The page has a number field, so its docs panel has a part for each component of this check.
    where = `${INPUTS_PAGE}, a number with a long explanation`;
    await open(session, sessionId, `${base}/${INPUTS_PAGE}`, problems);
    await waitFor(() => page('forms.length === 1 && Boolean(forms[0].fill)'), Boolean);
    await page(`(() => {
      const fill = structuredClone(forms[0].fill);
      fill.data.compact = true;
      const node = document.createElement('mu-editable-form');
      node.id = 'enter';
      node.action = { tool: 'library.save_count', title: fill.data.title, label: fill.data.submit_label, editable: { count: 'How many books?' } };
      node.actor = forms[0].actor;
      fill.data.fields = [{ component: 'number-field', version: '1.1.0', data: { name: 'count', label: 'How many books?', value: 3, explanation: 'Count each book. '.repeat(20).trim() } }];
      node.fill = fill;
      window.sent = 0;
      node.addEventListener('mu-action', (event) => { event.stopPropagation(); window.sent += 1; });
      document.getElementById('main').append(node);
      node.shadowRoot.querySelector('mu-number-field').shadowRoot.querySelector('summary').focus();
      return true;
    })()`);
    const number = () => page(`(() => { const root = document.getElementById('enter').shadowRoot.querySelector('mu-number-field').shadowRoot;
      return { open: root.querySelector('details').open, sent: window.sent, focus: root.activeElement?.localName ?? '' }; })()`);
    await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
    const opened = await waitFor(number, (value) => value.open);
    check('Enter on the control of the explanation opens it and sends nothing', opened.open && opened.sent === 0 && opened.focus === 'summary', opened);
    await page("(document.getElementById('enter').shadowRoot.querySelector('mu-number-field').shadowRoot.querySelector('input').focus(), true)");
    await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
    const sent = await waitFor(number, (value) => value.sent > 0);
    check('Enter in the number input sends the form one time', sent.sent === 1, sent);
  } catch (error) {
    check('Read the compact question checks', false, String(error));
  } finally {
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setEmulatedMedia', { features: modes.light });
  }
  return steps;
}
