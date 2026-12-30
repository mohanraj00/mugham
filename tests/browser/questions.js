// One question at a time in a thread, and the same questions on a form (mohanraj00/mugham#386). The expected results come
// from the issue and catalog/README.md, "One question". The checks use the mouse and the keyboard of the browser.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { waitFor } from './wait.js';

export const QUESTIONS_PAGE = 'examples/thread/questions.html';
// The same script on a page with no docs panel. The checks below the page flow add components that the example does not have.
const CASES_PAGE = 'tests/browser/questions.html';
const CITY = 'Do you live in this city?';
const BOOKS = 'How many books do you want to borrow?';
const PICKUP = 'Where do you want to get the books?';

const HELPERS = `
  const thread = document.querySelector('mu-thread');
  const forms = () => [...thread.shadowRoot.querySelectorAll('mu-editable-form')];
  const ask = (label) => forms().find((form) => form.fill?.data.fields[0].data.label === label);
  const part = (label, name) => ask(label)?.shadowRoot.querySelector('[part~="' + name + '"]');
  const field = (label) => ask(label)?.shadowRoot.querySelector('mu-yes-no-field, mu-number-field, mu-choice-field');
  const choice = (label, text) => [...field(label).shadowRoot.querySelectorAll('[part="choice"]')].find((node) => node.textContent === text);
  const shows = (node) => Boolean(node) && node.checkVisibility({ visibilityProperty: true }) && node.getClientRects().length > 0;
  const focused = () => {
    let node = document.activeElement;
    const path = [node];
    while (node?.shadowRoot?.activeElement) { node = node.shadowRoot.activeElement; path.push(node); }
    return path;
  };
  const read = (label) => ask(label) ? { state: ask(label).dataset.state, line: shows(part(label, 'answer')), open: shows(field(label)),
    text: part(label, 'answer').querySelector('strong').textContent, saved: part(label, 'answer-state').textContent, change: part(label, 'change').textContent,
    proposal: shows(part(label, 'proposal-use')) ? part(label, 'proposal').innerText : '', value: field(label).value, status: part(label, 'status').textContent,
    skip: shows(part(label, 'skip')), focus: focused().includes(ask(label)), control: focused().at(-1)?.getAttribute('part') ?? '' } : null;
  const described = (node) => node.getAttribute('aria-describedby').split(' ').map((id) => node.getRootNode().getElementById(id).textContent).join(' ');
  const requests = () => JSON.parse(document.getElementById('requests').textContent || '[]');
  const form = () => document.querySelector('main section mu-editable-form');
  const onForm = (name) => [...form().shadowRoot.querySelectorAll('mu-yes-no-field, mu-number-field, mu-choice-field')].find((node) => node.fill.data.name === name);
`;

export async function questionChecks(session, sessionId, base, modes, { evaluate, open, key, pageRules, axErrors }, problems) {
  const steps = [];
  const send = (method, params = {}) => session.send(method, params, sessionId);
  const page = (expression) => evaluate(session, sessionId, `(() => { ${HELPERS} return (${expression}); })()`);
  let where = QUESTIONS_PAGE;
  const check = (step, ok, detail) => steps.push({ page: where, step, ok: Boolean(ok), detail: JSON.stringify(detail)?.slice(0, 1200) });
  const read = (label) => page(`read(${JSON.stringify(label)})`);
  const until = (label, ready) => waitFor(() => read(label), (value) => value !== null && ready(value), { retries: 60 });
  // The scroll and each layout of the page are complete before the check reads the point of the tap.
  const tap = async (expression) => {
    await page(`(${expression}).scrollIntoView({ block: 'center' })`);
    await page('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
    const point = await page(`(() => { const node = ${expression}; const rect = node.getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  };
  const press = (label, name) => tap(`part(${JSON.stringify(label)}, '${name}')`);
  const write = async (expression, text) => {
    await page(`(() => { const node = ${expression}; node.focus(); node.select(); return true; })()`);
    await send('Input.insertText', { text });
  };
  const books = (text) => write(`field(${JSON.stringify(BOOKS)}).shadowRoot.querySelector('input')`, text);
  const message = async (text) => {
    await write("document.getElementById('message')", text);
    await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  };
  const requests = () => page('requests()');
  const picture = async (name, width) => {
    if (!process.env.MUGHAM_GALLERY_SHOTS) return;
    const before = await page('document.documentElement.clientWidth');
    const height = await page('Math.ceil(document.querySelector("main").getBoundingClientRect().bottom + scrollY)');
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height, scale: 1 } });
    writeFileSync(join(process.env.MUGHAM_GALLERY_SHOTS, `${name}.png`), Buffer.from(data, 'base64'));
    // The picture of the full page changes the width of the page for a moment. The next check needs the usual layout.
    await waitFor(() => page('document.documentElement.clientWidth'), (value) => value === before);
    await page('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
  };
  const start = async (path = QUESTIONS_PAGE) => {
    await open(session, sessionId, `${base}/${path}`, problems);
    await until(CITY, (value) => value.open);
  };
  try {
    for (const [width, mode] of [[390, 'light'], [390, 'dark'], [390, 'forced-colors'], [1280, 'light']]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 900, deviceScaleFactor: 1, mobile: false });
      await send('Emulation.setEmulatedMedia', { features: modes[mode] });
      where = `${QUESTIONS_PAGE} at ${width} px, ${mode}`;
      await start();
      const first = await read(CITY);
      check('The thread shows one question, and the page does not move the focus to it', first.state === 'default' && first.skip && !first.line && !first.focus
        && await page('forms().length') === 1, first);

      // An arrow key selects. A tap answers.
      await page(`(field(${JSON.stringify(CITY)}).focus(), true)`);
      await key(session, sessionId, 'ArrowRight', 'ArrowRight', 39);
      const moved = await read(CITY);
      check('An arrow key only selects a choice', moved.open && typeof moved.value === 'boolean' && (await requests()).length === 0, moved);
      await tap(`choice(${JSON.stringify(CITY)}, ${moved.value ? "'No'" : "'Yes'"})`);
      const city = await until(CITY, (value) => value.saved !== '');
      check('One tap sends the answer, and the line shows it as saved after the receipt', city.line && !city.open && city.saved === 'Saved'
        && city.text === (moved.value ? 'No' : 'Yes') && JSON.stringify(await requests()) === JSON.stringify([{ city: !moved.value }]), city);
      const next = await until(BOOKS, (value) => value.focus);
      check('The focus goes from the answered question to the new question', next.focus && next.open, next);
      check('The form shows the answer of the thread', await page("onForm('city').value") === !moved.value, await page("onForm('city').value"));

      // A written answer gives a proposal. It never shows as the answer of the person.
      await message('three or four');
      const proposed = await until(BOOKS, (value) => value.proposal !== '');
      check('The proposal names its actor, and the answer of the person stays empty', proposed.proposal.includes('Proposed by Desk helper (agent). You did not confirm this answer.')
        && proposed.proposal.includes('4') && proposed.value === '' && !proposed.line && proposed.saved === '' && (await requests()).length === 1, proposed);
      check('A written message keeps the focus', await page("document.activeElement.id === 'message'"), await page('document.activeElement.id'));
      steps.push(...await pageRules(session, sessionId, where));
      check('The page has no sideways scroll', await page('document.documentElement.scrollWidth <= document.documentElement.clientWidth'));
      await picture(`thread-question-${width}-${mode}`, width);
      await press(BOOKS, 'proposal-refuse');
      const refused = await read(BOOKS);
      check('A refused proposal goes, sends nothing and keeps the focus in the question', refused.proposal === '' && refused.value === '' && refused.open && refused.focus
        && (await requests()).length === 1, refused);

      // An empty answer, a refused receipt, and a changed proposal.
      await press(BOOKS, 'button');
      check('An empty answer sends no request', (await requests()).length === 1 && (await read(BOOKS)).open, await read(BOOKS));
      await books('10');
      await press(BOOKS, 'button');
      const failed = await until(BOOKS, (value) => value.state === 'error');
      check('A refused receipt opens the question with the reason and shows no saved answer', failed.open && !failed.line && failed.saved === '' && failed.value === 10
        && failed.status.includes('9 books or less'), failed);
      await message('four');
      await until(BOOKS, (value) => value.proposal !== '');
      await books('3');
      const changed = await read(BOOKS);
      check('A direct answer removes the proposal', changed.proposal === '' && changed.value === 3, changed);
      await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
      const three = await until(BOOKS, (value) => value.saved !== '');
      check('Enter sends the typed answer', three.line && three.text === '3' && (await requests()).at(-1).books === 3, three);
      const pickup = await until(PICKUP, (value) => value.focus);
      check('The focus goes to the third question', pickup.focus, pickup);

      // A confirmed proposal on a saved answer, and a change with no difference.
      await press(BOOKS, 'change');
      const again = await read(BOOKS);
      check('Change opens the saved answer, with the focus in it and with no skip', again.open && again.value === 3 && again.focus && !again.skip, again);
      const before = (await requests()).length;
      await press(BOOKS, 'button');
      const kept = await read(BOOKS);
      check('The same answer again sends no request and shows the line', kept.line && kept.saved === 'Saved' && (await requests()).length === before && kept.control === 'change', kept);
      await page("(thread.propose('question-books', { value: 5, actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } }), true)");
      const offer = await read(BOOKS);
      check('A proposal for a saved answer keeps the saved value in the controls', offer.proposal.includes('5') && offer.value === 3 && (await requests()).length === before, offer);
      await press(BOOKS, 'proposal-use');
      const five = await until(BOOKS, (value) => value.saved !== '' && value.text === '5');
      check('A confirmed proposal goes to the API and then shows as saved', five.line && (await requests()).at(-1).books === 5 && (await requests()).length === before + 1, five);
      const bad = await page(`[{ value: 'five', actor: { type: 'agent', id: 'a' } }, { value: 11, actor: { type: 'agent', id: 'a' } }, { value: 4, actor: { type: 'human', id: 'a' } }, { value: 4 }]
        .map((value) => { try { thread.propose('question-books', value); return 'accepted'; } catch (error) { return error.constructor.name; } })`);
      check('The kit refuses a proposal with a wrong value or with a person as its actor', bad.every((name) => name === 'TypeError'), bad);

      // A skip sends no request.
      const sent = (await requests()).length;
      await press(PICKUP, 'skip');
      const skipped = await read(PICKUP);
      check('A skipped question shows that it has no answer', skipped.line && skipped.text === 'No answer given' && skipped.saved === '' && skipped.change === 'Answer'
        && skipped.control === 'change' && (await requests()).length === sent, skipped);
      check('The control of a skipped question has the name and the description of its state', await page(`(() => { const node = part(${JSON.stringify(PICKUP)}, 'change');
        return node.getAttribute('aria-label') === 'Answer the question: ' + ${JSON.stringify(PICKUP)} && described(node).startsWith('No answer given'); })()`));
      await press(PICKUP, 'change');
      await press(PICKUP, 'show-form');
      check('The control for all the questions lets the page show the form', await page("document.activeElement.textContent === 'Answer on the form'"));

      // The form answers a question of the thread.
      await tap("[...onForm('pickup').shadowRoot.querySelectorAll('[part=\"choice\"]')].find((node) => node.textContent === 'Book bus')");
      const chosen = await waitFor(() => page("onForm('pickup').value"), (value) => value === 'Book bus');
      check('A tap in a form with more fields selects the choice and sends nothing', chosen === 'Book bus' && (await requests()).length === sent, { chosen, requests: await requests() });
      await tap("form().shadowRoot.querySelector('button[type=\"submit\"]')");
      const bus = await until(PICKUP, (value) => value.saved !== '');
      check('The thread shows the answer of the form', bus.line && bus.text === 'Book bus' && bus.saved === 'Saved',
        { ...bus, requests: await requests(), form: await page("({ state: form().dataset.state, text: form().shadowRoot.textContent.slice(-160) })") });
      steps.push(...await pageRules(session, sessionId, where));
      for (const item of await axErrors(session, sessionId, [['button', `Change the answer: ${CITY}`], ['button', `Change the answer: ${PICKUP}`]], where)) {
        check(`The accessibility tree has ${item.role} ${item.name}`, item.ok, item.name);
      }
      await picture(`thread-answered-${width}-${mode}`, width);
    }

    // Outside the page flow: a pending answer, a fill that states nothing, and a question that the kit refuses.
    where = CASES_PAGE;
    await start(CASES_PAGE);
    const held = await page(`(() => {
      const item = structuredClone(ask(${JSON.stringify(CITY)}).fill.data.fields[0]);
      item.data.value = true;
      const make = (fields, binding = {}) => {
        const node = document.createElement('mu-editable-form');
        node.action = { tool: 'desk.save', title: 'Your library card', label: 'Save', editable: { city: item.data.label, other: item.data.label }, ...binding };
        node.actor = { type: 'agent', id: 'agent-desk', name: 'Desk helper' };
        node.fill = { ...structuredClone(ask(${JSON.stringify(CITY)}).fill), data: { ...structuredClone(ask(${JSON.stringify(CITY)}).fill.data), fields } };
        document.getElementById('main').append(node);
        return node;
      };
      const line = (node) => ({ state: node.dataset.state, line: !node.shadowRoot.querySelector('[part="answer"]')?.hidden,
        saved: node.shadowRoot.querySelector('[part="answer-state"]')?.textContent, text: node.shadowRoot.textContent.slice(0, 400), exits: [...node.shadowRoot.querySelectorAll('[part="exit"] button')].map((button) => button.textContent) });
      const filled = make([item]);
      const plain = line(filled);
      const two = line(make([item, { ...item, data: { ...item.data, name: 'other' } }]));
      const stated = line(make([item], { saved: true }));
      let request = null;
      filled.addEventListener('mu-action', (event) => { event.stopPropagation(); request = event.detail; });
      filled.shadowRoot.querySelector('form').requestSubmit();
      filled.hold({ key: request.key, wait: 'queued' });
      const queued = line(filled);
      filled.receipt({ ok: true, id: request.id, key: request.key });
      return { plain, two, stated, queued, done: line(filled) };
    })()`);
    check('A fill with a value does not state that the answer is saved', !held.plain.line && held.plain.saved === '', held.plain);
    check('The binding can state that the value is a saved answer', held.stated.line && held.stated.saved === 'Saved', held.stated);
    check('A question with two fields is refused, and the refusal tells the reason', held.two.state === 'refused' && held.two.text.includes('a question shows exactly one field'), held.two);
    // A tap on the choice that is already on: a value of the fill, the choice of an arrow key, and a retry after a refusal.
    await page(`(() => {
      const node = document.createElement('mu-editable-form');
      const fill = structuredClone(ask(${JSON.stringify(CITY)}).fill);
      node.id = 'same';
      node.action = { tool: 'desk.save', title: 'Your library card', label: 'Save', editable: { city: ${JSON.stringify(CITY)} } };
      node.actor = { type: 'agent', id: 'agent-desk', name: 'Desk helper' };
      fill.data.fields[0].data.value = true;
      node.fill = fill;
      window.same = [];
      node.addEventListener('mu-action', (event) => { event.stopPropagation(); window.same.push(event.detail); });
      document.getElementById('main').append(node);
      return true;
    })()`);
    const same = "document.getElementById('same')";
    const yes = `[...${same}.shadowRoot.querySelector('mu-yes-no-field').shadowRoot.querySelectorAll('[part="choice"]')].find((node) => node.textContent === 'Yes')`;
    const sent = () => page(`({ state: ${same}.dataset.state, values: window.same.map((detail) => detail.arguments.city), line: !${same}.shadowRoot.querySelector('[part="answer"]').hidden })`);
    await page(`(${yes}.querySelector('input').focus(), true)`);
    await key(session, sessionId, ' ', 'Space', 32, ' ');
    const space = await sent();
    check('A key on the choice that is already on sends nothing', space.values.length === 0 && space.state === 'default', space);
    await tap(yes);
    const tapped = await waitFor(sent, (value) => value.values.length > 0);
    check('A tap on the choice that is already on sends it one time', JSON.stringify(tapped.values) === '[true]' && tapped.state === 'pending' && tapped.line, tapped);
    await page(`(() => { const detail = window.same[0]; ${same}.receipt({ ok: false, id: detail.id, key: detail.key, message: 'Try again' }); return true; })()`);
    const no = await sent();
    check('A refused answer opens the question again', no.state === 'error' && !no.line, no);
    await tap(yes);
    const retried = await waitFor(sent, (value) => value.values.length > 1);
    check('A tap on the same choice after a refusal sends it again', JSON.stringify(retried.values) === '[true,true]' && retried.state === 'pending', retried);
    await page(`(() => { const detail = window.same[1]; ${same}.receipt({ ok: true, id: detail.id, key: detail.key }); ${same}.shadowRoot.querySelector('[part~="change"]').click(); return true; })()`);
    await tap(yes);
    const kept = await waitFor(sent, (value) => value.line);
    check('A tap on the saved choice shows the line again and sends nothing', kept.line && kept.values.length === 2, kept);
    // A new snapshot with the same binding keeps the element and builds its content again.
    await page(`(() => {
      const node = document.createElement('mu-thread');
      node.id = 'snapshots';
      const shown = structuredClone(ask(${JSON.stringify(CITY)}).fill);
      node.bind = (given) => ({ tool: 'desk.save', title: given.data.title, label: 'Save', editable: { [given.data.fields[0].data.name]: given.data.fields[0].data.label },
        saved: given.data.fields[0].data.name === 'city' });
      window.show = (messageId, name, value) => {
        const next = structuredClone(shown);
        Object.assign(next.data.fields[0].data, { name });
        if (value === undefined) delete next.data.fields[0].data.value;
        else next.data.fields[0].data.value = value;
        node.push({ type: 'ACTIVITY_SNAPSHOT', messageId, activityType: 'mugham.fill', metadata: { mugham: { actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } } }, content: { format: 2, fill: next } });
      };
      document.getElementById('main').append(node);
      window.show('one', 'city', true);
      return true;
    })()`);
    const asked = () => page(`(() => { const nodes = [...document.getElementById('snapshots').shadowRoot.querySelectorAll('mu-editable-form')];
      return { count: nodes.length, kept: nodes[0] === window.first, text: nodes[0]?.shadowRoot.querySelector('[part="answer"] strong')?.textContent,
        focus: nodes.findIndex((node) => focused().includes(node)), control: focused().at(-1)?.getAttribute('part') ?? '' }; })()`);
    await waitFor(asked, (value) => value.count === 1 && value.text === 'Yes');
    await page(`(() => { window.first = document.getElementById('snapshots').shadowRoot.querySelector('mu-editable-form');
      window.first.shadowRoot.querySelector('[part~="change"]').focus(); window.show('one', 'city', false); return true; })()`);
    const again = await waitFor(asked, (value) => value.text === 'No');
    check('A new snapshot in the same element keeps the focus in the question', again.kept && again.focus === 0 && again.control === 'change', again);
    await page("(window.show('two', 'other'), true)");
    const second = await waitFor(asked, (value) => value.count === 2 && value.focus === 1);
    check('The focus then goes to the next question', second.focus === 1, second);
    await page(`(document.getElementById('message').focus(), window.show('one', 'city', true), true)`);
    const outside = await waitFor(asked, (value) => value.text === 'Yes');
    check('A new snapshot does not take the focus from a different place', outside.focus === -1 && await page("document.activeElement.id === 'message'"), outside);
    // The last message shows a card first, and then a question in the place of the card.
    await page(`(() => {
      window.show('three', 'third');
      const { slots } = ask(${JSON.stringify(CITY)}).fill;
      document.getElementById('snapshots').push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'four', activityType: 'mugham.fill',
        metadata: { mugham: { actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } } }, content: { format: 2, fill: { component: 'card', version: '1.1.0', data: { title: 'One moment' }, slots } } });
      return true;
    })()`);
    await waitFor(() => page("Boolean(document.getElementById('snapshots').shadowRoot.querySelector('mu-card')?.fill)"), Boolean);
    await page(`(() => { const change = window.first.shadowRoot.querySelector('[part~="change"]'); change.focus(); return focused().includes(change); })()`);
    await page("(window.show('four', 'fourth'), true)");
    const replaced = await waitFor(asked, (value) => value.count === 4 && value.focus === 3);
    check('The focus goes to a question that replaces a text at the end of the thread', replaced.focus === 3, replaced);

    // The same element changes from a form to a question.
    await page(`(() => {
      const node = document.getElementById('snapshots');
      const shown = structuredClone(ask(${JSON.stringify(CITY)}).fill);
      window.form = (question) => {
        const next = structuredClone(shown);
        next.data.question = question;
        next.data.fields[0].data.name = 'fifth';
        delete next.data.fields[0].data.value;
        node.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'five', activityType: 'mugham.fill', metadata: { mugham: { actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } } }, content: { format: 2, fill: next } });
      };
      window.form(false);
      return true;
    })()`);
    await waitFor(asked, (value) => value.count === 5);
    await page(`(window.first.shadowRoot.querySelector('[part~="change"]').focus(), window.form(true), true)`);
    const turned = await waitFor(asked, (value) => value.focus === 4);
    check('The focus goes to a form that becomes a question at the end of the thread', turned.focus === 4, turned);

    // The states of one question with a proposal, a new fill and a control with a start position.
    const states = await page(`(() => {
      const base = structuredClone(ask(${JSON.stringify(CITY)}).fill);
      const agent = { type: 'agent', id: 'agent-desk', name: 'Desk helper' };
      const make = (field, binding = {}) => {
        const node = document.createElement('mu-editable-form');
        node.action = { tool: 'desk.save', title: base.data.title, label: 'Save', editable: { [field.data.name]: field.data.label }, ...binding };
        node.actor = agent;
        node.fill = { ...base, data: { ...base.data, fields: [field] } };
        node.requests = [];
        node.addEventListener('mu-action', (event) => { event.stopPropagation(); node.requests.push(event.detail); });
        document.getElementById('main').append(node);
        return node;
      };
      const at = (node, name) => node.shadowRoot.querySelector('[part~="' + name + '"]');
      const line = (node) => at(node, 'answer').hidden ? '' : at(node, 'answer').querySelector('strong').textContent;
      const box = (node) => at(node, 'proposal').dataset.state;
      const text = (value) => ({ component: 'field', version: '1.1.0', data: { name: 'nick', label: 'Which name?', ...(value === undefined ? {} : { value }) } });
      const result = {};

      const first = make(text('Ann'));
      first.shadowRoot.querySelector('form').requestSubmit();
      first.fill = { ...first.fill, data: { ...first.fill.data, fields: [text('Bea')] } };
      result.sentLine = line(first);
      first.proposal = { value: 'Cid', actor: agent };
      result.latePending = [box(first), first.proposal];
      first.receipt({ ok: true, id: first.requests[0].id, key: first.requests[0].key });
      result.afterReceipt = [line(first), at(first, 'answer-state').textContent, box(first)];

      const kept = make(text('Ann'), { saved: true });
      kept.proposal = { value: 'Cid', actor: agent };
      result.offered = box(kept);
      kept.shadowRoot.querySelector('form').requestSubmit();
      result.kept = [box(kept), line(kept), kept.requests.length];

      const taken = make(text());
      taken.proposal = { value: 'Cid', actor: agent };
      at(taken, 'proposal-use').focus();
      taken.proposal = null;
      result.focus = focused().at(-1)?.localName;

      const toggle = make({ component: 'toggle-field', version: '1.1.0', data: { name: 'news', label: 'News?' } }, { saved: true });
      result.toggle = [toggle.dataset.state, toggle.dataset.state === 'refused' ? toggle.shadowRoot.textContent.slice(0, 200) : line(toggle), toggle.dataset.state === 'refused' ? '' : at(toggle, 'answer-state').textContent];

      const lines = make(text());
      try { lines.proposal = { value: 'A\\nB', actor: agent }; result.lines = 'accepted'; } catch (error) { result.lines = error.constructor.name; }

      const plain = make(text('Ann'));
      plain.fill = { ...plain.fill, data: { ...plain.fill.data, question: false } };
      plain.shadowRoot.querySelector('form').requestSubmit();
      plain.fill = { ...plain.fill, data: { ...plain.fill.data, question: true, fields: [text('Bea')] } };
      result.plain = line(plain);

      const icon = make(text('Ann'), { icon: 'check', display: 'icon' });
      const range = make({ component: 'range-field', version: '1.1.0', data: { name: 'span', label: 'Which age?', value: [1, 9], minimum: 0, maximum: 10, step: 1 } });
      range.proposal = { value: [2, 5], actor: { type: 'system', id: 'desk-system' } };
      result.range = at(range, 'proposal').textContent;
      const rich = make({ component: 'rich-text-field', version: '1.1.0', data: { name: 'note', label: 'A note?' } });
      result.rich = [rich.dataset.state];
      try { rich.proposal = { value: { component: 'rich-text', data: { blocks: [] } }, actor: agent }; result.rich.push('accepted'); } catch (error) { result.rich.push(error.constructor.name); }
      result.tooltip = at(icon, 'button').parentElement.querySelector('[part="tooltip"]') !== null;
      return result;
    })()`);
    check('A proposed range shows its two values and the type of its actor', states.range.includes('Proposed by desk-system (system).') && states.range.includes('2 to 5'), states);
    check('A single-line text takes no proposal with a line break', states.lines === 'TypeError', states);
    check('The pending line keeps the answer that a form with no question sent', states.plain === 'Ann', states);
    check('A formatted text takes no proposal', JSON.stringify(states.rich) === '["default","TypeError"]', states);
    // With a session above the thread, a proposal of an old session does not show.
    const sessions = await page(`import('/src/session.js').then(async ({ bindSession }) => {
      const root = document.createElement('section');
      const node = document.createElement('mu-thread');
      const kinds = [];
      root.addEventListener('mu-session-discard', (event) => kinds.push(event.detail.kind));
      root.append(node);
      document.getElementById('main').append(root);
      const shown = structuredClone(ask(${JSON.stringify(CITY)}).fill);
      node.bind = (given) => ({ tool: 'desk.save', title: given.data.title, label: 'Save', editable: { city: given.data.fields[0].data.label } });
      const say = (session) => node.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'one', activityType: 'mugham.fill',
        metadata: { mugham: { actor: { type: 'agent', id: 'agent-desk', name: 'Desk helper' } } }, content: { format: 2, fill: shown } }, { session });
      const box = () => node.shadowRoot.querySelector('mu-editable-form')?.shadowRoot.querySelector('[part="proposal"]').dataset.state;
      const offer = (session) => { node.propose('one', { value: true, actor: { type: 'agent', id: 'agent-desk' } }, session && { session }); return box(); };
      const { session } = bindSession(root, { value: 'robin' });
      say('robin');
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      if (box() === undefined) return { text: node.shadowRoot.textContent.slice(0, 300), kinds };
      const before = offer('robin');
      session.change('kim');
      say('kim');
      return { before, old: offer('robin'), none: offer(), current: offer('kim'), kinds };
    })`);
    check('A proposal of an old session does not show in the new session', sessions.before === 'shown' && sessions.old !== 'shown' && sessions.none !== 'shown'
      && sessions.current === 'shown' && JSON.stringify(sessions.kinds) === '["proposal","proposal"]', sessions);
    check('The pending line keeps the answer of the request after a new fill', states.sentLine === 'Ann', states);
    check('A proposal during a pending answer has no effect', states.latePending[0] === 'none' && states.latePending[1] === null && states.afterReceipt[2] === 'none', states);
    check('A receipt of an old answer does not make the new value saved', states.afterReceipt[0] === '' && states.afterReceipt[1] === '', states);
    check('Save with the saved answer removes the proposal and sends nothing', states.offered === 'shown' && JSON.stringify(states.kept) === '["none","Ann",0]', states);
    check('The focus goes to the field if the page removes the proposal', states.focus === 'input', states);
    check('The start position of a toggle does not show as a saved answer', states.toggle[0] === 'default' && states.toggle[1] === '' && states.toggle[2] === '', states);
    check('An icon display of the save button keeps its tooltip', states.tooltip, states);
    check('An offline answer shows as pending with a cancel, and not as saved', held.queued.state === 'pending' && held.queued.line && held.queued.saved === ''
      && held.queued.exits.length === 1, held.queued);
    check('The receipt makes the answer saved', held.done.line && held.done.saved === 'Saved', held.done);
  } catch (error) {
    check('Read the question checks', false, String(error));
  } finally {
    await send('Emulation.clearDeviceMetricsOverride');
    await send('Emulation.setEmulatedMedia', { features: modes.light });
  }
  return steps;
}
