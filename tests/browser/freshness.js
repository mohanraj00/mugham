// The browser checks of the freshness state (mohanraj00/mugham#354): each state in a thread, a card, a citation, a compose
// area and a dialog, the hold of a blocked action, the state unknown, a new snapshot, and a replay. The expected values
// come from docs/contracts/freshness.md and from the synthetic plan of examples/cards/saved-plan.js.
import { waitFor } from './wait.js';

const PAGE = 'examples/cards/saved-plan.html';
const NEEDS = 'Needs a check: The fee schedule changed on 2 May';
const HELD = 'Not permitted: The fee schedule changed on 2 May';

// The state of each view of the page.
function view() {
  const thread = document.querySelector('mu-thread').shadowRoot;
  const card = document.querySelector('mu-card');
  const area = document.querySelector('[data-mu-region="plan"]');
  const line = (root) => root?.querySelector('[part="freshness"]:not([hidden])')?.textContent ?? null;
  // A control that is not drawn yet gives null, so a wait can read again.
  const button = (element) => element && ({ disabled: element.shadowRoot.querySelector('button').getAttribute('aria-disabled'),
    status: element.shadowRoot.querySelector('.status')?.textContent ?? '' });
  const [send, print] = card.querySelectorAll('mu-action-button');
  return {
    messages: [...thread.querySelectorAll('li.message')].map((item) => ({ name: item.querySelector('article').getAttribute('aria-label'),
      line: line(item), freshness: item.dataset.freshness ?? null })),
    card: { name: card.shadowRoot.querySelector('article').getAttribute('aria-label'), line: line(card.shadowRoot),
      freshness: card.dataset.freshness ?? null, edge: getComputedStyle(card.shadowRoot.querySelector('article')).borderTopStyle },
    citation: { line: line(document.querySelector('mu-citation').shadowRoot),
      old: document.querySelector('mu-citation').shadowRoot.textContent.includes('https://example.org/fees/2028-03') },
    area: { description: area.getAttribute('aria-description'), line: line(area.previousElementSibling?.shadowRoot),
      freshness: area.dataset.freshness ?? null },
    send: button(send), print: button(print),
    areaSend: button(area.querySelector('mu-action-button')),
    threadSend: button(thread.querySelector('mu-action-button')),
  };
}

// Press each blocked control and count the action events that go out.
function pressBlocked() {
  let sent = 0;
  const count = () => { sent += 1; };
  document.addEventListener('mu-action', count, true);
  const thread = document.querySelector('mu-thread').shadowRoot;
  for (const element of [document.querySelector('mu-card mu-action-button'), document.querySelector('[data-mu-region] mu-action-button'),
    thread.querySelector('mu-action-button')]) element.shadowRoot.querySelector('button').click();
  document.removeEventListener('mu-action', count, true);
  return sent;
}

function press(label) {
  [...document.querySelectorAll('#controls button')].find((node) => node.textContent === label).click();
}

// The page gives a state that this kit does not know.
function unknown() {
  const card = document.querySelector('mu-card');
  let error = '';
  try {
    card.freshness = { state: 'stale', stated: '2028-05-02' };
  } catch (thrown) {
    error = `${thrown.name}: ${thrown.message}`;
  }
  const print = card.querySelector('mu-action-button:nth-of-type(2)');
  return { error, line: card.shadowRoot.querySelector('[part="freshness"]').textContent, freshness: card.dataset.freshness,
    print: print.shadowRoot.querySelector('button').getAttribute('aria-disabled'), record: card.freshness };
}

// A model sends the same fill again, with a freshness key in its metadata. The page state stays.
function snapshot() {
  const thread = document.querySelector('mu-thread');
  const fill = structuredClone(thread.messages.find((message) => message.messageId === 'm-send').parts[0].fill);
  thread.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'm-send', activityType: 'mugham.fill', replace: true,
    metadata: { mugham: { actor: { type: 'agent', id: 'plan-helper', name: 'Plan helper' }, freshness: { state: 'current', stated: '2028-05-03' } } },
    content: { format: 2, fill: { ...fill, data: { ...fill.data } } } });
}

// A record of the card, the thread message and the area, and the replay of each.
async function replays() {
  const { captureReplay } = await import('/src/replay/record.js');
  const { showReplay } = await import('/src/replay/show.js');
  const box = document.createElement('div');
  document.querySelector('main').append(box);
  // A card with actions has child elements, so the record of a fill uses the citation.
  const targets = [document.querySelector('mu-citation'), [document.querySelector('mu-thread'), { messageId: 'm-plan' }],
    document.querySelector('[data-mu-region="plan"]')];
  const result = [];
  for (const target of targets) {
    const [element, options] = Array.isArray(target) ? target : [target, {}];
    const { errors, record } = captureReplay(element, options);
    if (!record) {
      result.push({ errors: [...errors] });
      continue;
    }
    const shown = showReplay(box, record);
    const root = box.lastElementChild.shadowRoot;
    const lines = [...root.querySelectorAll('[part="freshness"]:not([hidden])')].map((node) => node.textContent);
    for (const element of root.querySelectorAll('*')) if (element.shadowRoot) {
      lines.push(...[...element.shadowRoot.querySelectorAll('[part="freshness"]:not([hidden])')].map((node) => node.textContent));
    }
    result.push({ freshness: record.freshness, state: shown.state, lines, blocked: JSON.stringify(record).includes('blocked') });
  }
  box.remove();
  return result;
}

// A card off the page, a replay that shows as text, and a session change, a sign-out and a move to another session.
async function edges() {
  const { captureReplay } = await import('/src/replay/record.js');
  const { showReplay } = await import('/src/replay/show.js');
  const { bindSession } = await import('/src/session.js');
  const statement = { state: 'needs_check', stated: '2028-05-02', reason: 'The fee schedule changed on 2 May' };
  const line = (element) => element.shadowRoot.querySelector('[part="freshness"]')?.textContent ?? null;
  const page = document.querySelector('mu-card');
  const fill = structuredClone(page.fill);
  const card = document.createElement('mu-card');
  card.actor = page.actor;
  card.fill = fill;
  card.freshness = statement;
  const off = { line: line(card), name: card.shadowRoot.querySelector('article').getAttribute('aria-label') };

  const box = document.createElement('div');
  document.querySelector('main').append(box);
  const citation = document.querySelector('mu-citation');
  const before = citation.freshness;
  citation.freshness = statement;
  const { record } = captureReplay(citation);
  citation.freshness = before;
  const shown = showReplay(box, record, { theme: 'another' });
  const root = box.lastElementChild.shadowRoot;
  const text = { state: shown.state, lines: [...root.querySelectorAll('[part="freshness"]')].map((node) => node.textContent),
    elements: root.querySelectorAll('mu-citation').length };
  box.remove();

  const session = (value) => {
    const place = document.createElement('div');
    document.querySelector('main').append(place);
    return { place, session: bindSession(place, { value }).session };
  };
  const held = (value) => {
    const one = session(value);
    const element = document.createElement('mu-card');
    one.place.append(element);
    element.actor = page.actor;
    element.fill = fill;
    element.freshness = statement;
    const cited = document.createElement('mu-citation');
    one.place.append(cited);
    cited.actor = citation.actor;
    cited.fill = structuredClone(citation.fill);
    cited.freshness = statement;
    return { ...one, element, cited };
  };
  const state = ({ element, cited }) => ({ card: element.freshness, cardLine: line(element), cardMark: element.dataset.freshness ?? null,
    citation: cited.freshness, citationLine: line(cited) });
  const changed = held('person-a');
  const atStart = state(changed);
  changed.session.change('person-b');
  const afterChange = state(changed);
  const ended = held('person-c');
  ended.session.end();
  const afterEnd = state(ended);
  const moved = held('person-d');
  const other = session('person-e');
  other.place.append(moved.element, moved.cited);
  const afterMove = state(moved);
  for (const item of [changed, ended, moved, other]) item.place.remove();

  // A grid in a card holds an edit while the card blocks its tool. A session change or a sign-out removes the state of
  // the card, and the reset of the person drops the edit, so no request goes out with the new session.
  // The grid is a test element and not a part of the example, so it stays in a closed shadow root, where the check of
  // the docs panel does not count it.
  const grid = async (end) => {
    const host = document.createElement('div');
    document.querySelector('main').append(host);
    const place = document.createElement('div');
    host.attachShadow({ mode: 'closed' }).append(place);
    const one = { place: host, session: bindSession(place, { value: 'person-f' }).session };
    const holder = document.createElement('mu-card');
    place.append(holder);
    holder.actor = page.actor;
    holder.fill = fill;
    holder.freshness = { ...statement, blocked: ['budget.set_cell'] };
    const element = document.createElement('mu-data-grid');
    element.slot = 'actions';
    holder.append(element);
    element.actor = page.actor;
    element.action = { tool: 'budget.set_cell', arguments: {}, title: 'Synthetic budget', rows: { rent: 'Rent' },
      columns: { jan: { label: 'January', type: 'number' } } };
    const requests = [];
    element.addEventListener('mu-action', (event) => requests.push(event.detail));
    element.fill = { component: 'data-grid', version: '1.0.0', slots: { authorship: page.actor }, data: { label: 'Synthetic budget',
      columns: [{ component: 'data-grid-column', version: '1.0.0', data: { key: 'jan', label: 'January', type: 'number' } }],
      rows: [{ component: 'data-grid-row', version: '1.0.0', data: { key: 'rent', label: 'Rent',
        cells: [{ component: 'number-cell', version: '1.0.0', data: { value: 900 } }] } }] } };
    const key = (name) => element.shadowRoot.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    element.shadowRoot.querySelector('tbody td').focus();
    key('Enter');
    element.shadowRoot.querySelector('input').value = '950';
    key('Enter');
    const heldEdit = requests.length;
    if (end) one.session.end();
    else one.session.change('person-g');
    await new Promise((done) => setTimeout(done, 50));
    const result = { held: heldEdit, sent: requests.length, card: holder.freshness };
    one.place.remove();
    return result;
  };
  const gridChange = await grid(false);
  const gridEnd = await grid(true);

  // A new snapshot that changes the fill of a card gives a new element. The new element keeps the state of the page.
  const thread = document.createElement('mu-thread');
  document.querySelector('main').append(thread);
  const message = (title) => ({ type: 'ACTIVITY_SNAPSHOT', messageId: 'm-card', activityType: 'mugham.fill', replace: true,
    metadata: { mugham: { actor: page.actor } }, content: { format: 2, fill: { ...fill, data: { ...fill.data, title } } } });
  thread.push({ type: 'RUN_STARTED', threadId: 'card-copy', runId: 'r-1' });
  thread.push(message('Cost plan, first copy'));
  await new Promise((done) => setTimeout(done, 50));
  const first = thread.shadowRoot.querySelector('mu-card');
  if (!first) return { off, text, atStart, afterChange, afterEnd, afterMove, gridChange, gridEnd, kept: null };
  first.freshness = statement;
  thread.push(message('Cost plan, second copy'));
  await new Promise((done) => setTimeout(done, 50));
  const second = thread.shadowRoot.querySelector('mu-card');
  const kept = { other: second !== first, title: second?.fill?.data.title ?? null, record: second?.freshness ?? null,
    line: second ? line(second) : null };
  thread.remove();
  return { off, text, atStart, afterChange, afterEnd, afterMove, gridChange, gridEnd, kept };
}

export async function freshnessChecks(session, sessionId, base, { evaluate, open, pageRules, axErrors }, problems) {
  const steps = [];
  const page = (code) => evaluate(session, sessionId, code);
  const read = () => page(`(${view})()`);
  await open(session, sessionId, `${base}/${PAGE}`, problems);
  const start = await waitFor(read, (value) => value.messages.length === 2 && value.send && value.print && value.areaSend && value.threadSend);
  steps.push({ page: PAGE, step: 'a view with no statement works as before: no line, no mark and no hold',
    ok: start.messages.every((item) => item.line === null && item.freshness === null && item.name === 'Message from Plan helper, Agent')
      && start.card.line === null && start.card.name === 'Cost plan of the chess club' && start.area.line === null
      && start.area.description === null && start.send.disabled === 'false' && start.threadSend.disabled === 'false'
      && start.areaSend.disabled === 'false',
    detail: JSON.stringify(start) });

  await page(`(${press})('The fee schedule changed')`);
  const needs = await read();
  const named = 'Message from Plan helper, Agent, Needs a check';
  steps.push({ page: PAGE, step: 'needs_check: the line and the name of each message, card and area',
    ok: needs.messages.every((item) => item.name === named && item.line.startsWith(NEEDS) && item.line.includes('Stated 2028-05-02')
      && item.freshness === 'needs_check')
      && needs.card.name === 'Cost plan of the chess club, Needs a check' && needs.card.line.startsWith(NEEDS)
      && needs.card.freshness === 'needs_check' && needs.card.edge === 'dashed'
      && needs.area.description === 'Needs a check' && needs.area.line.startsWith(NEEDS) && needs.area.freshness === 'needs_check',
    detail: JSON.stringify(needs) });
  steps.push({ page: PAGE, step: 'needs_check: a blocked tool is not active and shows the reason, and another tool stays active',
    ok: [needs.send, needs.areaSend, needs.threadSend].every(({ disabled, status }) => disabled === 'true' && status === HELD)
      && needs.print.disabled === 'false' && needs.print.status === '',
    detail: JSON.stringify(needs) });
  steps.push({ page: PAGE, step: 'needs_check: a press of each blocked control sends no action', ok: await page(`(${pressBlocked})()`) === 0 });
  for (const name of await axErrors(session, sessionId, [['article', named], ['article', 'Cost plan of the chess club, Needs a check']], PAGE)) {
    steps.push({ page: PAGE, step: `a screen reader reads ${name.name}`, ok: name.ok });
  }
  const dialog = await page(`(() => { document.querySelector('mu-card > button').click();
    const root = document.querySelector('mu-dialog').shadowRoot;
    const result = { line: root.querySelector('[part="freshness"]')?.textContent ?? null,
      described: root.querySelector('dialog').getAttribute('aria-describedby') };
    document.querySelector('mu-dialog').close();
    return result; })()`);
  steps.push({ page: PAGE, step: 'a dialog that a person opens in the card shows the line',
    ok: dialog.line?.startsWith(NEEDS) && dialog.described === 'freshness', detail: JSON.stringify(dialog) });

  await page(`(${snapshot})()`);
  const kept = await read();
  steps.push({ page: PAGE, step: 'a new snapshot with a freshness key in its metadata keeps the state of the page',
    ok: kept.messages[1].line?.startsWith(NEEDS) && kept.threadSend.disabled === 'true', detail: JSON.stringify(kept.messages) });

  await page(`(${press})('A new plan is ready')`);
  const replaced = await read();
  steps.push({ page: PAGE, step: 'replaced: the line gives the reason, the new result and an Open button',
    ok: replaced.card.line?.startsWith('Replaced: A new plan uses the fee schedule of May') && replaced.card.line.includes('New result: Cost plan of 9 May')
      && replaced.card.line.endsWith('Open') && replaced.card.name.endsWith(', Replaced') && replaced.send.disabled === 'true',
    detail: JSON.stringify(replaced.card) });
  steps.push({ page: PAGE, step: 'a replaced citation keeps the old locator and shows the new locator',
    ok: replaced.citation.old && replaced.citation.line?.includes('New locator: https://example.org/fees/2028-05'), detail: JSON.stringify(replaced.citation) });

  const records = await page(`(${replays})()`);
  steps.push({ page: PAGE, step: 'a replay of the citation, the message and the area keeps the state, with no blocked tools',
    ok: records.length === 3 && records.every((item) => item.state === 'full' && !item.blocked && item.lines.some((text) => text.startsWith('Replaced: ')))
      && records[0].freshness?.[0]?.at === 'content.fill' && records[1].freshness?.[0]?.at === 'content' && records[2].freshness?.[0]?.at === 'content',
    detail: JSON.stringify(records) });

  const edge = await page(`(${edges})()`);
  steps.push({ page: PAGE, step: 'a card that is not on the page gets the line and the name of its state',
    ok: edge.off.line?.startsWith(NEEDS) && edge.off.name === 'Cost plan of the chess club, Needs a check', detail: JSON.stringify(edge.off) });
  steps.push({ page: PAGE, step: 'a replay that shows a citation as text keeps the line of its state',
    ok: edge.text.state === 'partial' && edge.text.elements === 0 && edge.text.lines.length === 1 && edge.text.lines[0].startsWith(NEEDS),
    detail: JSON.stringify(edge.text) });
  const gone = (value) => value.card === null && value.cardLine === null && value.cardMark === null && value.citation === null
    && value.citationLine === null;
  steps.push({ page: PAGE, step: 'a session change, a sign-out and a move to another session remove the state of a card and a citation',
    ok: edge.atStart.cardLine?.startsWith(NEEDS) && edge.atStart.citationLine?.startsWith(NEEDS)
      && gone(edge.afterChange) && gone(edge.afterEnd) && gone(edge.afterMove),
    detail: JSON.stringify(edge) });
  steps.push({ page: PAGE, step: 'a session change and a sign-out send no held grid edit of the person before',
    ok: [edge.gridChange, edge.gridEnd].every((item) => item.held === 0 && item.sent === 0 && item.card === null),
    detail: JSON.stringify([edge.gridChange, edge.gridEnd]) });
  steps.push({ page: PAGE, step: 'a new snapshot that changes the fill of a card keeps the state of the page',
    ok: edge.kept?.other && edge.kept.title === 'Cost plan, second copy' && edge.kept.record?.state === 'needs_check'
      && edge.kept.line?.startsWith(NEEDS), detail: JSON.stringify(edge.kept) });

  const strange = await page(`(${unknown})()`);
  steps.push({ page: PAGE, step: 'an unknown state throws, shows the state unknown and holds each action',
    ok: strange.error === 'TypeError: freshness.state: must be current, needs_check or replaced'
      && strange.line === 'Not known if current: The page gave a state that this kit does not know.' && strange.freshness === 'unknown'
      && strange.print === 'true' && strange.record === null, detail: JSON.stringify(strange) });

  await page(`(${press})('Remove the statement')`);
  const cleared = await read();
  steps.push({ page: PAGE, step: 'with no statement, each line, mark and hold goes',
    ok: cleared.messages.every((item) => item.line === null && item.freshness === null) && cleared.card.line === null
      && cleared.area.line === null && cleared.area.description === null && cleared.send.disabled === 'false'
      && cleared.print.disabled === 'false' && cleared.threadSend.disabled === 'false',
    detail: JSON.stringify(cleared) });
  steps.push(...await pageRules(session, sessionId, PAGE));
  return steps;
}
