// The checks of mu-disclosure-card. Each expected result comes from catalog/README.md, "Disclosure card".
import { define } from '../../src/components/index.js';
import { define as defineThread } from '../../src/thread/index.js';
import { bindSession, surface } from '../../src/kit.js';
import { setFreshness } from '../../src/render/freshness.js';
import DIGESTS from './disclosure-digests.json' with { type: 'json' };

define();
defineThread();
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: ok ? '' : typeof detail === 'string' ? detail : JSON.stringify(detail) });
const same = (name, actual, expected) => check(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
const wait = (ms = 20) => new Promise((done) => setTimeout(done, ms));
const stage = document.querySelector('#stage');
const ACTIONS = { agree: { tool: 'library.agree', arguments: { request: 'R-7' } }, decline: { tool: 'library.decline', arguments: { request: 'R-7' } } };
const DATA = DIGESTS.cases[0].data;
const TEXT = DIGESTS.cases[3].data;
const fillOf = (data) => ({ component: 'disclosure-card', version: '1.0.0', data });

// A card with its requests. The digest takes a moment, so the buttons need a wait.
async function cardOf(data = DATA, { actions = ACTIONS, place = stage } = {}) {
  const card = document.createElement('mu-disclosure-card');
  const sent = [];
  card.addEventListener('mu-action', (event) => sent.push(event.detail));
  if (actions) card.actions = actions;
  place.append(card);
  card.fill = fillOf(data);
  await wait();
  const part = (name) => card.shadowRoot.querySelector(`[part="${name}"]`);
  const button = (index) => card.shadowRoot.querySelectorAll('mu-action-button')[index]?.shadowRoot.querySelector('[part="button"]');
  return { card, sent, part, agree: () => button(0), decline: () => button(1), status: () => part('state').textContent,
    enabled: () => [button(0), button(1)].map((node) => node?.getAttribute('aria-disabled') === 'false') };
}
const SHA = /^[0-9a-f]{64}$/;

async function run() {
  {
    const { card, part, enabled, status, decline } = await cardOf();
    const region = card.shadowRoot.querySelector('[role="region"]');
    check('the region has the purpose as its name', card.shadowRoot.getElementById(region.getAttribute('aria-labelledby')).textContent === DATA.purpose);
    same('the route shows each hop with its position for a screen reader', [...part('route').children].map((node) => node.textContent),
      ['Hop 1 of 2: Library relay', 'Hop 2 of 2: Book suggestions service']);
    same('each field shows its label, its form and its value', [...card.shadowRoot.querySelectorAll('[part="field"]')].map((row) => [...row.children].map((node) => node.textContent)),
      [['Age group', 'Generalized', '30 to 39'], ['Last loan', 'Exact', 'The Night Garden'], ['Member number', 'Token', 'A token goes in the place of the value.']]);
    check('a card with no retention says so', part('retention').textContent === 'Retention: not stated', part('retention').textContent);
    same('the card waits for the person', [card.decision, card.dataset.state, status(), enabled()], ['none', 'default', 'Waiting for your decision', [true, true]]);
    const names = decline().getAttribute('aria-labelledby').split(' ').map((id) => decline().getRootNode().getElementById(id));
    check('the name of a button has the purpose', names[0] === decline() && names[1].textContent === DATA.purpose);
  }
  {
    const { card, part } = await cardOf(TEXT);
    const marks = [...card.shadowRoot.querySelectorAll('mark')];
    const clean = (node) => { const copy = node.cloneNode(true); copy.querySelectorAll('.hidden-text').forEach((item) => item.remove()); return copy.textContent; };
    check('the text shows exactly', clean(part('text')) === TEXT.text, clean(part('text')));
    same('each span counts code points and shows its form', marks.map((mark) => [clean(mark), mark.dataset.form]), [['[NAME]', 'token'], ['north', 'generalized']]);
    check('a screen reader gets the start and the end of a span', marks[0].textContent === 'Start of a token: [NAME] End of the part. ', marks[0].textContent);
    check('the text takes the keyboard focus', part('text').tabIndex === 0);
  }
  {
    const { card } = await cardOf({ ...DATA, purpose: '<img src=x onerror=alert(1)>' });
    check('markup in a value shows as text', !card.shadowRoot.querySelector('img') && card.shadowRoot.textContent.includes('<img src=x'));
  }
  for (const { name, data, shown } of DIGESTS.cases) {
    const { sent, agree } = await cardOf(data);
    agree().click();
    same(`the agree request has the digest: ${name}`, sent.map(({ tool, arguments: args }) => [tool, args]), [['library.agree', { request: 'R-7', shown }]]);
  }
  {
    const { card, sent, agree, enabled, status } = await cardOf();
    agree().click();
    same('a pending decision is not an agreement', [card.decision, card.dataset.state, enabled()], ['pending', 'pending', [false, false]]);
    check('a receipt for a different request changes nothing', !card.receipt({ id: 'other', ok: true }) && card.decision === 'pending');
    card.receipt({ id: sent[0].id, key: sent[0].key, ok: true, reference: 'A-1' });
    same('a receipt gives Agreed', [card.decision, card.dataset.state, status(), enabled()], ['agreed', 'done', 'Agreed', [false, false]]);
    card.fill = fillOf(DATA);
    same('a new fill removes the agreement', [card.decision, card.dataset.decision ?? null], ['none', null]);
    await wait();
    same('a new fill needs a new decision', [status(), enabled()], ['Waiting for your decision', [true, true]]);
    agree().click();
    check('the new decision has a new key', sent.length === 2 && sent[1].key !== sent[0].key && sent[1].arguments.shown === sent[0].arguments.shown);
  }
  {
    const { card, sent, decline, status } = await cardOf();
    decline().click();
    check('a decline has the digest', sent[0].tool === 'library.decline' && SHA.test(sent[0].arguments.shown));
    card.receipt({ id: sent[0].id, ok: true });
    same('a receipt gives Declined', [card.decision, status()], ['declined', 'Declined']);
  }
  {
    const { card, sent, agree, decline, enabled, status } = await cardOf();
    agree().click();
    card.receipt({ id: sent[0].id, ok: false, message: 'The request changed.' });
    same('a refused receipt shows Not done', [card.decision, card.dataset.state, status(), enabled()], ['not_done', 'error', 'Not done: The request changed.', [true, true]]);
    decline().click();
    card.receipt({ id: sent[1].id, ok: true });
    same('the person can decide again after it', [card.decision, status()], ['declined', 'Declined']);
  }
  {
    const { card, sent, agree } = await cardOf();
    agree().click();
    const button = card.shadowRoot.querySelector('mu-action-button');
    button.noReceipt(sent[0].id);
    check('a lost receipt stays pending', card.decision === 'pending' && button.dataset.wait === 'stalled');
    button.shadowRoot.querySelector('[part="retry"]').click();
    check('a retry has the same key and the same digest', sent.length === 2 && sent[1].key === sent[0].key && sent[1].id !== sent[0].id && sent[1].arguments.shown === sent[0].arguments.shown);
    button.noReceipt(sent[1].id);
    button.shadowRoot.querySelector('[part="cancel"]').click();
    check('a cancel after a lost receipt ends the wait and gives no agreement', card.decision === 'none' && !card.shadowRoot.textContent.includes('Agreed'), card.decision);
  }
  {
    const { card, sent, agree, part, status } = await cardOf();
    const first = part('label').textContent;
    agree().click();
    card.fill = fillOf({ ...DATA, purpose: 'Order a new card' });
    same('new data waits for the receipt', [part('label').textContent, card.decision], [first, 'pending']);
    card.receipt({ id: sent[0].id, ok: true });
    await wait();
    same('after the receipt, the new data needs a decision', [part('label').textContent, card.decision, status()],
      ['Order a new card', 'none', 'Agreed. That was for the earlier data. The data changed, so decide again.']);
    agree().click();
    check('the decision for the new data has a new digest', sent[1].arguments.shown !== sent[0].arguments.shown);
    card.fill = fillOf({ ...DATA, route: [] });
    check('a refused fill waits for the receipt too', card.decision === 'pending' && part('label').textContent === 'Order a new card');
    card.receipt({ id: sent[1].id, ok: true });
    await wait();
    same('then the card shows the refusal', [card.dataset.state, card.decision], ['refused', 'none']);
    card.fill = fillOf(DATA);
    await wait();
    same('a valid fill shows again after a refusal', [card.dataset.state, status()], ['default', 'Waiting for your decision']);
  }
  {
    const { card, sent, agree } = await cardOf();
    card.fill = fillOf({ ...DATA, purpose: 'Order a new card' });
    agree().click();
    check('a button sends nothing before the digest of its data is ready', sent.length === 0);
    await wait();
    agree().click();
    check('a press after it sends the digest of the new data', sent.length === 1 && sent[0].arguments.shown !== DIGESTS.cases[0].shown);
    card.remove();
  }
  {
    const { card, agree, status } = await cardOf(DATA, { actions: null });
    same('a card with no actions has no buttons', [card.dataset.state, agree() ?? null, status()], ['disabled', null, 'You cannot decide now.']);
    card.actions = ACTIONS;
    await wait();
    check('actions after the fill give the buttons', agree().getAttribute('aria-disabled') === 'false');
  }
  {
    const subtle = Object.getOwnPropertyDescriptor(Crypto.prototype, 'subtle');
    Object.defineProperty(Crypto.prototype, 'subtle', { configurable: true, get: () => undefined });
    const { sent, agree, enabled, status } = await cardOf();
    Object.defineProperty(Crypto.prototype, 'subtle', subtle);
    agree().click();
    same('with no secure context, the buttons stay unavailable with the reason', [enabled(), sent.length, status()],
      [[false, false], 0, 'You cannot decide here, because the page has no secure connection.']);
  }
  for (const [name, value, text] of [
    ['one action only', { agree: ACTIONS.agree }, 'decline: must be an object'],
    ['a shown argument of the page', { ...ACTIONS, agree: { tool: 'library.agree', arguments: { shown: 'x' } } }, 'agree.arguments.shown: the card gives'],
    ['a label of the page', { ...ACTIONS, agree: { tool: 'library.agree', label: 'OK' } }, 'agree.label: the card permits only'],
    ['a wrong tool name', { ...ACTIONS, agree: { tool: 'Agree!' } }, 'agree: '],
  ]) {
    let message = '';
    try { document.createElement('mu-disclosure-card').actions = value; } catch (error) { message = error instanceof TypeError ? error.message : ''; }
    check(`the actions refuse ${name}`, message.includes(text), message);
  }
  {
    const place = document.createElement('div');
    stage.append(place);
    const { session } = bindSession(place, { value: 'person-ana' });
    const { card, sent, agree } = await cardOf(DATA, { place });
    agree().click();
    session.change('person-ben');
    await wait();
    same('a session change removes the data, the actions and the decision', [card.fill, card.actions, card.decision, card.shadowRoot.textContent], [null, null, 'none', '']);
    check('a late receipt of the old person changes nothing', !card.receipt({ id: sent[0].id, ok: true }) && card.shadowRoot.textContent === '');
    card.actions = ACTIONS;
    card.fill = fillOf(TEXT);
    await wait();
    check('the next person gets a new card', card.decision === 'none' && card.dataset.state === 'default' && agree().getAttribute('aria-disabled') === 'false');
  }
  {
    const thread = document.createElement('mu-thread');
    stage.append(thread);
    const actor = { type: 'agent', id: 'agent-books' };
    thread.push({ type: 'ACTIVITY_SNAPSHOT', messageId: 'm-1', activityType: 'mugham.fill', replace: true, metadata: { mugham: { actor } },
      content: { format: 2, fill: fillOf(DATA) } });
    await wait();
    const text = thread.shadowRoot.textContent;
    check('the thread refuses a fill of a model', !thread.shadowRoot.querySelector('mu-disclosure-card') && text.includes('only page code can fill disclosure-card') && !text.includes('The Night Garden'), text.slice(0, 300));
  }
  {
    const region = document.createElement('div');
    region.dataset.muRegion = 'main';
    stage.append(region);
    let message = '';
    try { surface(stage, { regions: [{ name: 'main', allow: ['disclosure-card'], max: 1 }] }); } catch (error) { message = error.message; }
    check('a surface refuses the component', message.includes('only page code can fill disclosure-card'), message);
  }
  {
    const { card, part } = await cardOf({ ...DATA, contract_ref: 'Partner terms 2', contract_locator: 'https://library.example/terms' });
    const opened = [];
    card.addEventListener('mu-open', (event) => { event.preventDefault(); opened.push(event.detail.locator); });
    check('the address of the contract shows as text and not as a link', part('contract').textContent.includes('https://library.example/terms') && !card.shadowRoot.querySelector('a'));
    part('contract-open').click();
    same('the address opens only after a click', opened, ['https://library.example/terms']);
  }
  {
    const { card, agree, part } = await cardOf();
    agree().focus();
    card.fill = fillOf({ ...DATA, purpose: 'Order a new card' });
    check('the focus goes to the purpose when the buttons go', card.shadowRoot.activeElement === part('label'));
  }
  {
    const place = document.createElement('div');
    stage.append(place);
    const { sent, agree, enabled, status } = await cardOf(DATA, { place });
    try { setFreshness(place, { state: 'wrong' }, () => {}); } catch { /* The state is now unknown. */ }
    agree().click();
    check('a view with the state unknown holds the decision and gives the reason', sent.length === 0 && !enabled()[0] && !enabled()[1]
      && status() !== 'Waiting for your decision', [enabled(), status()]);
    setFreshness(place, null, () => {});
    same('the hold ends with its state', [enabled(), status()], [[true, true], 'Waiting for your decision']);
  }
  for (const first of ['agree', 'decline']) {
    const place = document.createElement('div');
    stage.append(place);
    const parts = await cardOf(DATA, { place });
    const { card, sent, enabled, status } = parts;
    const change = () => {
      try { setFreshness(place, { state: 'wrong' }, () => {}); } catch { /* The state is now unknown. */ }
      const held = [card.decision, card.dataset.state, status()];
      setFreshness(place, null, () => {});
      return [held, [card.decision, card.dataset.state, status()], enabled()];
    };
    parts[first]().click();
    const pending = [card.decision, card.dataset.state, status()];
    same(`a change of the view keeps a pending decision: ${first}`, change(), [pending, pending, [false, false]]);
    card.receipt({ id: sent[0].id, key: sent[0].key, ok: true });
    const done = first === 'agree' ? ['agreed', 'done', 'Agreed'] : ['declined', 'done', 'Declined'];
    same(`a change of the view keeps the result: ${first}`, change(), [done, done, [false, false]]);
    card.fill = fillOf(DATA);
    await wait();
    parts[first]().click();
    card.receipt({ id: sent[1].id, ok: false, message: 'The request changed.' });
    const refused = ['not_done', 'error', 'Not done: The request changed.'];
    same(`a change of the view keeps a refused decision and adds its reason: ${first}`, change(),
      [['not_done', 'error', refused[2] + ' Not permitted: The page gave a state that this kit does not know.'], refused, [true, true]]);
    const hold = (tool) => setFreshness(place, { state: 'needs_check', reason: 'The list changed', stated: '2031-05-02', blocked: [tool] }, () => {});
    for (const tool of ['library.agree', 'library.decline']) {
      hold(tool);
      same(`a hold of one button keeps a refused decision and gives the reason: ${first}, ${tool}`, [card.decision, status(), enabled()],
        ['not_done', refused[2] + ' Not permitted: The list changed', [tool !== 'library.agree', tool !== 'library.decline']]);
    }
    setFreshness(place, null, () => {});
    card.fill = fillOf(DATA);
    await wait();
    for (const tool of ['library.agree', 'library.decline']) {
      hold(tool);
      same(`a hold of one button gives the reason: ${first}, ${tool}`, [card.decision, status()], ['none', 'Not permitted: The list changed']);
    }
  }
  stage.replaceChildren();
  // The shared runner presses this button, and it reads the card in the accessibility tree.
  const keyboard = document.querySelector('#keyboard');
  const target = document.createElement('mu-button');
  target.fill = { component: 'button', version: '1.0.0', data: { label: 'Keyboard target' } };
  let presses = 0;
  target.addEventListener('mu-press', () => { presses += 1; });
  keyboard.append(target);
  window.muPresses = () => presses;
  await cardOf(DATA, { place: keyboard });
}

run().catch((error) => check('the page runs', false, String(error.stack))).finally(() => {
  window.muChecks = { results, passed: results.length > 0 && results.every(({ ok }) => ok) };
});
