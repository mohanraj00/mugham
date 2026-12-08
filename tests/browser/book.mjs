// The book example pages. Run with the guide browser helpers.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluate, newPage, open, pageRules, serve, sleep, startChrome } from '../../tools/browser_check.mjs';
import { waitFor } from './wait.js';

const example = new URL('../../examples/book/', import.meta.url);
const fixture = (name) => readFileSync(new URL(name, example), 'utf8').trimEnd();

function readDesk() {
  const answer = document.getElementById('answer');
  const card = answer?.querySelector('mu-card');
  if (!card?.dataset.state) return null;
  const root = card.shadowRoot;
  return {
    question: answer.firstElementChild.textContent,
    state: card.dataset.state,
    title: root.querySelector('[part="title"]')?.textContent,
    author: root.querySelector('[part="authorship"]')?.textContent,
    text: root.textContent,
    speaker: document.getElementById('speaker')?.textContent,
    intro: document.getElementById('message-text')?.textContent,
  };
}

function tryUntrustedInput(output) {
  const card = document.querySelector('#answer > mu-card');
  const original = card.fill;
  card.fill = { ...original, data: { ...original.data, summary: output } };
  const literal = card.shadowRoot.textContent.includes(output) && !card.shadowRoot.querySelector('a');

  card.fill = { ...original, data: { ...original.data, title: 6 } };
  const root = card.shadowRoot;
  const status = root.querySelector('[role="status"]')?.textContent;
  const detail = root.querySelector('details > div')?.textContent;
  const refused = card.dataset.state === 'refused';
  card.fill = original;
  return { literal, refused, status, detail, restored: card.dataset.state === 'default' };
}

async function tryOtherActor() {
  const { showMessage } = await import('/examples/book/04-loan-desk.js');
  const article = document.getElementById('message');
  const card = document.getElementById('loan-card');
  const envelope = {
    envelope: 1, agui: '1.0', messageId: 'loan-answer-1', state: 'final',
    parts: [{ type: 'text', text: 'Here is the return date for this loan.' }, { type: 'component', format: 2, fill: card.fill }],
  };
  const actor = card.actor;
  showMessage({ ...envelope, actor: { type: 'human', id: 'reader' } });
  const result = { hidden: article.hidden, status: document.getElementById('message-status').textContent };
  showMessage({ ...envelope, actor });
  return result;
}

function readConversation() {
  const thread = document.getElementById('loan-thread');
  if (thread?.state !== 'ended') return null;
  const list = thread.shadowRoot.querySelector('[part="list"]');
  return {
    heading: document.getElementById('question').textContent,
    items: [...list.children].map((item) => {
      const card = item.querySelector('mu-card')?.shadowRoot;
      return {
        name: item.querySelector('article').getAttribute('aria-label'),
        state: item.dataset.state,
        partial: item.querySelector('[part="state"]')?.textContent,
        text: item.querySelector('.text')?.textContent,
        card: card?.textContent,
        source: card?.querySelector('[part="citation"]')?.textContent,
        producer: item.querySelector('[part="producer"]')?.textContent,
      };
    }),
  };
}

async function refuseConversationItem(number) {
  const thread = document.getElementById('loan-thread');
  let event;
  if (number === '05') {
    event = { type: 'TEXT_MESSAGE_START', messageId: 'missing-actor' };
  } else if (number === '07') {
    const { citedAnswer } = await import('/examples/book/07-cited-card.js');
    event = structuredClone(citedAnswer);
    const citation = event.content.fill.slots.citation;
    citation.locator = citation.locator.replace('https:', 'http:');
  } else {
    const { question } = await import('/examples/book/05-events.js');
    event = structuredClone(question[0]);
    event.messageId = 'wrong-producer';
    event.metadata.mugham.producer = thread.messages[1].producer;
  }
  await thread.read([event]);
  const item = thread.shadowRoot.querySelector('[part="list"]').lastElementChild;
  return {
    name: item.querySelector('article').getAttribute('aria-label'),
    state: item.dataset.state,
    reason: item.querySelector('[part="reason"]')?.textContent,
    detail: item.querySelector('details > div')?.textContent,
    hasCard: Boolean(item.querySelector('mu-card')),
    hasProducer: Boolean(item.querySelector('[part="producer"]')),
  };
}

function openLocalRecord() {
  const thread = document.getElementById('loan-thread');
  const source = document.getElementById('loan-source');
  const button = thread.shadowRoot.querySelector('mu-card').shadowRoot.querySelector('[part="open"]');
  const before = source.textContent;
  let opens = 0;
  const originalOpen = window.open;
  try {
    window.open = () => { opens += 1; };
    button.click();
    return { before, after: source.textContent, opens };
  } finally {
    window.open = originalOpen;
  }
}

async function checkConversation(number, evaluatePage, sleep, step) {
  const read = () => evaluatePage(`(${readConversation})()`);
  const wait = () => waitFor(read, Boolean, { retries: 100, pause: () => sleep(50) });
  const view = await wait();
  step('the question from the person precedes the answer from the agent', view?.heading === 'Loan conversation'
    && view.items[0]?.name === 'Message from Loan reader, Person' && view.items[1]?.name === 'Message from Loan helper, Agent', view);
  if (!view) return;

  if (number === '06') {
    const initial = view.items[1];
    step('a source can end with the explanation still marked Partial', initial?.state === 'partial'
      && initial.partial === 'Partial' && initial.text === 'Tide tables is due ', initial);
    await evaluatePage(`document.getElementById('finish-answer').click()`);
    const finished = await wait();
    step('the end event finishes the text and the card follows it', finished?.items[1]?.state === 'final'
      && !finished.items[1].partial && finished.items[1].text === 'Tide tables is due on 6 May 2026.'
      && finished.items[2]?.card?.includes('Due: 2026-05-06'), finished);
    return;
  }

  if (number === '07') {
    const record = await evaluatePage(`(${openLocalRecord})()`);
    step('the cited card opens its local record', view.items.at(-1)?.source === 'Source: Loan register, record L-1'
      && record.before === '' && record.after === 'Fixture record L-1: Tide tables is due on 6 May 2026.' && record.opens === 0, record);
  }
  if (number === '08') {
    const [question, explanation, card] = view.items;
    step('one helper has separate text and card producer records', !question?.producer
      && explanation?.producer === 'Producer: Desk text fixture, Sample text model 1, Loan register 2026-05-01'
      && card?.name === 'Message from Loan helper, Agent'
      && card.producer === 'Producer: Desk card fixture, Sample card model 1, Loan register 2026-05-01', view);
  }

  const refusal = await evaluatePage(`(${refuseConversationItem})(${JSON.stringify(number)})`);
  if (number === '07') {
    step('a non-HTTPS locator refuses the card and keeps the agent message final', refusal.name === 'Message from Loan helper, Agent'
      && refusal.state === 'final' && !refusal.hasCard
      && refusal.reason === 'This content did not show because it did not match the rules of the application.'
      && refusal.detail.startsWith('card: slots.citation.locator: does not agree with the pattern'), refusal);
  } else {
    step('the thread shows the expected whole-message refusal', refusal.name === 'Refused message' && refusal.state === 'refused'
      && !refusal.hasProducer && refusal.reason === fixture(`${number}-refusal.txt`), refusal);
  }
}

async function tryRenewal(number, badFills) {
  const renew = document.querySelector('#renewal > mu-action-button');
  if (!renew) return null;
  const part = (name) => renew.shadowRoot.querySelector(`[part="${name}"]`);
  const status = () => part('status').textContent;
  const button = () => part('button');
  const requests = [];
  renew.addEventListener('mu-action', (event) => requests.push(event.detail));
  const original = renew.fill;
  const details = badFills.map((value) => {
    renew.fill = value;
    return { refused: renew.dataset.state === 'refused' && !button(), detail: renew.shadowRoot.querySelector('details > div')?.textContent };
  });
  if (details.length) renew.fill = original;

  let confirm;
  if (number === '11') {
    button().click();
    const group = part('confirm');
    const cancel = part('cancel');
    confirm = { message: group?.getAttribute('aria-label'), focusesCancel: renew.shadowRoot.activeElement === cancel };
    cancel?.click();
    confirm.canceled = requests.length === 0 && !part('confirm');
    button().click();
    part('confirm')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    confirm.escaped = requests.length === 0 && !part('confirm');
    button().click();
    confirm.unsent = requests.length === 0;
    part('accept')?.click();
  } else {
    button()?.click();
  }
  const pending = status();
  await Promise.resolve();
  const afterFirst = status();
  if (number !== '09') {
    part('retry')?.click();
    await Promise.resolve();
  }
  const events = [...document.querySelectorAll('#renewal-events li')].map((item) => item.textContent);
  return { details, confirm, pending, afterFirst, events, requests, done: status(), reference: part('reference')?.textContent };
}

async function tryNote() {
  const form = document.querySelector('#note-editor > mu-editable-form');
  if (!form) return null;
  const field = form.shadowRoot.querySelector('mu-field');
  const input = field.shadowRoot.querySelector('[part="input"]');
  const group = field.shadowRoot.querySelector('[part="edit-type"]');
  const submit = () => form.shadowRoot.querySelector('form').requestSubmit();
  const status = () => form.shadowRoot.querySelector('[part="status"]').textContent;
  const requests = [];
  form.addEventListener('mu-action', (event) => requests.push(event.detail));
  const startsHidden = group.hidden;
  input.value = 'Return to shelf C.';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  const opensOnChange = !group.hidden;
  submit();
  const refused = requests.length === 0 && field.shadowRoot.querySelector('[part="reason"]').textContent === 'Choose an edit type.';
  [...group.querySelectorAll('input')].find((radio) => radio.value === 'correction')?.click();
  submit();
  const pending = status();
  await Promise.resolve();
  return { startsHidden, opensOnChange, refused, requests, pending, done: status(), record: document.getElementById('edit-record').textContent };
}

function trySpacing() {
  const main = document.querySelector('main');
  const groups = {
    message: main.querySelector('#message.loan-group'),
    note: main.querySelector('.loan-group[aria-labelledby="note-heading"]'),
    card: main.querySelector('#loan-card').shadowRoot.querySelector('article'),
    form: main.querySelector('#note-editor mu-editable-form').shadowRoot.querySelector('form'),
  };
  const gaps = () => Object.fromEntries(Object.entries(groups)
    .map(([name, node]) => [name, parseFloat(getComputedStyle(node).rowGap)]));
  const withGap = (token, value) => {
    const previous = main.style.getPropertyValue(token);
    const priority = main.style.getPropertyPriority(token);
    main.style.setProperty(token, value);
    try {
      return gaps();
    } finally {
      if (previous) main.style.setProperty(token, previous, priority);
      else main.style.removeProperty(token);
    }
  };
  return {
    start: gaps(),
    space2: withGap('--mu-space-2', '0.625rem'),
    space3: withGap('--mu-space-3', '0.875rem'),
    rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
  };
}

function appearance(mode, density) {
  const choose = (id, value) => {
    const select = document.getElementById(id);
    select.value = value;
    select.dispatchEvent(new Event('change'));
  };
  choose('color-mode', mode);
  choose('density', density);
  const root = document.documentElement;
  const renew = document.querySelector('#renewal mu-action-button').shadowRoot.querySelector('[part="button"]');
  return {
    mode: root.getAttribute('data-mu-mode'), scheme: getComputedStyle(root).colorScheme,
    gap: parseFloat(getComputedStyle(document.getElementById('message')).rowGap),
    page: getComputedStyle(document.body).backgroundColor,
    coarse: matchMedia('(pointer: coarse)').matches,
    target: parseFloat(getComputedStyle(renew).minHeight),
    label: renew.textContent,
    rem: parseFloat(getComputedStyle(root).fontSize),
  };
}

async function checkAccess(session, sessionId, evaluatePage, sleep, step) {
  const media = (...features) => session.send('Emulation.setEmulatedMedia', { features }, sessionId);
  const press = async (key, windowsVirtualKeyCode) => {
    const event = { key, code: key, windowsVirtualKeyCode };
    await session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...event }, sessionId);
    await session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event }, sessionId);
  };
  try {
    await media({ name: 'forced-colors', value: 'active' });
    await evaluatePage(`document.querySelector('a[href="#renewal-heading"]').focus()`);
    await press('Enter', 13);
    const heading = await waitFor(() => evaluatePage('document.activeElement.id'), (id) => id === 'renewal-heading',
      { retries: 20, pause: () => sleep(25) });
    await press('Tab', 9);
    const focus = await evaluatePage(`(() => {
      const active = document.activeElement?.shadowRoot?.activeElement;
      if (!active) return null;
      const style = getComputedStyle(active);
      return { label: active.textContent, visible: active.matches(':focus-visible'), outline: style.outlineStyle, width: style.outlineWidth };
    })()`);
    step('the skip link reaches Loan actions and the next Tab shows a focus outline in forced colors', heading === 'renewal-heading'
      && focus?.label === 'Renew' && focus.visible && focus.outline === 'solid' && focus.width === '2px', { heading, focus });

    await media({ name: 'prefers-reduced-motion', value: 'reduce' });
    const view = await evaluatePage(`(() => {
      const renew = document.querySelector('#renewal mu-action-button').shadowRoot.querySelector('[part="button"]');
      const controls = [renew, document.getElementById('density')];
      return { label: renew.textContent, quiet: controls.every((control) => {
        const style = getComputedStyle(control);
        return [style.transitionDuration, style.animationDuration].join(',').split(',').every((value) => parseFloat(value) === 0);
      }) };
    })()`);
    step('reduced motion keeps the labels and removes the transition and animation durations', view.label === 'Renew' && view.quiet, view);
  } finally {
    await media();
  }
}

function readTable() {
  const table = document.querySelector('#loan-data mu-table');
  if (table?.dataset.state !== 'default') return null;
  return [...table.shadowRoot.querySelectorAll('tbody tr')].map((row) => row.textContent);
}

function tryLoanViews() {
  const card = document.querySelector('#loan-data mu-card');
  const cardRoot = card.shadowRoot;
  const figure = cardRoot.querySelector('[part="bound"]').textContent;
  const marker = cardRoot.querySelector('[part="model-mark"]').textContent;
  cardRoot.querySelector('[part="bound"] [part="open"]').click();
  const citation = document.getElementById('loan-count-source').textContent;
  const original = card.fill;
  card.fill = { ...original, data: { ...original.data,
    facts: [{ ...original.data.facts[0], data: { label: 'Open loans', value: '2' } }] } };
  const refusal = cardRoot.querySelector('details > div')?.textContent;
  card.fill = original;

  const root = document.querySelector('#loan-data mu-table').shadowRoot;
  const select = (name, value) => {
    const control = root.querySelector(`[part="${name}"]`);
    control.value = value;
    control.dispatchEvent(new Event('change'));
  };
  root.querySelector('[part="page-next"]').click();
  const next = root.querySelector('tbody').textContent;
  select('filter', 'Open');
  select('group', 'status');
  root.querySelector('[part="expand"]').click();
  return { figure, marker, citation, refusal, next, group: root.querySelector('[part="group-toggle"]').getAttribute('aria-label'),
    details: root.querySelector('tbody dl').textContent, filtered: root.querySelector('tbody').textContent };
}

async function checkData(number, session, sessionId, evaluatePage, sleep, step) {
  const rows = await waitFor(() => evaluatePage(`(${readTable})()`), Boolean, { retries: 100, pause: () => sleep(50) });
  step('the register shows the first two loans in order by date', rows?.length === 2
    && rows[0].includes('Shelf atlas.') && rows[1].includes('Tide tables'), rows);
  if (!rows) return;
  if (number === '13') {
    const view = await evaluatePage(`(${tryLoanViews})()`);
    step('the count is distinct from model text and a literal is refused', view.figure.includes('2')
      && view.marker === 'Model text' && view.citation === 'Open loans in the fixture: L-1 and L-3.'
      && view.refusal === 'card: data.facts[0].data.value: this field takes only a value that the page bound, as { "bind": "<name>" }', view);
    step('the table can page, filter, group and expand', view.next.includes('River maps') && view.group === 'Open (2 rows)'
      && view.details.includes('Title') && !view.filtered.includes('Shelf atlas'), view);
  } else if (number === '14') {
    const point = await evaluatePage(`(() => {
      const button = document.querySelector('#loan-data mu-table').shadowRoot.querySelector('[part="follow-up"]');
      button.scrollIntoView({ block: 'center', inline: 'center' });
      const { x, y, width, height } = button.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    })()`);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await session.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }, sessionId);
    }
    const sent = await waitFor(() => evaluatePage(`document.getElementById('sent-parts').textContent`),
      Boolean, { retries: 100, pause: () => sleep(50) });
    const data = sent ? JSON.parse(sent) : null;
    const marked = await evaluatePage(`document.getElementById('row-thread').shadowRoot
      .querySelector('[aria-label="Value from the row: title"]')?.textContent`);
    step('a real row press sends the page template with a distinct title value', marked === 'Shelf atlas. Show all loans.'
      && data?.values.title === marked && data?.parts[0].kind === 'template' && data?.parts[1].kind === 'value'
      && data?.ref.row === 'L-2', data);
  } else {
    const readSaved = () => evaluatePage(`(() => {
      const root = document.getElementById('saved-status').shadowRoot;
      const words = (part) => root.querySelector('[part="' + part + '"]')?.textContent;
      return { state: words('state'), checked: words('checked'), reason: words('reason'),
        loan: document.getElementById('saved-loan').textContent };
    })()`);
    const initial = await waitFor(readSaved, (view) => view?.state === 'Ready', { retries: 100, pause: () => sleep(50) });
    await evaluatePage(`document.getElementById('check-later').click()`);
    const later = await waitFor(readSaved, (view) => view?.state === 'Stale', { retries: 100, pause: () => sleep(50) });
    step('the clock makes the saved loan stale and keeps its checked time', initial?.state === 'Ready'
      && initial.checked === 'Checked: 2026-05-01T10:00:00Z' && later?.state === 'Stale'
      && later.checked === 'Last checked: 2026-05-01T10:00:00Z' && later.reason === 'The data is older than the limit.'
      && initial.loan === 'Tide tables: due 2026-05-06' && later.loan === initial.loan, { initial, later });
  }
}

function tryAdaptiveAnswer() {
  const area = document.getElementById('adaptive-area');
  const result = document.getElementById('adaptive-result');
  const fixed = document.getElementById('adaptive-source');
  const fallback = area.firstElementChild;
  document.getElementById('try-refused').click();
  const firstError = result.textContent;
  const keptFallback = area.firstElementChild === fallback;

  document.getElementById('show-answer').click();
  const accepted = [...area.children];
  const titles = [...area.querySelectorAll('mu-card')].map((card) => card.fill.data.title);
  const success = result.textContent === '';
  document.getElementById('try-refused').click();
  return { firstError, keptFallback, titles, success, lastError: result.textContent,
    keptAnswer: accepted.length === area.children.length
      && accepted.every((node, index) => area.children[index] === node),
    keptSource: fixed?.isConnected && fixed.textContent === 'Source: Loan register fixture.',
    scores: [...document.querySelectorAll('#case-results li')].map((item) => item.textContent) };
}

function collectControls() {
  const selector = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [contenteditable="true"]';
  const controls = [];
  function walk(root) {
    for (const node of root.querySelectorAll('*')) {
      if (node.matches(selector) && node.checkVisibility({ visibilityProperty: true })
        && node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0) controls.push(node);
      if (node.shadowRoot) walk(node.shadowRoot);
    }
  }
  walk(document);
  window.bookControls = controls;
  return controls.map((node) => node.getAttribute('aria-label') || node.textContent.trim()
    || node.labels?.[0]?.textContent.trim() || node.getAttribute('part') || node.localName);
}

function inspectControl(index, phase) {
  const node = window.bookControls[index];
  if (!node?.isConnected) return null;
  if (phase === 'place') node.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  if (phase === 'focus') node.focus({ preventScroll: true, focusVisible: true });
  const box = node.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  let hit = document.elementFromPoint(x, y);
  while (hit?.shadowRoot) {
    const child = hit.shadowRoot.elementFromPoint(x, y);
    if (!child || child === hit) break;
    hit = child;
  }
  const width = document.documentElement.clientWidth;
  const style = getComputedStyle(node);
  return { x, y, width: innerWidth, fits: box.left >= -1 && box.right <= width + 1 && y >= 0 && y < innerHeight,
    hovered: node.matches(':hover'), hit: hit === node || node.contains(hit), disabled: node.matches(':disabled'),
    focused: node.getRootNode().activeElement === node, focusVisible: node.matches(':focus-visible'),
    ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 };
}

async function checkControls(session, sessionId, run, step, stage) {
  const controls = await run(`(${collectControls})()`);
  const problems = [];
  for (const [index, name] of controls.entries()) {
    const inspect = (phase) => run(`(${inspectControl})(${index}, ${JSON.stringify(phase)})`);
    const at = await inspect('place');
    if (!at) {
      problems.push({ name, at });
      continue;
    }
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId);
    const hover = await inspect('hover');
    await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }, sessionId);
    const focus = await inspect('focus');
    if (!(at.width === 375 && at.fits && hover?.fits && hover.hovered && hover.hit && focus?.fits
      && (focus.disabled ? !focus.focused : focus.focused && focus.focusVisible && focus.ring))) {
      problems.push({ name, at, hover, focus });
    }
  }
  step(`${stage} controls fit at 375 px and pass hover and focus checks`,
    controls.length > 0 && problems.length === 0, { count: controls.length, problems });
}

function showDeskControls(stage) {
  const part = (root, name) => root?.querySelector(`[part="${name}"]`);
  const renewal = document.querySelector('#renewal mu-action-button');
  const renew = renewal?.shadowRoot;
  if (stage === 'bad-card') {
    const card = document.querySelector('#answer mu-card');
    card.fill = { ...card.fill, data: { ...card.fill.data, title: 6 } };
  }
  if (stage === 'bad-button') {
    renewal.fill = { ...renewal.fill, data: { ...renewal.fill.data, label: 'View return date' } };
  }
  if (stage === 'confirm') part(renew, 'button')?.click();
  if (stage === 'pending') (part(renew, 'accept') ?? part(renew, 'button'))?.click();
  if (stage === 'edit') {
    const form = document.querySelector('#note-editor mu-editable-form')?.shadowRoot;
    const input = part(form?.querySelector('mu-field')?.shadowRoot, 'input');
    if (input) {
      input.value = 'Return to shelf C.';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  if (stage === 'queue') part(document.querySelector('#queued-renewal mu-action-button')?.shadowRoot, 'button')?.click();
  if (stage === 'next page' || stage === 'group') {
    const root = document.querySelector('#loan-data mu-table')?.shadowRoot;
    if (stage === 'next page') part(root, 'page-next')?.click();
    const select = part(root, 'group');
    if (stage === 'group' && select) {
      select.value = 'status';
      select.dispatchEvent(new Event('change'));
      part(root, 'expand')?.click();
    }
  }
  if (stage === 'details') {
    const walk = (root) => {
      for (const node of root.querySelectorAll('*')) {
        if (node.matches('details') && node.checkVisibility()) node.open = true;
        if (node.shadowRoot) walk(node.shadowRoot);
      }
    };
    walk(document.querySelector('main'));
  }
}

async function checkProduction(number, run, reopen, sleep, step) {
  const wait = (read, matches) => waitFor(() => run(read), matches, { retries: 100, pause: () => sleep(50) });
  const click = (id) => run(`document.getElementById(${JSON.stringify(id)}).click()`);
  const beginRenewal = () => run(`document.querySelector('#queued-renewal mu-action-button').shadowRoot.querySelector('[part="button"]').click()`);
  const queueStatus = `document.getElementById('pending-actions').shadowRoot.querySelector('[part="summary"]').textContent`;
  const actionStatus = `document.querySelector('#queued-renewal mu-action-button').shadowRoot.querySelector('[part="status"]').textContent`;
  const queued = async () => {
    await beginRenewal();
    return wait(queueStatus, (view) => view === '1 pending.');
  };
  if (number === '22') {
    const waiting = await queued();
    const before = await run(actionStatus);
    await click('age-queue');
    const refused = await wait(actionStatus, (view) => view.startsWith('Not done:'));
    step('an offline action stays pending and the age limit refuses an unsent action', waiting === '1 pending.'
      && before === 'Pending: Waiting for a connection.'
      && refused === 'Not done: The action waited too long. The device did not send it.', { waiting, before, refused });
    await reopen();
    await queued();
    await click('go-online');
    const done = await wait(actionStatus, (view) => view.startsWith('Done:'));
    step('only the receipt shows Done and the queue becomes empty', done === 'Done: Return River maps by 2026-05-26.'
      && await run(queueStatus) === 'No pending actions.', done);
  } else if (number === '23') {
    const answer = `document.getElementById('session-thread').shadowRoot.querySelector('[part="list"]').textContent`;
    const first = await wait(answer, (view) => view.includes('Reader A'));
    await queued();
    await click('switch-reader');
    const second = await wait(answer, (view) => view.includes('Reader B'));
    await click('deliver-answer');
    const notice = await run(`document.getElementById('session-result').textContent`);
    step('the new reader has no old queue entry and the old answer is discarded', first.includes('Reader A') && second.includes('Reader B')
      && !second.includes('Reader A') && await run(queueStatus) === 'No pending actions.'
      && notice === 'The kit discarded a late stream result.' && !(await run(answer)).includes('Reader A'), { first, second, notice });
  } else if (number === '24') {
    const verified = `document.getElementById('verified-thread').shadowRoot`;
    await click('omit-hook');
    const error = await wait(`${verified}.querySelector('[part="reason"]')?.textContent`, Boolean);
    await click('check-writer');
    const answer = await wait(`${verified}.querySelector('[data-state="final"]')?.textContent`, Boolean);
    step('a missing hook refuses the claim and the trusted actor passes', error === 'Actor check failed.'
      && answer?.includes('Loan helper') && answer.includes('The register lists the due date for each loan.'), { error, answer });
  } else {
    const choose = (version) => run(`(() => {
      const select = document.getElementById('fill-version');
      select.value = ${JSON.stringify(version)};
      select.dispatchEvent(new Event('change'));
      const card = document.getElementById('version-card');
      return { state: card.dataset.state, text: card.shadowRoot.textContent,
        detail: card.shadowRoot.querySelector('details > div')?.textContent };
    })()`);
    const earlier = await choose('1.0.0');
    const patch = await choose('1.1.9');
    const later = await choose('1.2.0');
    step('a previous minor and a different patch pass but a later minor fails', [earlier, patch].every(({ state, text }) =>
      state === 'default' && text.includes('Due: 2026-05-06')) && later.state === 'refused'
      && later.detail === 'card: version: must have the major version 1 and a minor version of 1 maximum', { earlier, patch, later });
  }
}

export async function bookChecks(session, sessionId, base, { evaluate, open, sleep, pageRules }) {
  const steps = [];
  const evaluatePage = (expression) => evaluate(session, sessionId, expression);
  const read = () => evaluatePage(`(${readDesk})()`);
  await session.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: false }, sessionId);
  for (const number of Array.from({ length: 25 }, (_, index) => String(index + 1).padStart(2, '0'))) {
    const page = `examples/book/${number}-loan-desk.html`;
    const step = (name, ok, detail) => steps.push({ page, step: name, ok: Boolean(ok), detail: JSON.stringify(detail) });
    const reopen = () => open(session, sessionId, `${base}/${page}`);
    await reopen();
    await waitFor(() => evaluatePage(`Boolean(document.querySelector('body > header.examples-frame'))`), Boolean,
      { retries: 100, pause: () => sleep(50) });
    await checkControls(session, sessionId, evaluatePage, step, 'Initial');
    if (number === '03') {
      await evaluatePage(`(${showDeskControls})('details')`);
      await checkControls(session, sessionId, evaluatePage, step, 'Initial refusal details');
    }
    if (Number(number) >= 5 && Number(number) <= 8) {
      await checkConversation(number, evaluatePage, sleep, step);
      await evaluatePage(`(${showDeskControls})('details')`);
      await checkControls(session, sessionId, evaluatePage, step, 'After the conversation');
      steps.push(...await pageRules(session, sessionId, page));
      continue;
    }
    const desk = await waitFor(read, Boolean, { retries: 100, pause: () => sleep(50) });
    step('the page shows its question and a card', desk?.question === 'When must I return Tide tables?', desk);
    if (!desk) continue;

    if (number === '01') {
      step('the card shows the answer and author', desk.title === 'Tide tables' && desk.text.includes('Return this book by 6 May 2026.')
        && desk.author === 'Author: Loan helper (agent, loan-helper)', desk);
      const [, output] = fixture('01-unsafe-example.txt').split('\n\n');
      const [status, detail] = fixture('01-errors.txt').split('\n\n');
      const result = await evaluatePage(`(${tryUntrustedInput})(${JSON.stringify(output)})`);
      step('the false link stays text', result.literal, result);
      step('the card shows the exact refusal for a number and accepts the restored title',
        result.refused && result.restored && result.status === status && result.detail === detail, result);
    } else if (number === '02') {
      step('the card shows the declared return date', desk.title === 'Tide tables' && desk.text.includes('Due: 2026-05-06'), desk);
    } else if (number === '03') {
      const readCorrection = `document.getElementById('correction').textContent`;
      const hint = await evaluatePage(readCorrection);
      const codes = await evaluatePage(`document.getElementById('codes').textContent`);
      step('the card refuses the first fill and the page shows its codes and correction',
        desk.state === 'refused' && codes === 'missing-required, invalid-format' && hint === fixture('03-correction.txt'), { desk, codes, hint });
      await evaluatePage(`document.getElementById('repair').click()`);
      const corrected = await read();
      step('the corrected fill shows the date and clears the correction', corrected?.state === 'default'
        && corrected.text.includes('Due: 2026-05-06') && await evaluatePage(readCorrection) === '', corrected);
    } else if (number === '04') {
      step('the message shows the actor and both parts', desk.speaker === 'Agent: Loan helper'
        && desk.intro === 'Here is the return date for this loan.' && desk.text.includes('Due: 2026-05-06'), desk);
      const result = await evaluatePage(`(${tryOtherActor})()`);
      step('a different actor refuses the whole message', result.hidden && result.status === 'Refused message. Actor check failed.', result);
    } else if (number === '12') {
      const result = await evaluatePage(`(${tryNote})()`);
      const [request] = result?.requests ?? [];
      const [edit] = request?.edits ?? [];
      step('the form waits for an edit type and sends the old value, new value and editor', result?.startsHidden
        && result.opensOnChange && result.refused && result.requests.length === 1 && edit?.type === 'correction'
        && edit.field === 'note' && edit.old_value === 'Return to shelf B.' && edit.new_value === 'Return to shelf C.'
        && edit.actor.id === 'desk-reader' && JSON.parse(result.record)[0].time === edit.time, result);
      step('the form shows Done after the receipt', result?.pending === 'Pending' && result.done === 'Done: The loan note was saved.', result);
    } else if (['13', '14', '15'].includes(number)) {
      await checkData(number, session, sessionId, evaluatePage, sleep, step);
    } else if (['16', '17', '18'].includes(number)) {
      const view = await evaluatePage(`(${tryAdaptiveAnswer})()`);
      const list = number === '16';
      const expected = list ? 'items: must be a list of 1 to 2 fills' : fixture('17-refusal.txt');
      step('a refusal keeps the fallback or the last valid answer', view.keptFallback && view.success && view.keptAnswer
        && view.firstError === expected && view.lastError === expected
        && (list ? view.titles.join(', ') === 'Return dates, Renewal' : view.titles.join(', ') === 'Loans at this desk' && view.keptSource),
      view);
      if (number === '18') {
        const scores = JSON.parse(fixture('18-case-scores.json'));
        step('the page displays the scores for both fixed trees', view.scores.length === 2
          && Object.entries(scores).every(([variant, score], index) => view.scores[index]
            === `Fixed ${variant} tree. Case score ${score.case_score}. Check score ${score.check_score}.`), view.scores);
      }
    } else if (number === '19') {
      const gaps = await evaluatePage(`(${trySpacing})()`);
      const shared = ['message', 'note', 'card'];
      step('the page groups and card use space-2 and the form uses space-3',
        shared.every((name) => gaps.start[name] === gaps.rem * 0.5
          && gaps.space2[name] === gaps.rem * 0.625 && gaps.space3[name] === gaps.start[name])
        && gaps.start.form === gaps.rem * 0.75 && gaps.space2.form === gaps.start.form
        && gaps.space3.form === gaps.rem * 0.875, gaps);
    } else if (number === '20') {
      const choose = (mode, density) => evaluatePage(`(${appearance})(${JSON.stringify(mode)}, ${JSON.stringify(density)})`);
      const light = await choose('light', 'comfortable');
      const compact = await choose('dark', 'compact');
      step('color mode changes the Slate palette and compact reduces the gap', light.scheme === 'light'
        && light.page === 'rgb(243, 245, 248)' && compact.scheme === 'dark' && compact.page === 'rgb(13, 17, 22)'
        && light.gap === light.rem * 0.5 && compact.gap === compact.rem * 0.375
        && light.label === 'Renew' && compact.label === light.label, { light, compact });
      try {
        await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }, sessionId);
        const comfortableTouch = await choose('', 'comfortable');
        const compactTouch = await choose('', 'compact');
        step('the coarse pointer keeps the same minimum in both densities', [comfortableTouch, compactTouch].every((view) =>
          view.coarse && view.target === view.rem * 2.75 && view.mode === null), { comfortableTouch, compactTouch });
      } finally {
        await session.send('Emulation.setTouchEmulationEnabled', { enabled: false }, sessionId);
      }
    } else if (Number(number) >= 22) {
      await checkProduction(number, evaluatePage, reopen, sleep, step);
    } else if (number === '21') {
      await checkAccess(session, sessionId, evaluatePage, sleep, step);
    } else {
      const badFills = number === '09' ? Object.values(JSON.parse(fixture('09-refusals.json'))) : [];
      const result = await evaluatePage(`(${tryRenewal})(${JSON.stringify(number)}, ${JSON.stringify(badFills)})`);
      step('the action sends its bound tool and shows Done after the receipt', result?.requests[0]?.tool === 'loan.renew'
        && result.requests[0].arguments.loan_id === 'L-1' && result.pending === 'Pending'
        && result.done === 'Done: Return Tide tables by 2026-05-20.' && result.reference === 'Reference: R-1', result);
      if (number === '09') {
        const expected = fixture('09-refusals.txt').split('\n\n');
        step('the exact refusal details explain the tool and label errors', result?.details.length === expected.length
          && result.details.every(({ refused, detail }, index) => refused && detail === expected[index]), result?.details);
      } else {
        const [first, retry] = result?.requests ?? [];
        step('a lost reply stays pending and the same key finds one renewal', result?.afterFirst === 'Pending: No receipt came back.'
          && result.requests.length === 2 && retry.id !== first.id && retry.key === first.key
          && result.events.filter((line) => line.startsWith('The service changed the return date')).length === 1
          && result.events.at(-1) === 'The service found the same key and returned receipt R-1.', result);
        if (number === '11') {
          const confirm = result?.confirm;
          step('the confirm step sends nothing until the person accepts', confirm?.message === 'Renew Tide tables for 14 more days?'
            && confirm.focusesCancel && confirm.canceled && confirm.escaped && confirm.unsent, confirm);
        }
      }
    }
    await evaluatePage(`(${showDeskControls})('details')`);
    await checkControls(session, sessionId, evaluatePage, step, 'After the chapter step');
    steps.push(...await pageRules(session, sessionId, page));

    if (number === '01' || Number(number) >= 9) {
      await reopen();
      const stages = [
        ...(number === '01' ? ['bad-card', 'details'] : []),
        ...(number === '09' ? ['bad-button', 'details'] : []),
        ...(Number(number) >= 11 ? ['confirm'] : []),
        ...(Number(number) >= 10 ? ['pending'] : []),
        ...(Number(number) >= 12 ? ['edit'] : []),
        ...((Number(number) >= 13 && Number(number) <= 18) || Number(number) >= 22 ? ['next page', 'group'] : []),
        ...(Number(number) >= 22 ? ['queue'] : []),
      ];
      for (const stage of stages) {
        if (stage === 'next page') {
          await waitFor(() => evaluatePage(`(${readTable})()`), Boolean, { retries: 100, pause: () => sleep(50) });
        }
        await evaluatePage(`(${showDeskControls})(${JSON.stringify(stage)})`);
        if (stage === 'queue') {
          await waitFor(() => evaluatePage(`document.querySelector('#pending-actions').shadowRoot.querySelector('[part="cancel"]') !== null`),
            Boolean, { retries: 100, pause: () => sleep(50) });
        }
        await checkControls(session, sessionId, evaluatePage, step, stage);
      }
    }
  }
  await session.send('Emulation.clearDeviceMetricsOverride', {}, sessionId);
  return steps;
}

async function main() {
  const profile = mkdtempSync(join(tmpdir(), 'mugham-book-'));
  let chrome;
  let server;
  let steps = [];
  const problems = [];
  try {
    server = await serve();
    const started = await startChrome(profile);
    chrome = started.chrome;
    const { session } = started;
    const { sessionId } = await newPage(session);
    session.listeners.push((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.exceptionThrown') {
        const { exceptionDetails } = message.params;
        problems.push(exceptionDetails.exception?.description ?? exceptionDetails.text);
      }
      if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') problems.push(message.params.entry.text);
    });
    for (const method of ['Page.enable', 'Runtime.enable', 'Log.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: true }, sessionId);
    const base = `http://127.0.0.1:${server.address().port}`;
    steps = await bookChecks(session, sessionId, base, { evaluate, open, sleep, pageRules });
  } catch (error) {
    problems.push(String(error.stack ?? error));
  } finally {
    if (chrome) chrome.kill();
    if (server) server.close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
  steps.push(...problems.map((detail) => ({ step: 'No browser error', ok: false, detail })));
  const passed = steps.length > 0 && steps.every(({ ok }) => ok);
  process.stdout.write(JSON.stringify({ passed, steps }, null, 2) + '\n', () => process.exit(passed ? 0 : 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
