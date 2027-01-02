// In-page checks of the catalog components. Each expected result comes from the contracts in catalog/
// and from the constitution: an action shows as done only after its receipt comes back.
import { define } from '../../src/components/index.js';
import { declareSourceKinds, mount as kitMount, observeUI, onAction } from '../../src/kit.js';
import { refuseAction } from '../../src/actions/action.js';
import { indexedDbStore, openQueue, queueFill } from '../../src/offline/queue.js';
import { CATALOG } from '../../src/render/catalog.js';
import { setFreshness } from '../../src/render/freshness.js';
import { showsRefusal } from './refusal.js';
import { waitFor } from './wait.js';

define();

// What each refused state tells the person to do next (src/components/interaction.md).
const NEXT = 'Ask for this content again. If the refusal shows again, tell the owner of the application.';
const MARKUP = '<img src=x onerror="window.muUnsafe=1"><script>window.muUnsafe=1</script>';
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: String(detail) });
const refusedText = (node) => node.shadowRoot.querySelector('[part="details"] > div')?.textContent ?? '';
const refusalStatus = (node) => node.shadowRoot.querySelector('[role="status"]')?.textContent;
const visibleFieldMarker = (marker, words) => {
  if (!marker || marker.hidden || !marker.getClientRects().length || !marker.textContent.includes(words)) return false;
  const style = getComputedStyle(marker);
  if (style.visibility !== 'visible' || style.opacity === '0' || style.color === 'transparent') return false;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  return [style.transitionDuration, style.animationDuration].every((duration) =>
    duration.split(',').every((value) => parseFloat(value) <= (value.trim().endsWith('ms') ? 10 : 0.01)));
};
const refusedAction = (node, error, detail) => node.dataset.state === 'refused' && node.fill === null
  && !node.shadowRoot.querySelector('button:not([part="copy"])')
  && showsRefusal(node.shadowRoot, 'action-button', error)
  && JSON.stringify(detail) === JSON.stringify({ errors: [error] });
const fill = (component, data) => ({ component, version: '1.0.0', data });
// An outer fill. Only the outer fill has slots, and a contract with ai_content requires the authorship slot.
const AUTHOR = { type: 'agent', id: 'agent-check', name: 'Checker' };
const outer = (component, data) => ({ ...fill(component, data), ...(CATALOG[component].slots?.authorship ? { slots: { authorship: AUTHOR } } : {}) });
const fact = (label, value) => fill('fact', { label, value });
const field = (name, label, value) => fill('field', { name, label, value });
const stage = document.getElementById('stage');
const LOAN = { title: 'Field guide to moss', summary: 'A short guide for walks in wet woods.', date: '2026-12-01',
  date_label: 'Due', facts: [fact('Shelf', 'B-14'), fact('Renewals', '1 of 3')] };
const FORM = { title: 'Loan details', submit_label: 'Save', fields: [field('shelf', 'Shelf code', 'B-14'), field('branch', 'Branch', 'North')] };
const EDITABLE = { shelf: 'Shelf code', branch: 'Branch' };
// The diff component (catalog/diff.json). Two versions of a synthetic loan record and its rules text.
const change = (label, kind, before, after) => fill('diff-change', { label, change: kind,
  ...(before === undefined ? {} : { before }), ...(after === undefined ? {} : { after }) });
const DIFF_LOAN = fill('diff-part', { title: 'Loan', changes: [change('Shelf', 'changed', 'B-14', 'C-02'),
  change('Branch', 'unchanged', 'North', 'North'), change('Note', 'added', undefined, 'Keep dry.'), change('Fine', 'removed', '0.50')] });
const DIFF_RULES = fill('diff-part', { title: 'Rules', changes: [change('Line 1', 'unchanged', 'A loan lasts two weeks.', 'A loan lasts two weeks.')] });
const DIFF = { title: 'Loan L-0001', before_label: 'Version 3', after_label: 'Version 4', parts: [DIFF_LOAN, DIFF_RULES] };
// The actions of an offline queue (docs/contracts/offline-queue.md), with synthetic keys.
function queued(key, label, state, more = {}) {
  return fill('queued-action', { key, label, state, tries: state === 'queued' ? 0 : 1, queued: '2026-11-24T10:00:00.000Z', ...more });
}
const VALID = {
  card: LOAN,
  'action-button': { label: 'Renew' },
  'editable-form': FORM,
  'card-grid': { label: 'Loans', cards: [fill('card', LOAN), fill('card', { title: 'Weather at sea' })] },
  'form-card': { title: 'Membership form', submit_label: 'Send changes', sections: [fill('form-section', { title: 'Member',
    lines: [fill('form-line', { line: '1.1', field: field('member_name', 'Name', 'Robin Vale') })] })] },
  diff: DIFF,
  'source-status': { label: 'Tool library', state: 'ready', checked: '2026-11-15T09:30:00.000Z' },
  'action-queue': { label: 'Pending actions', actions: [queued('K-1', 'Reserve Ladder', 'queued'), queued('K-2', 'Reserve Drill', 'stalled')] },
};
const TAGS = { card: 'mu-card', 'action-button': 'mu-action-button', 'editable-form': 'mu-editable-form', 'card-grid': 'mu-card-grid',
  'form-card': 'mu-form-card', diff: 'mu-diff',
  'source-status': 'mu-source-status', 'action-queue': 'mu-action-queue' };

function mount(name, data) {
  const node = document.createElement(TAGS[name]);
  stage.append(node);
  node.actor = AUTHOR;
  node.fill = outer(name, data);
  return node;
}

function deepText(node) {
  const parts = [];
  const walk = (item) => {
    if (item.nodeType === Node.TEXT_NODE) parts.push(item.data);
    if (item.getAttribute?.('aria-label')) parts.push(item.getAttribute('aria-label'));
    if (item.value !== undefined && item.tagName === 'INPUT') parts.push(item.value);
    for (const child of item.shadowRoot ? [...item.shadowRoot.childNodes, ...item.childNodes] : item.childNodes) walk(child);
  };
  walk(node);
  return parts.join('|');
}

function deepQuery(node, selector) {
  const found = [...(node.shadowRoot ?? node).querySelectorAll(selector)];
  for (const child of (node.shadowRoot ?? node).querySelectorAll('*')) if (child.shadowRoot) found.push(...deepQuery(child, selector));
  return found;
}

// Valid and invalid fills.
for (const name of Object.keys(TAGS)) {
  const node = mount(name, VALID[name]);
  check(`${name}: renders a valid fill`, node.dataset.state !== 'refused' && node.fill !== null, node.dataset.state);
  node.fill = outer(name, { ...VALID[name], style: 'color: red' });
  check(`${name}: refuses an undeclared field`, node.dataset.state === 'refused'
    && refusedText(node).includes('data.style: the contract does not declare this field'), node.shadowRoot.textContent);
  const required = Object.keys(VALID[name])[0];
  const missing = { ...VALID[name] };
  delete missing[required];
  node.fill = outer(name, missing);
  check(`${name}: refuses a fill without ${required}`, node.dataset.state === 'refused', node.shadowRoot.textContent);
}
const nested = mount('card-grid', { label: 'Loans', cards: [fill('card', { ...LOAN, facts: [fact('Shelf', 7)] })] });
check('card-grid: refuses a bad nested fact', nested.dataset.state === 'refused'
  && refusedText(nested).includes('data.cards[0].data.facts[0].data.value: must be a string'), nested.shadowRoot.textContent);
const unnamed = mount('editable-form', { ...FORM, fields: [fill('field', { label: 'Shelf code' })] });
check('editable-form: refuses a field without a name', unnamed.dataset.state === 'refused', unnamed.shadowRoot.textContent);
const blankSubmit = mount('editable-form', { ...FORM, submit_label: '' });
check('editable-form: refuses a blank submit label', blankSubmit.dataset.state === 'refused'
  && refusedText(blankSubmit).includes('data.submit_label: fewer than 1 characters'), blankSubmit.shadowRoot.textContent);
// A form with no field has no application label that tells what the request does.
const noFields = mount('editable-form', { ...FORM, submit_label: 'View details', fields: [] });
check('editable-form: refuses a form with no field', noFields.dataset.state === 'refused'
  && refusedText(noFields).includes('data.fields: the form needs at least one field that a person can edit'), noFields.shadowRoot.textContent);
// A form with only disabled fields sends no value that a person can edit. It is the same as a form with no field.
const allLocked = mount('editable-form', { ...FORM, submit_label: 'View details',
  fields: [fill('field', { name: 'shelf', label: 'Shelf code', value: 'B-14', disabled: true })] });
check('editable-form: refuses a form with only disabled fields', allLocked.dataset.state === 'refused'
  && allLocked.shadowRoot.textContent.includes('at least one field that a person can edit'), allLocked.shadowRoot.textContent);
const twice = mount('editable-form', { ...FORM, fields: [field('shelf', 'A', ''), field('shelf', 'B', '')] });
check('editable-form: refuses two fields with one name', twice.dataset.state === 'refused', twice.shadowRoot.textContent);
const empty = mount('card-grid', { label: 'Loans', cards: [] });
check('card-grid: empty state', empty.dataset.state === 'empty' && empty.shadowRoot.textContent.includes('No cards.')
  && !empty.shadowRoot.querySelector('ul'), empty.shadowRoot.innerHTML.slice(0, 160));

// The styles use only the tokens that the contract declares. The shared base sheet gives the focus ring.
const declared = (name) => new Set(CATALOG[name].tokens.map((token) => '--mu-' + token.replace('.', '-')));
for (const name of Object.keys(TAGS)) {
  const node = mount(name, VALID[name]);
  const [base, ...own] = node.shadowRoot.adoptedStyleSheets;
  const used = new Set(own.flatMap((item) => [...item.cssRules].map((rule) => rule.cssText))
    .join(' ').match(/--mu-[a-z0-9-]+/g) ?? []);
  const extra = [...used].filter((token) => !declared(name).has(token));
  check(`${name}: the styles use only declared tokens`, extra.length === 0, extra.join(' '));
  if (CATALOG[name].tokens.includes('color.focus')) {
    const ring = [...base.cssRules].some((rule) => rule.cssText.includes(':focus-visible') && rule.cssText.includes('--mu-color-focus'));
    check(`${name}: the focus ring uses color.focus`, ring);
  }
}

// Markup in each text field, also in nested fills, shows as text and makes no element.
const MARKED = {
  card: { ...LOAN, title: MARKUP, summary: MARKUP, date_label: MARKUP.slice(0, 40), facts: [fact(MARKUP.slice(0, 40), MARKUP)] },
  'action-button': { label: MARKUP.slice(0, 40), description: MARKUP },
  'editable-form': { title: MARKUP, submit_label: MARKUP.slice(0, 40), fields: [field('shelf', MARKUP.slice(0, 80), MARKUP)] },
  'card-grid': { label: MARKUP.slice(0, 80), cards: [fill('card', { title: MARKUP })] },
  'form-card': { title: MARKUP, submit_label: MARKUP.slice(0, 40), sections: [fill('form-section', { title: MARKUP.slice(0, 80), lines: [
    fill('form-line', { line: MARKUP.slice(0, 12), field: fill('field', { name: 'note', label: MARKUP.slice(0, 80), value: MARKUP.slice(0, 200), hint: MARKUP }) }),
    fill('form-line', { read_only: true, field: fill('long-text-field', { name: 'summary', label: MARKUP.slice(0, 80), value: MARKUP }) }),
    fill('form-line', { field: fill('choice-field', { name: 'plan', label: MARKUP.slice(0, 80), value: MARKUP.slice(0, 80), choices: [MARKUP.slice(0, 80)] }) }),
  ] })] },
  diff: { title: MARKUP, before_label: MARKUP.slice(0, 40), after_label: MARKUP.slice(0, 40), parts: [fill('diff-part', { title: MARKUP.slice(0, 80),
    changes: [change(MARKUP, 'changed', MARKUP, `${MARKUP}!`), change(MARKUP, 'added', undefined, MARKUP), change(MARKUP, 'unchanged', MARKUP, MARKUP)] })] },
  'source-status': { label: MARKUP.slice(0, 80), state: 'error', checked: MARKUP.slice(0, 40), reason: MARKUP.slice(0, 200) },
  'action-queue': { label: MARKUP.slice(0, 80), actions: [queued(MARKUP, MARKUP, 'rejected', { message: MARKUP, queued: MARKUP.slice(0, 40) })] },
};
for (const [name, data] of Object.entries(MARKED)) {
  const node = mount(name, data);
  const shown = deepText(node);
  const unsafe = deepQuery(node, 'img, script');
  check(`${name}: markup in each text field shows as text`, node.dataset.state !== 'refused' && unsafe.length === 0
    && shown.includes(MARKUP.slice(0, 40)), shown.slice(0, 160));
}

// The authorship and citation slots (catalog/schema/README.md). Each filled slot shows as text. The locator
// opens only after a person clicks the button. Markup in a slot shows as text and makes no element.
const CITED = { authorship: { ...AUTHOR, name: 'Checker' }, citation: { source: 'Synthetic loan rules', locator: 'https://example.org/rules/loans' } };
const slotted = (name, data, slots, actor = AUTHOR) => {
  const node = document.createElement(TAGS[name]);
  stage.append(node);
  node.actor = actor;
  node.fill = slots === undefined ? fill(name, data) : { ...fill(name, data), slots };
  return node;
};
const opened = [];
const realOpen = window.open;
window.open = (...args) => { opened.push(args); return null; };
const cited = slotted('card', LOAN, CITED);
const citedText = deepText(cited);
const openButton = cited.shadowRoot.querySelector('[part="open"]');
const openAsks = [];
cited.addEventListener('mu-open', (event) => openAsks.push(event.detail.locator));
const authorLine = cited.shadowRoot.querySelector('[part="authorship"]');
const authorName = authorLine?.querySelector('span');
check('card: shows the name before the type and id', authorLine?.textContent === 'Author: Checker (agent, agent-check)', authorLine?.textContent);
check('card: the name uses the text color and the type and id use the muted color', authorName
  && getComputedStyle(authorName).color === getComputedStyle(cited.shadowRoot.querySelector('[part="card"]')).color
  && (matchMedia('(forced-colors: active)').matches
    || getComputedStyle(authorLine).color !== getComputedStyle(authorName).color));
check('card: shows the citation slot as text', citedText.includes('Source: Synthetic loan rules')
  && citedText.includes('https://example.org/rules/loans'), citedText.slice(0, 200));
check('card: the locator makes no link', deepQuery(cited, 'a, link, iframe, img').length === 0);
check('card: the locator does not open before a click', opened.length === 0 && openAsks.length === 0);
check('card: the open button names the source', openButton?.getAttribute('aria-label') === 'Open source: Synthetic loan rules');
openButton.click();
check('card: a click opens the locator with no opener', openAsks.length === 1 && openAsks[0] === 'https://example.org/rules/loans'
  && opened.length === 1 && opened[0][0] === 'https://example.org/rules/loans' && opened[0][2] === 'noopener,noreferrer', JSON.stringify(opened));
const handled = (event) => event.preventDefault();
cited.addEventListener('mu-open', handled);
openButton.click();
check('card: the application can open the locator itself', openAsks.length === 2 && opened.length === 1, JSON.stringify(opened));
cited.removeEventListener('mu-open', handled);
// A host that is not ASCII. The text that a person reads before the press names the host that the browser
// opens, in its ASCII form. The synthetic locator has a Cyrillic letter a (#233).
const mixed = slotted('card', LOAN, { authorship: CITED.authorship,
  citation: { source: 'Synthetic rules', locator: 'https://ex\u0430mple.test/rules' } });
const mixedLocator = mixed.shadowRoot.querySelector('[part="locator"]')?.textContent;
const mixedAsks = [];
mixed.addEventListener('mu-open', (event) => mixedAsks.push(event.detail.locator));
mixed.shadowRoot.querySelector('[part="open"]').click();
check('card: the locator shows the ASCII form of a host that is not ASCII', mixedLocator === 'https://xn--exmple-4nf.test/rules',
  mixedLocator);
check('card: the button opens only the shown locator', mixedAsks.length === 1 && mixedAsks[0] === mixedLocator
  && opened.at(-1)?.[0] === mixedLocator, JSON.stringify(opened.at(-1)));
// A lookalike host. The ideographic full stop is a dot to the URL parser, so the shown host is the host that opens (#233).
const lookalike = slotted('card', LOAN, { authorship: CITED.authorship,
  citation: { source: 'Synthetic rules', locator: 'https://trusted.test\u3002evil.test/rules' } });
const lookalikeLocator = lookalike.shadowRoot.querySelector('[part="locator"]')?.textContent;
lookalike.shadowRoot.querySelector('[part="open"]').click();
check('card: the locator shows the host that the browser opens', lookalikeLocator === 'https://trusted.test.evil.test/rules'
  && opened.at(-1)?.[0] === lookalikeLocator, JSON.stringify([lookalikeLocator, opened.at(-1)]));
// A locator that does not parse shows its raw text, and the button opens nothing.
const broken = slotted('card', LOAN, { authorship: CITED.authorship,
  citation: { source: 'Synthetic rules', locator: 'https://trusted.test%40evil.test/' } });
const brokenLocator = broken.shadowRoot.querySelector('[part="locator"]')?.textContent;
const openedBefore = opened.length;
const brokenAsks = [];
broken.addEventListener('mu-open', (event) => brokenAsks.push(event.detail.locator));
broken.shadowRoot.querySelector('[part="open"]')?.click();
check('card: a locator that does not parse shows its raw text and opens nothing', brokenLocator === 'https://trusted.test%40evil.test/'
  && brokenAsks.length === 0 && opened.length === openedBefore, JSON.stringify([brokenLocator, brokenAsks]));
window.open = realOpen;
const authorOnly = deepText(slotted('card', LOAN, { authorship: { type: AUTHOR.type, id: AUTHOR.id } }));
check('card: an author with no name shows the type and id', authorOnly.includes('Author: agent, agent-check'), authorOnly.slice(0, 200));
check('card: an empty citation slot shows no source', !authorOnly.includes('Source:'), authorOnly.slice(0, 200));
for (const name of ['card', 'editable-form', 'card-grid']) {
  const node = slotted(name, VALID[name], undefined);
  check(`${name}: refuses a fill with no authorship slot`, node.dataset.state === 'refused'
    && refusedText(node).includes('slots.authorship: a required slot is missing'), node.shadowRoot.textContent);
}
const formText = deepText(slotted('editable-form', FORM, { authorship: AUTHOR }));
check('editable-form: shows the authorship slot as text', formText.includes('Author: agent agent-check'), formText.slice(0, 200));
const gridCards = deepQuery(slotted('card-grid', VALID['card-grid'], CITED), 'mu-card');
check('card-grid: each card takes the slots of the grid', gridCards.length === 2
  && gridCards.every((card) => card.shadowRoot.querySelector('[part="authorship"]')?.textContent === 'Author: Checker (agent, agent-check)'
    && deepText(card).includes('Source: Synthetic loan rules')));
const nestedSlots = slotted('card-grid', { label: 'Loans', cards: [{ ...fill('card', LOAN), slots: { authorship: AUTHOR } }] }, { authorship: AUTHOR });
check('card-grid: refuses a nested card with its own slots', nestedSlots.dataset.state === 'refused'
  && refusedText(nestedSlots).includes('data.cards[0].slots: a nested fill takes the slots of its outer fill'), nestedSlots.shadowRoot.textContent);
const markedSlots = slotted('card', LOAN, { authorship: { type: 'agent', id: MARKUP.slice(0, 128), name: MARKUP.slice(0, 80) },
  citation: { source: MARKUP.slice(0, 120), locator: 'https://example.org/a?q=<script>x</script>' } }, { type: 'agent', id: MARKUP.slice(0, 128), name: MARKUP.slice(0, 80) });
const markedText = deepText(markedSlots);
check('card: markup in a slot shows as text', markedSlots.dataset.state !== 'refused' && deepQuery(markedSlots, 'img, script, a').length === 0
  && markedText.includes(MARKUP.slice(0, 40)) && markedText.includes('q=%3Cscript%3Ex%3C/script%3E') && !window.muUnsafe, markedText.slice(0, 200));
const insecure = slotted('card', LOAN, { authorship: AUTHOR, citation: { source: 'Rules', locator: 'javascript:alert(1)' } });
check('card: refuses a locator that is not https', insecure.dataset.state === 'refused'
  && refusedText(insecure).includes('slots.citation.locator'), insecure.shadowRoot.textContent.slice(0, 120));

// The author in a fill is a claim. The element shows it only if it is the actor that the application gives.
const PERSON = { type: 'human', id: 'person-check' };
const unbound = slotted('card', LOAN, { authorship: AUTHOR }, null);
check('card: refuses an authorship slot with no bound actor', unbound.dataset.state === 'refused'
  && refusedText(unbound).includes('slots.authorship: no actor is bound'), unbound.shadowRoot.textContent);
const posing = slotted('card', LOAN, { authorship: PERSON });
check('card: refuses an agent fill that names a person as the author', posing.dataset.state === 'refused'
  && refusedText(posing).includes('slots.authorship: the author is not the bound actor') && !deepText(posing).includes('person-check|'),
  posing.shadowRoot.textContent);
const otherAgent = slotted('card', LOAN, { authorship: { type: 'agent', id: 'agent-other' } });
check('card: refuses an author with a different id', otherAgent.dataset.state === 'refused', otherAgent.shadowRoot.textContent);
// A fill cannot show a name that is not the name of the bound actor.
const otherName = slotted('card', LOAN, { authorship: { ...AUTHOR, name: 'Robin' } });
check('card: refuses an author with a different name', otherName.dataset.state === 'refused'
  && refusedText(otherName).includes('slots.authorship: the author is not the bound actor')
  && !deepText(otherName).includes('Robin'), otherName.shadowRoot.textContent);
const boundName = slotted('card', LOAN, { authorship: { ...AUTHOR, name: 'Checker' } });
check('card: shows the name of the bound actor', boundName.dataset.state === 'default' && boundName.actor.name === 'Checker'
  && deepText(boundName).includes('Checker'), boundName.shadowRoot.textContent);
const rebind = slotted('card', LOAN, { authorship: AUTHOR });
rebind.actor = PERSON;
check('card: a new actor checks the fill again', rebind.dataset.state === 'refused' && rebind.fill === null, rebind.dataset.state);
const gridPosing = slotted('card-grid', VALID['card-grid'], { authorship: PERSON });
check('card-grid: refuses an author that is not the bound actor', gridPosing.dataset.state === 'refused', gridPosing.shadowRoot.textContent);
const gridBound = slotted('card-grid', VALID['card-grid'], { authorship: AUTHOR });
check('card-grid: each card takes the actor of the grid', deepQuery(gridBound, 'mu-card').every((card) => card.actor?.id === 'agent-check'
  && card.dataset.state !== 'refused'));
let badActor = '';
try { rebind.actor = { type: 'person', id: 'x' }; } catch (error) { badActor = error.message; }
check('card: refuses an actor of an unknown type', badActor === 'actor: type: must be human, agent or system', badActor);

// The citation component (catalog/citation.json). The source and the locator come from the citation slot, so
// the locator rule of the slot applies. The locator shows as text and opens only after a click.
const citation = (slots, data = { quote: 'A short loan can get one renewal.' }, actor = AUTHOR) => {
  const node = document.createElement('mu-citation');
  stage.append(node);
  node.actor = actor;
  node.fill = { ...fill('citation', data), slots };
  return node;
};
const source = citation(CITED);
const sourceText = deepText(source);
const sourceOpen = source.shadowRoot.querySelector('[part="open"]');
const sourceAsks = [];
source.addEventListener('mu-open', (event) => sourceAsks.push(event.detail.locator));
check('citation: renders a valid fill', source.dataset.state === 'default' && source.fill !== null, source.dataset.state);
check('citation: shows the source, the locator, the author and the quote as text', sourceText.includes('Source: Synthetic loan rules')
  && sourceText.includes('https://example.org/rules/loans') && sourceText.includes('Author: agent agent-check (Checker)')
  && sourceText.includes('A short loan can get one renewal.'), sourceText.slice(0, 240));
check('citation: is a group named Citation', source.shadowRoot.querySelector('[role="group"]')?.getAttribute('aria-label') === 'Citation');
check('citation: the locator makes no link', deepQuery(source, 'a, link, iframe, img').length === 0);
check('citation: the open button is a native button that names the source', sourceOpen?.localName === 'button' && sourceOpen.tabIndex === 0
  && sourceOpen.getAttribute('aria-label') === 'Open source: Synthetic loan rules');
const citationOpened = [];
window.open = (...args) => { citationOpened.push(args); return null; };
check('citation: the locator does not open before a click', sourceAsks.length === 0 && citationOpened.length === 0);
sourceOpen?.click();
window.open = realOpen;
check('citation: a click opens the locator with no opener', sourceAsks.length === 1 && sourceAsks[0] === 'https://example.org/rules/loans'
  && citationOpened.length === 1 && citationOpened[0][0] === 'https://example.org/rules/loans' && citationOpened[0][1] === '_blank'
  && citationOpened[0][2] === 'noopener,noreferrer', JSON.stringify(citationOpened));
const unsourced = citation({ authorship: AUTHOR });
check('citation: no citation slot shows the empty state', unsourced.dataset.state === 'empty'
  && unsourced.shadowRoot.textContent.includes('No source given.') && !unsourced.shadowRoot.querySelector('button'), unsourced.shadowRoot.textContent);
check('citation: the empty state still shows the author and the quote', unsourced.shadowRoot.textContent.includes('Author: agent agent-check')
  && unsourced.shadowRoot.textContent.includes('A short loan can get one renewal.'), unsourced.shadowRoot.textContent);
const refusals = [];
const noLocator = document.createElement('mu-citation');
noLocator.addEventListener('mu-refused', (event) => refusals.push(...event.detail.errors));
stage.append(noLocator);
noLocator.actor = AUTHOR;
noLocator.fill = { ...fill('citation', {}), slots: { authorship: AUTHOR, citation: { source: 'Synthetic loan rules' } } };
check('citation: a missing locator shows a clear refusal', noLocator.dataset.state === 'refused' && noLocator.fill === null
  && refusalStatus(noLocator) === 'The source address is missing. ' + NEXT
  && refusedText(noLocator) === 'citation: slots.citation: missing key locator', noLocator.shadowRoot.textContent);
check('citation: the refusal event keeps the error of the validator', refusals.includes('slots.citation: missing key locator'), refusals.join('; '));
for (const locator of ['http://example.org/rules', 'javascript:alert(1)', 'https://person@example.org/rules', 'https://example.org/‮gnp.exe']) {
  const bad = citation({ authorship: AUTHOR, citation: { source: 'Synthetic loan rules', locator } });
  check(`citation: refuses the locator ${JSON.stringify(locator)} with a clear text`, bad.dataset.state === 'refused' && bad.fill === null
    && refusalStatus(bad) === 'The source address is invalid. ' + NEXT
    && refusedText(bad).startsWith('citation: slots.citation.locator:'), bad.shadowRoot.textContent);
}
const unauthored = citation({ citation: CITED.citation });
check('citation: refuses a fill with no authorship slot', unauthored.dataset.state === 'refused'
  && refusedText(unauthored).includes('slots.authorship: a required slot is missing'), unauthored.shadowRoot.textContent);
const markedCitation = citation({ authorship: { type: 'agent', id: MARKUP.slice(0, 128), name: MARKUP.slice(0, 80) },
  citation: { source: MARKUP.slice(0, 120), locator: 'https://example.org/a?q=<script>x</script>' } }, { quote: MARKUP }, { type: 'agent', id: MARKUP.slice(0, 128), name: MARKUP.slice(0, 80) });
const markedCitationText = deepText(markedCitation);
check('citation: markup in each text field shows as text', markedCitation.dataset.state === 'default'
  && deepQuery(markedCitation, 'img, script, a').length === 0 && window.muUnsafe === undefined
  && markedCitationText.includes('Source: ' + MARKUP.slice(0, 40)) && markedCitationText.includes('Author: agent ' + MARKUP.slice(0, 40))
  && markedCitationText.includes('https://example.org/a?q=%3Cscript%3Ex%3C/script%3E'), markedCitationText.slice(0, 240));
const citationSheets = source.shadowRoot.adoptedStyleSheets.slice(1);
const citationTokens = new Set(citationSheets.flatMap((item) => [...item.cssRules].map((rule) => rule.cssText)).join(' ').match(/--mu-[a-z0-9-]+/g) ?? []);
const citationExtra = [...citationTokens].filter((token) => !declared('citation').has(token));
check('citation: the styles use only declared tokens', citationExtra.length === 0, citationExtra.join(' '));
check('citation: the styles have a forced colors rule', citationSheets.some((item) => [...item.cssRules].some((rule) => rule.cssText.includes('forced-colors'))));

// The excerpt component (catalog/excerpt.json). The passage shows as text. The span shows in a mark element with
// a style that is not color only, and again as text. Span positions count code points of the passage.
const PASSAGE = 'A short loan can get one renewal of seven days.';
const excerpt = (data, slots = CITED, actor = AUTHOR) => {
  const node = document.createElement('mu-excerpt');
  stage.append(node);
  node.actor = actor;
  node.fill = { ...fill('excerpt', data), slots };
  return node;
};
const passage = excerpt({ passage: PASSAGE, span_start: 13, span_end: 32 });
const passageText = deepText(passage);
const passageMark = passage.shadowRoot.querySelectorAll('mark');
check('excerpt: renders a valid fill', passage.dataset.state === 'default' && passage.fill !== null, passage.dataset.state);
check('excerpt: is a group named Source excerpt', passage.shadowRoot.querySelector('[role="group"]')?.getAttribute('aria-label') === 'Source excerpt');
check('excerpt: the passage shows in full as text', passage.shadowRoot.querySelector('[part="passage"]')?.textContent === PASSAGE,
  passage.shadowRoot.querySelector('[part="passage"]')?.textContent);
check('excerpt: one mark element holds the span', passageMark.length === 1 && passageMark[0].textContent === 'can get one renewal',
  passageMark[0]?.textContent);
const markStyle = passageMark[0] ? getComputedStyle(passageMark[0]) : null;
check('excerpt: the mark has a style that is not color only', markStyle !== null && markStyle.textDecorationLine.includes('underline')
  && Number(markStyle.fontWeight) >= 600, markStyle && `${markStyle.textDecorationLine} ${markStyle.fontWeight}`);
check('excerpt: the span also shows as text', passage.shadowRoot.querySelector('[part="span"]')?.textContent === 'Marked text: can get one renewal',
  passage.shadowRoot.querySelector('[part="span"]')?.textContent);
check('excerpt: shows the source, the locator and the author as text', passageText.includes('Source: Synthetic loan rules')
  && passageText.includes('https://example.org/rules/loans') && passageText.includes('Author: agent agent-check (Checker)'), passageText.slice(0, 240));
check('excerpt: the locator makes no link', deepQuery(passage, 'a, link, iframe, img').length === 0);
const excerptAsks = [];
passage.addEventListener('mu-open', (event) => { excerptAsks.push(event.detail.locator); event.preventDefault(); });
passage.shadowRoot.querySelector('[part="open"]')?.click();
check('excerpt: a click on the open button asks to open the locator', excerptAsks.length === 1 && excerptAsks[0] === 'https://example.org/rules/loans',
  excerptAsks.join(' '));
const edges = excerpt({ passage: PASSAGE, span_start: 0, span_end: [...PASSAGE].length });
check('excerpt: a span can hold the full passage', edges.dataset.state === 'default' && edges.shadowRoot.querySelector('mark')?.textContent === PASSAGE);
// A supplementary character is one code point and two UTF-16 units. The span counts code points.
const wide = excerpt({ passage: 'Shelf 𝔸 holds the maps.', span_start: 6, span_end: 7 });
check('excerpt: span positions count code points', wide.dataset.state === 'default' && wide.shadowRoot.querySelector('mark')?.textContent === '𝔸',
  wide.shadowRoot.querySelector('mark')?.textContent ?? wide.shadowRoot.textContent);
const wideEnd = excerpt({ passage: 'Shelf 𝔸', span_start: 6, span_end: 7 });
check('excerpt: a span to the last code point is in the passage', wideEnd.dataset.state === 'default', wideEnd.shadowRoot.textContent);
for (const [data, error, words] of [
  [{ passage: PASSAGE, span_start: 13, span_end: 48 }, 'data.span_end: outside the passage', 'The marked text is outside the passage.'],
  [{ passage: 'Shelf 𝔸', span_start: 6, span_end: 8 }, 'data.span_end: outside the passage', 'The marked text is outside the passage.'],
  [{ passage: PASSAGE, span_start: 47, span_end: 48 }, 'data.span_end: outside the passage', 'The marked text is outside the passage.'],
  [{ passage: PASSAGE, span_start: 20, span_end: 20 }, 'data.span_start: must be less than span_end', 'The marked text is empty.'],
  [{ passage: PASSAGE, span_start: 20, span_end: 10 }, 'data.span_start: must be less than span_end', 'The marked text is empty.'],
]) {
  const node = document.createElement('mu-excerpt');
  const errors = [];
  node.addEventListener('mu-refused', (event) => errors.push(...event.detail.errors));
  stage.append(node);
  node.actor = AUTHOR;
  node.fill = { ...fill('excerpt', data), slots: CITED };
  check(`excerpt: refuses the span ${data.span_start} to ${data.span_end} of ${JSON.stringify(data.passage.slice(0, 12))}`,
    node.dataset.state === 'refused' && node.fill === null && errors.includes(error)
    && refusalStatus(node) === `${words} ${NEXT}` && refusedText(node) === `excerpt: ${error}`
    && !node.shadowRoot.querySelector('mark'), `${errors.join('; ')} | ${node.shadowRoot.textContent}`);
}
const unlocated = excerpt({ passage: PASSAGE, span_start: 0, span_end: 7 }, { authorship: AUTHOR });
check('excerpt: refuses a fill with no citation slot', unlocated.dataset.state === 'refused'
  && refusalStatus(unlocated) === 'The source and its address are missing. ' + NEXT
  && refusedText(unlocated) === 'excerpt: slots.citation: a required slot is missing', unlocated.shadowRoot.textContent);
const badLocator = excerpt({ passage: PASSAGE, span_start: 0, span_end: 7 }, { authorship: AUTHOR, citation: { ...CITED.citation, locator: 'javascript:alert(1)' } });
check('excerpt: refuses a locator that is not a safe https: address', badLocator.dataset.state === 'refused'
  && refusalStatus(badLocator) === 'The source address is invalid. ' + NEXT
  && refusedText(badLocator).startsWith('excerpt: slots.citation.locator:'), badLocator.shadowRoot.textContent);
const unauthoredExcerpt = excerpt({ passage: PASSAGE, span_start: 0, span_end: 7 }, { citation: CITED.citation });
check('excerpt: refuses a fill with no authorship slot', unauthoredExcerpt.dataset.state === 'refused'
  && refusedText(unauthoredExcerpt).includes('slots.authorship: a required slot is missing'), unauthoredExcerpt.shadowRoot.textContent);
// Markup in the passage, in the span and around the span shows as text. No element of the markup appears.
const marked = excerpt({ passage: `Before ${MARKUP} after.`, span_start: 7, span_end: 7 + [...MARKUP].length });
check('excerpt: markup in the passage shows as text and makes no element', marked.dataset.state === 'default'
  && deepQuery(marked, 'img, script, a, b').length === 0 && window.muUnsafe === undefined
  && marked.shadowRoot.querySelector('mark')?.textContent === MARKUP
  && marked.shadowRoot.querySelector('[part="passage"]')?.textContent === `Before ${MARKUP} after.`
  && marked.shadowRoot.querySelector('[part="passage"]').children.length === 1, marked.shadowRoot.textContent.slice(0, 240));
const halfMarked = excerpt({ passage: '<b>bold</b> text', span_start: 1, span_end: 9 });
check('excerpt: a span that cuts a tag shows the tag as text', halfMarked.dataset.state === 'default' && deepQuery(halfMarked, 'b').length === 0
  && halfMarked.shadowRoot.querySelector('mark')?.textContent === 'b>bold</', halfMarked.shadowRoot.textContent);
const excerptSheets = passage.shadowRoot.adoptedStyleSheets.slice(1);
const excerptTokens = new Set(excerptSheets.flatMap((item) => [...item.cssRules].map((rule) => rule.cssText)).join(' ').match(/--mu-[a-z0-9-]+/g) ?? []);
const excerptExtra = [...excerptTokens].filter((token) => !declared('excerpt').has(token));
check('excerpt: the styles use only declared tokens', excerptExtra.length === 0, excerptExtra.join(' '));
check('excerpt: the styles have a forced colors rule for the mark', excerptSheets.some((item) => [...item.cssRules]
  .some((rule) => rule.cssText.includes('forced-colors') && rule.cssText.includes('mark'))));
if (matchMedia('(forced-colors: active)').matches) {
  const forced = getComputedStyle(passageMark[0]);
  check('excerpt: in forced colors the mark keeps its underline', forced.textDecorationLine.includes('underline'), forced.textDecorationLine);
}

// The status of an offline data source (docs/contracts/data-source.md). Each state shows as text.
{
  const CHECKED = '2026-11-15T09:30:00.000Z';
  const cases = [
    [{ state: 'ready', checked: CHECKED }, 'default', 'Tool library|Ready|Checked: 2026-11-15T09:30:00.000Z'],
    [{ state: 'stale', checked: CHECKED, reason: 'The device is offline.' }, 'default',
      'Tool library|Stale|The device is offline.|Last checked: 2026-11-15T09:30:00.000Z'],
    [{ state: 'empty' }, 'empty', 'Tool library|Empty|No records. Add a record, or try again later.'],
    [{ state: 'error', reason: 'The source failed.' }, 'error', 'Tool library|Error|The source failed.'],
  ];
  for (const [data, state, words] of cases) {
    const node = mount('source-status', { label: 'Tool library', ...data });
    const box = node.shadowRoot.querySelector('[role="status"]');
    const shown = [...box.querySelectorAll('p')].map((item) => item.textContent).join('|');
    check(`source-status: the ${data.state} state shows as text`, node.dataset.state === state && box.getAttribute('aria-label') === 'Tool library'
      && shown === words, `${node.dataset.state} ${shown}`);
  }
  for (const [data, error] of [
    [{ state: 'ready' }, 'data.checked: a ready source needs the time of its last read'],
    [{ state: 'stale', reason: 'The device is offline.' }, 'data.checked: a stale source needs the time of its last read'],
    [{ state: 'error' }, 'data.reason: a source with an error needs a reason'],
    [{ state: 'offline', checked: CHECKED }, 'data.state: must be one of ready, stale, empty, error'],
  ]) {
    const node = mount('source-status', { label: 'Tool library', ...data });
    check(`source-status: refuses ${JSON.stringify(data)}`, node.dataset.state === 'refused' && refusedText(node).includes(error),
      node.shadowRoot.textContent);
  }
  const sheets = mount('source-status', VALID['source-status']).shadowRoot.adoptedStyleSheets;
  check('source-status: the styles have a forced colors rule', sheets.some((item) => [...item.cssRules].some((rule) => rule.cssText.includes('forced-colors'))));
  if (matchMedia('(forced-colors: active)').matches) {
    const probe = document.createElement('span');
    stage.append(probe);
    probe.style.color = 'CanvasText';
    const box = mount('source-status', { label: 'Tool library', state: 'error', reason: 'The source failed.' }).shadowRoot.querySelector('[role="status"]');
    check('source-status: in forced colors the error border uses CanvasText', getComputedStyle(box).borderTopColor === getComputedStyle(probe).color,
      getComputedStyle(box).borderTopColor);
  }
}

// The diff. Each change shows its kind as text. A part is a details element that a person opens and closes.
{
  const node = mount('diff', DIFF);
  const root = node.shadowRoot;
  const parts = [...root.querySelectorAll('details[part="part"]')];
  const rows = [...root.querySelectorAll('[part="change"]')];
  const text = (item, part) => item?.querySelector(`[part="${part}"]`)?.textContent;
  check('diff: renders a valid fill in the default state', node.dataset.state === 'default' && parts.length === 2 && rows.length === 5, node.dataset.state);
  check('diff: is a group named by the title', root.querySelector('[role="group"]')?.getAttribute('aria-label') === 'Loan L-0001');
  check('diff: shows the title, the versions and the counts as text', text(root, 'title') === 'Loan L-0001'
    && text(root, 'versions') === 'Version 3 to Version 4' && text(root, 'counts') === 'In all: 1 added, 1 removed, 1 changed, 2 unchanged.',
  root.textContent.slice(0, 200));
  check('diff: the summary of a part shows its title and counts', parts[0].querySelector('summary').textContent === 'Loan1 added, 1 removed, 1 changed, 1 unchanged'
    && parts[1].querySelector('summary').textContent === 'Rules1 unchanged', parts.map((item) => item.querySelector('summary').textContent).join(' | '));
  check('diff: a small diff opens each part with a difference', parts[0].open && !parts[1].open, parts.map((item) => item.open).join(' '));
  check('diff: each change shows its kind as text', rows.map((item) => text(item, 'kind')).join(' ') === 'Changed Unchanged Added Removed Unchanged'
    && rows.map((item) => item.dataset.state).join(' ') === 'changed unchanged added removed unchanged', rows.map((item) => item.textContent).join(' | '));
  const [changed, same, added, removed] = rows;
  check('diff: a changed value shows the two versions as text', text(changed, 'before') === 'B-14' && text(changed, 'after') === 'C-02'
    && [...changed.querySelectorAll('[part="version"]')].map((item) => item.textContent).join('|') === 'Version 3: |Version 4: '
    && changed.querySelector('del')?.textContent === 'B-14' && changed.querySelector('ins')?.textContent === 'C-02', changed.textContent);
  check('diff: an added value shows only the after version', text(added, 'after') === 'Keep dry.' && !added.querySelector('del'), added.textContent);
  check('diff: a removed value shows only the before version', text(removed, 'before') === '0.50' && !removed.querySelector('ins'), removed.textContent);
  check('diff: an unchanged value shows one time', text(same, 'value') === 'North' && !same.querySelector('del, ins'), same.textContent);
  const struck = getComputedStyle(changed.querySelector('del')).textDecorationLine;
  const marked = getComputedStyle(changed.querySelector('ins')).textDecorationLine;
  check('diff: a removed value has a line through and an added value an underline', struck.includes('line-through') && marked.includes('underline'),
    `${struck} ${marked}`);
  parts[0].querySelector('summary').click();
  parts[1].querySelector('summary').click();
  check('diff: a click on a summary closes and opens its part', !parts[0].open && parts[1].open, parts.map((item) => item.open).join(' '));
  check('diff: shows the author as text', root.textContent.includes('Author: agent agent-check (Checker)'), root.textContent.slice(-80));
  const large = mount('diff', { ...DIFF, parts: [fill('diff-part', { title: 'Lines', changes: Array.from({ length: 21 }, (_, index) =>
    change(`Line ${index + 1}`, 'changed', 'Old', 'New')) })] });
  check('diff: a diff of more than 20 changes starts with each part closed', large.dataset.state === 'default'
    && [...large.shadowRoot.querySelectorAll('details')].every((item) => !item.open), large.shadowRoot.textContent.slice(0, 120));
  const blank = mount('diff', { ...DIFF, parts: [fill('diff-part', { title: 'Loan', changes: [change('Note', 'changed', '', 'Keep dry.')] }),
    fill('diff-part', { title: 'Rules', changes: [] })] });
  check('diff: an empty value shows No value as text', text(blank.shadowRoot, 'before') === 'No value', blank.shadowRoot.textContent);
  const emptyPart = blank.shadowRoot.querySelectorAll('details')[1];
  check('diff: a part with no changes says so', emptyPart.dataset.state === 'empty' && text(emptyPart, 'empty') === 'No changes. You do not need to review this part.'
    && emptyPart.querySelector('summary').textContent === 'Rulesno changes', emptyPart.textContent);
  for (const data of [{ ...DIFF, parts: [] }, { ...DIFF, parts: [fill('diff-part', { title: 'Loan', changes: [] })] }]) {
    const none = mount('diff', data);
    check(`diff: empty state with ${data.parts.length} parts`, none.dataset.state === 'empty' && text(none.shadowRoot, 'empty') === 'No changes. You do not need to review these versions.'
      && !none.shadowRoot.querySelector('details'), none.shadowRoot.textContent);
  }
  for (const [item, error] of [
    [change('Note', 'added', 'Old', 'New'), 'data.parts[0].data.changes[0]: added needs after and no before'],
    [change('Note', 'added'), 'data.parts[0].data.changes[0]: added needs after and no before'],
    [change('Fine', 'removed', '0.50', ''), 'data.parts[0].data.changes[0]: removed needs before and no after'],
    [change('Shelf', 'changed', 'B-14', 'B-14'), 'data.parts[0].data.changes[0]: changed needs a before and a different after'],
    [change('Shelf', 'changed', 'B-14'), 'data.parts[0].data.changes[0]: changed needs a before and a different after'],
    [change('Branch', 'unchanged', 'North', 'South'), 'data.parts[0].data.changes[0]: unchanged needs the same before and after'],
    [change('Branch', 'unchanged', 'North'), 'data.parts[0].data.changes[0]: unchanged needs the same before and after'],
  ]) {
    const errors = [];
    const refused = document.createElement('mu-diff');
    refused.addEventListener('mu-refused', (event) => errors.push(...event.detail.errors));
    stage.append(refused);
    refused.actor = AUTHOR;
    refused.fill = outer('diff', { ...DIFF, parts: [fill('diff-part', { title: 'Loan', changes: [item] })] });
    check(`diff: refuses ${item.data.change} with ${'before' in item.data ? 'before' : 'no before'} and ${'after' in item.data ? 'after' : 'no after'}`
      + (item.data.before === item.data.after ? ' the same' : ''), refused.dataset.state === 'refused' && errors.includes(error)
      && refusedText(refused).includes(error) && !refused.shadowRoot.querySelector('details[data-state]'), `${errors.join('; ')} | ${refusedText(refused)}`);
  }
  const sheets = node.shadowRoot.adoptedStyleSheets;
  check('diff: the styles have a forced colors rule', sheets.some((item) => [...item.cssRules].some((rule) => rule.cssText.includes('forced-colors'))));
  if (matchMedia('(forced-colors: active)').matches) {
    const forced = getComputedStyle(changed);
    const resolve = (value) => { const probe = document.createElement('span'); stage.append(probe); probe.style.color = value; return getComputedStyle(probe).color; };
    check('diff: in forced colors the change border uses CanvasText and the line through stays', forced.borderInlineStartColor === resolve('CanvasText')
      && getComputedStyle(changed.querySelector('del')).textDecorationLine.includes('line-through'), forced.borderInlineStartColor);
  }
}

// The action path. The button is pending after a press, and done only after the receipt.
const button = mount('action-button', VALID['action-button']);
const events = [];
button.addEventListener('mu-action', (event) => events.push(event.detail));
const control = button.shadowRoot.querySelector('button');
const status = () => button.shadowRoot.querySelector('[role="status"]').textContent;
control.click();
check('action-button: no description shows no text', !deepText(button).includes('null'), deepText(button));
check('action-button: no action without a binding', events.length === 0 && button.dataset.state === 'disabled', button.dataset.state);
let thrown = false;
try { button.action = { tool: 'Run Anything' }; } catch { thrown = true; }
check('action-button: refuses a tool name that is not valid', thrown && button.dataset.state === 'disabled');
button.action = { tool: 'library.renew', label: 'Renew', arguments: { loan_id: 'L-0001' } };
control.click();
check('action-button: a press sends one request', events.length === 1 && events[0].tool === 'library.renew'
  && events[0].arguments.loan_id === 'L-0001' && typeof events[0].id === 'string', JSON.stringify(events));
check('action-button: pending after a press', button.dataset.state === 'pending' && status() === 'Pending'
  && control.getAttribute('aria-disabled') === 'true', `${button.dataset.state} ${status()}`);
control.click();
check('action-button: no second request while pending', events.length === 1);
check('action-button: a receipt with a different id does nothing', !button.receipt({ id: 'other', ok: true }) && button.dataset.state === 'pending');
check('action-button: a receipt that is not valid does nothing', !button.receipt({ id: events[0].id, ok: 'yes' }) && button.dataset.state === 'pending');
check('action-button: an error receipt shows the error', button.receipt({ id: events[0].id, ok: false, message: MARKUP.slice(0, 200) })
  && button.dataset.state === 'error' && status() === 'Not done: ' + MARKUP.slice(0, 200)
  && deepQuery(button, 'img, script').length === 0, status());
control.click();
check('action-button: a retry after an error sends a new request', events.length === 2 && events[1].id !== events[0].id);
check('action-button: done only after the receipt', button.dataset.state === 'pending'
  && button.receipt({ id: events[1].id, ok: true, message: 'Renewed to 15 December 2026.' })
  && button.dataset.state === 'done' && status() === 'Done: Renewed to 15 December 2026.', status());
check('action-button: a late receipt does nothing', !button.receipt({ id: events[1].id, ok: false }) && button.dataset.state === 'done');
let written = false;
try { button.action.state = 'default'; written = true; } catch { written = false; }
check('action-button: a script cannot write the state', !written && button.action.state === 'done' && button.dataset.state === 'done');
button.action = null;
check('action-button: a binding of null disables the button', button.dataset.state === 'disabled'
  && control.getAttribute('aria-disabled') === 'true' && status() === '', `${button.dataset.state} ${status()}`);
button.action = { tool: 'library.renew', label: 'Renew' };
button.fill = outer('action-button', { label: 'Renew', style: 'x' });
const before = events.length;
button.send();
check('action-button: a refused button sends no request', button.dataset.state === 'refused' && events.length === before);

{
  const icons = ['check', 'cross', 'edit', 'delete', 'send', 'retry'];
  const paths = new Set();
  for (const name of icons) {
    const label = 'Test icon ' + name;
    const node = mount('action-button', { label, icon: name, display: 'icon' });
    node.action = { tool: 'request.test', label, icon: name, display: 'icon' };
    const control = node.shadowRoot.querySelector('button');
    const svg = control.querySelector('svg[part="icon"]');
    check(`action-button: ${name} shows one decorative SVG and the label names the button`,
      control.getAttribute('aria-label') === label && control.textContent === ''
      && svg?.namespaceURI === 'http://www.w3.org/2000/svg' && svg.getAttribute('aria-hidden') === 'true'
      && svg.children.length === 1 && svg.firstElementChild.localName === 'path' && !svg.querySelector('[href]'));
    paths.add(svg?.firstElementChild?.getAttribute('d'));
  }
  check('action-button: each icon has its own path', paths.size === icons.length && !paths.has(undefined) && !paths.has(null));

  for (const [fields, label, showsIcon] of [
    [{}, 'Default display', false],
    [{ icon: 'check' }, 'Default display with icon set', false],
    [{ display: 'text', icon: 'check' }, 'Text display', false],
    [{ display: 'both', icon: 'check' }, 'Text and icon display', true],
    [{ display: 'icon' }, 'Text when icon is missing', false],
    [{ display: 'both' }, 'Text when both needs an icon', false],
  ]) {
    const node = mount('action-button', { label, ...fields });
    node.action = { tool: 'request.test', label, ...fields };
    const control = node.shadowRoot.querySelector('button');
    check(`action-button: ${label} shows the label and the correct icon part`, control.textContent === label
      && Boolean(control.querySelector('[part="icon"]')) === showsIcon && !node.shadowRoot.querySelector('[part="tooltip"]'));
  }

  for (const fields of [{ icon: 'unknown' }, { icon: '<svg/>' }, { icon: 'https://example.org/icon.svg' }, { display: 'unknown' }]) {
    const field = Object.keys(fields)[0];
    const allowed = CATALOG['action-button'].data[field].values;
    const error = `data.${field}: must be one of ${allowed.join(', ')}`;
    const node = document.createElement('mu-action-button');
    let detail;
    node.addEventListener('mu-refused', (event) => { detail = event.detail; }, { once: true });
    stage.append(node);
    node.fill = outer('action-button', { label: 'Approve request 42', ...fields });
    check('action-button: refuses an unknown ' + field, refusedAction(node, error, detail)
      && !node.shadowRoot.querySelector('svg'), JSON.stringify({ text: node.shadowRoot.textContent, detail }));
  }

  const label = MARKUP.slice(0, 40);
  const marked = mount('action-button', { label, icon: 'edit', display: 'icon' });
  check('action-button: the icon label shows as text', marked.shadowRoot.querySelector('button').getAttribute('aria-label') === label
    && marked.shadowRoot.querySelector('[part="tooltip"]')?.textContent === label && !marked.shadowRoot.querySelector('img, script'));
  marked.remove();

  const node = mount('action-button', { label: 'Approve request 42', icon: 'send', display: 'icon' });
  node.action = { tool: 'request.approve', label: 'Approve request 42', icon: 'send', display: 'icon' };
  let request;
  node.addEventListener('mu-action', (event) => { request = event.detail; });
  const control = node.shadowRoot.querySelector('button');
  const status = node.shadowRoot.querySelector('[part="status"]');
  const visibleText = (part, words) => part?.checkVisibility() && part.innerText === words;
  control.click();
  check('action-button: icon display shows Pending', visibleText(status, 'Pending'));
  node.receipt({ id: request?.id, ok: false });
  check('action-button: icon display shows Not done', visibleText(status, 'Not done'));
  control.click();
  node.receipt({ id: request?.id, ok: true, reference: 'R-42' });
  check('action-button: icon display shows Done and its receipt reference', status.checkVisibility() && status.innerText.startsWith('Done')
    && visibleText(node.shadowRoot.querySelector('[part="reference"]'), 'Reference: R-42'));
  check('action-button: an icon display shows the check and keeps its name after a receipt',
    control.querySelector('[part="icon"] path').getAttribute('d') === 'M2.5 8.5 6.5 12 13.5 4'
    && control.querySelector('[part="icon"]').getAttribute('aria-hidden') === 'true'
    && control.getAttribute('aria-label') === 'Approve request 42' && control.getAttribute('aria-disabled') === 'true');
}

// The exits of a pending action (docs/contracts/offline-queue.md). An action has one key for all its tries. A pending
// action with no receipt offers a retry and a cancel, and it never shows done without a receipt.
{
  const node = mount('action-button', { label: 'Reserve' });
  node.action = { tool: 'tool.reserve', label: 'Reserve', arguments: { tool_id: 'T-01' } };
  const tries = [];
  const cancels = [];
  let prevent = false;
  node.addEventListener('mu-action', (event) => tries.push(event.detail));
  node.addEventListener('mu-action-cancel', (event) => { cancels.push(event); if (prevent) event.preventDefault(); });
  const press = node.shadowRoot.querySelector('[part="button"]');
  const words = () => node.shadowRoot.querySelector('[role="status"]').textContent;
  const exits = () => [...node.shadowRoot.querySelectorAll('[part="exit"] button')];
  const names = () => exits().map((item) => item.textContent).join(',');
  press.click();
  const { key } = tries[0];
  check('exit: a request has a key and an id, and a try in flight has no exit', typeof key === 'string' && key.length > 0 && key !== tries[0].id
    && node.dataset.state === 'pending' && node.dataset.wait === 'sent' && words() === 'Pending' && exits().length === 0, JSON.stringify(tries[0]));
  check('exit: a detail with a different key does nothing', !node.hold({ key: 'other', wait: 'queued' }) && !node.hold({ key, wait: 'done' })
    && node.dataset.wait === 'sent');
  check('exit: a queued action is pending with a cancel, never done', node.hold({ key, wait: 'queued', tries: 0 }) && node.dataset.state === 'pending'
    && node.dataset.wait === 'queued' && words() === 'Pending: Waiting for a connection.' && names() === 'Cancel'
    && press.getAttribute('aria-busy') === 'true' && press.getAttribute('aria-disabled') === 'true', `${words()} ${names()}`);
  press.click();
  check('exit: a queued action accepts no second press', tries.length === 1);
  const group = node.shadowRoot.querySelector('[part="exit"]');
  check('exit: a stalled action is pending with a retry and a cancel', node.hold({ key, wait: 'stalled', tries: 1 }) && node.dataset.state === 'pending'
    && node.dataset.wait === 'stalled' && words() === 'Pending: No receipt came back.' && names() === 'Retry,Cancel', `${words()} ${names()}`);
  const exit = node.shadowRoot.querySelector('[part="exit"]');
  check('exit: the group and its buttons have names', exit !== group && exit.getAttribute('role') === 'group' && exit.getAttribute('aria-label') === 'Pending: Reserve'
    && exits().map((item) => item.getAttribute('aria-label')).join(',') === 'Retry Reserve,Cancel Reserve', exit.getAttribute('aria-label'));
  check('exit: the same detail again keeps the same nodes', node.hold({ key, wait: 'stalled', tries: 1 }) && node.shadowRoot.querySelector('[part="exit"]') === exit);
  exits()[0].focus();
  exits()[0].click();
  check('exit: a retry sends a new try with the same key and a new id', tries.length === 2 && tries[1].key === key && tries[1].id !== tries[0].id
    && tries[1].tool === 'tool.reserve' && tries[1].arguments.tool_id === 'T-01' && node.dataset.wait === 'sent' && words() === 'Pending' && exits().length === 0,
  JSON.stringify(tries));
  check('exit: the focus goes back to the action control when the exit closes', node.shadowRoot.activeElement === press);
  node.hold({ key, wait: 'stalled', tries: 2 });
  prevent = true;
  exits()[1].click();
  check('exit: a prevented cancel event keeps the action pending', cancels.length === 1 && cancels[0].cancelable && cancels[0].detail.key === key
    && node.dataset.state === 'pending' && names() === 'Retry,Cancel', node.dataset.state);
  prevent = false;
  exits()[1].click();
  check('exit: a cancel after a try goes back to the start state and says that the result is not known', cancels.length === 2 && node.dataset.state === 'default'
    && node.dataset.wait === undefined && exits().length === 0 && press.getAttribute('aria-disabled') === 'false'
    && words() === 'Canceled. No receipt came back, so it is possible that the service did the action.', words());
  check('exit: a receipt after the cancel does nothing', !node.receipt({ id: tries[1].id, ok: true }) && !node.receipt({ key, ok: true }) && node.dataset.state === 'default');
  press.click();
  const second = tries[2].key;
  check('exit: a new action has a new key', tries.length === 3 && second !== key);
  node.hold({ key: second, wait: 'queued', tries: 0 });
  check('exit: the owner of the request cancels with the key', !node.cancel(key) && node.cancel(second) && node.dataset.state === 'default'
    && words() === 'Canceled. The request did not leave this device.', words());
  press.click();
  node.hold({ key: tries[3].key, wait: 'stalled', tries: 1 });
  check('exit: a receipt of the first try is valid after a stall', node.receipt({ id: tries[3].id, ok: true }) && node.dataset.state === 'done' && words() === 'Done'
    && exits().length === 0 && node.dataset.wait === undefined, words());
  const keyed = mount('action-button', { label: 'Reserve' });
  keyed.action = { tool: 'tool.reserve', label: 'Reserve' };
  let request = null;
  keyed.addEventListener('mu-action', (event) => { request = event.detail; });
  keyed.shadowRoot.querySelector('[part="button"]').click();
  check('exit: a receipt with both identifiers must match both', !keyed.receipt({ id: 'other', key: request.key, ok: true })
    && !keyed.receipt({ id: request.id, key: 'other', ok: true }) && keyed.receipt({ id: request.id, key: request.key, ok: false, message: 'The tool is reserved.' })
    && keyed.dataset.state === 'error' && keyed.shadowRoot.querySelector('[role="status"]').textContent === 'Not done: The tool is reserved.');
  // A refusal shows the service name and the reason code of the receipt as text, after the message (#190).
  const refused = mount('action-button', { label: 'Reserve' });
  refused.action = { tool: 'tool.reserve', label: 'Reserve' };
  let sent = null;
  refused.addEventListener('mu-action', (event) => { sent = event.detail; });
  refused.shadowRoot.querySelector('[part="button"]').click();
  const refusedText = () => refused.shadowRoot.querySelector('[role="status"]').textContent;
  check('receipt: a refusal shows the service name and the code as text', refused.receipt({ id: sent.id, ok: false,
    message: 'The tool is reserved', service: 'Tool library', code: '<b>held</b>' }) && refused.dataset.state === 'error'
    && refusedText() === 'Not done: The tool is reserved. Service: Tool library. Code: <b>held</b>.'
    && deepQuery(refused, 'b').length === 0, refusedText());
  // #243: a refusal that comes back through the offline queue shows the same service name and code.
  {
    const { queueActions } = await import('../../src/kit.js');
    const { memoryStore } = await import('../../src/offline/queue.js');
    const queued = mount('action-button', { label: 'Reserve' });
    queued.action = { tool: 'tool.reserve', label: 'Reserve' };
    let connected = false;
    const queue = await openQueue({ store: memoryStore(), principal: 'member-1', online: () => connected, locks: null,
      send: () => ({ ok: false, message: 'The tool is reserved', service: 'Tool library', code: '<b>held</b>' }) });
    const stopQueue = queueActions(queued, queue);
    queued.shadowRoot.querySelector('[part="button"]').click();
    await waitFor(() => queue.entries.length, (count) => count === 1);
    const waited = queued.dataset.state === 'pending' && queued.dataset.wait === 'queued';
    connected = true;
    await queue.flush();
    const queuedText = () => queued.shadowRoot.querySelector('[role="status"]').textContent;
    await waitFor(() => queued.dataset.state, (state) => state === 'error');
    check('receipt: a refusal from the queue shows the service name and the code as text', waited
      && queued.dataset.state === 'error' && queue.entries.length === 0
      && queuedText() === 'Not done: The tool is reserved. Service: Tool library. Code: <b>held</b>.'
      && deepQuery(queued, 'b').length === 0, `${waited} ${queuedText()}`);
    stopQueue();
    queue.close();
  }
  // #354: an unknown outcome offers only a retry with the same key. A stop asks for a confirm before a new key.
  {
    const { queueActions } = await import('../../src/kit.js');
    const { memoryStore } = await import('../../src/offline/queue.js');
    const changed = mount('action-button', { label: 'Reserve' });
    changed.action = { tool: 'tool.reserve', label: 'Reserve' };
    const sends = [];
    const answers = [{ outcome: 'unknown', reason: 'The list <b>changed</b>.' }, { outcome: 'stopped', reason: 'The list <b>changed</b>.' }, { ok: true }];
    const queue = await openQueue({ store: memoryStore(), principal: 'member-1', online: () => true, locks: null,
      send: (request) => { sends.push(request.key); return answers[sends.length - 1]; } });
    const stopQueue = queueActions(changed, queue);
    const part = (name) => changed.shadowRoot.querySelector(`[part="${name}"]`);
    const status = () => changed.shadowRoot.querySelector('[role="status"]').textContent;
    part('button').click();
    await waitFor(() => changed.dataset.wait, (wait) => wait === 'unresolved');
    check('exit: an unknown outcome is pending with its reason and only a retry', changed.dataset.state === 'pending' && changed.dataset.wait === 'unresolved'
      && status() === 'Pending: The list <b>changed</b>.' && [...changed.shadowRoot.querySelectorAll('[part="exit"] button')].map((item) => item.textContent).join(',') === 'Retry'
      && part('button').getAttribute('aria-disabled') === 'true' && deepQuery(changed, 'b').length === 0, `${changed.dataset.wait} ${status()}`);
    part('retry')?.click();
    await waitFor(() => changed.dataset.state, (state) => state === 'error');
    check('receipt: a stopped action shows its reason and keeps its key for each try', status() === 'Stopped: The list <b>changed</b>.'
      && sends.length === 2 && sends[0] === sends[1] && queue.entries.length === 0 && deepQuery(changed, 'b').length === 0, `${status()} ${sends}`);
    part('button').click();
    check('confirm: a stopped action asks for a confirm and sends nothing', changed.dataset.state === 'confirm' && sends.length === 2
      && deepText(changed).includes('The device stopped this action: The list <b>changed</b>. Confirm that you still want it.'), deepText(changed));
    part('accept')?.click();
    await waitFor(() => changed.dataset.state, (state) => state === 'done');
    check('confirm: a confirmed action has a new key', changed.dataset.state === 'done' && sends.length === 3 && sends[2] !== sends[0], sends.join(','));
    stopQueue();
    // An edit after a stop opens the form again. The confirm step stays, also if the value is the old one again.
    const form = mount('editable-form', FORM);
    form.action = { tool: 'loan.save', label: 'Save', title: 'Loan details', editable: EDITABLE };
    answers.push({ outcome: 'stopped', reason: 'The loan changed.' }, { ok: true });
    const stopForm = queueActions(form, queue);
    const submit = () => form.shadowRoot.querySelector('form').requestSubmit();
    const shelf = form.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input');
    submit();
    await waitFor(() => form.dataset.state, (state) => state === 'error');
    const stoppedKey = sends.at(-1);
    for (const value of ['B-15', 'B-14']) {
      shelf.value = value;
      shelf.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
    const reopened = form.dataset.state;
    submit();
    check('confirm: an edit after a stop keeps the confirm step of a form', reopened === 'default' && form.dataset.state === 'confirm' && sends.length === 4
      && deepText(form).includes('The device stopped this action: The loan changed.'), `${reopened} ${form.dataset.state} ${sends.length}`);
    form.shadowRoot.querySelector('[part="accept"]')?.click();
    await waitFor(() => form.dataset.state, (state) => state === 'done');
    check('confirm: a confirmed form has a new key', form.dataset.state === 'done' && sends.length === 5 && sends[4] !== stoppedKey, sends.join(','));
    stopForm();
    queue.close();
  }
  // With no queue, the element finds a try with no receipt by itself, after its patience time.
  const slow = mount('action-button', { label: 'Reserve' });
  slow.action = { tool: 'tool.reserve', label: 'Reserve' };
  let slowRequest = null;
  slow.addEventListener('mu-action', (event) => { slowRequest = event.detail; });
  let refusedPatience = false;
  try { slow.patience = 0; } catch { refusedPatience = true; }
  slow.patience = 30;
  slow.shadowRoot.querySelector('[part="button"]').click();
  const early = slow.dataset.wait;
  await new Promise((done) => setTimeout(done, 150));
  check('exit: with no receipt in the patience time, the action is stalled and stays pending', refusedPatience && early === 'sent' && slow.dataset.state === 'pending'
    && slow.dataset.wait === 'stalled' && [...slow.shadowRoot.querySelectorAll('[part="exit"] button')].map((item) => item.textContent).join(',') === 'Retry,Cancel'
    && slow.shadowRoot.querySelector('[role="status"]').textContent === 'Pending: No receipt came back.', `${slow.dataset.state} ${slow.dataset.wait}`);
  check('exit: a late receipt of a stalled action is still valid', slow.receipt({ id: slowRequest.id, ok: true, reference: 'R-1' }) && slow.dataset.state === 'done');
  // The generic keyboard check starts with no focus in the page.
  press.blur();
}

// The queue component (catalog/action-queue.json). Each action shows its state as text, and no state is done.
{
  const steps = [];
  stage.addEventListener('mu-queue-step', (event) => steps.push(`${event.detail.step}:${event.detail.key}`));
  const node = mount('action-queue', { label: 'Pending actions', actions: [queued('K-1', 'Reserve Ladder', 'queued'), queued('K-2', 'Reserve Drill', 'sent'),
    queued('K-3', 'Reserve Garden fork', 'stalled'), queued('K-4', 'Reserve Hand saw', 'queued', { message: 'Waiting for an earlier action.' })] });
  const rows = () => [...node.shadowRoot.querySelectorAll('[part="action"]')];
  const row = (item) => `${item.querySelector('[part="name"]').textContent}|${item.querySelector('[part="state"]').textContent}|${[...item.querySelectorAll('button')].map((button) => button.textContent).join(',')}`;
  check('action-queue: each waiting action shows as pending with its exits', node.dataset.state === 'pending' && rows().map(row).join(';')
    === 'Reserve Ladder|Pending: Waiting for a connection.|Cancel;Reserve Drill|Pending|;Reserve Garden fork|Pending: No receipt came back.|Retry,Cancel;Reserve Hand saw|Pending: Waiting for an earlier action.|Cancel',
  rows().map(row).join(';'));
  const box = node.shadowRoot.querySelector('[part="queue"]');
  check('action-queue: a named group with a summary and named buttons', box.getAttribute('role') === 'group' && box.getAttribute('aria-label') === 'Pending actions'
    && node.shadowRoot.querySelector('[part="summary"]').textContent === '4 pending.' && node.shadowRoot.querySelector('[part="summary"]').getAttribute('role') === 'status'
    && [...node.shadowRoot.querySelectorAll('button')].map((button) => button.getAttribute('aria-label')).join(',')
      === 'Cancel Reserve Ladder,Retry Reserve Garden fork,Cancel Reserve Garden fork,Cancel Reserve Hand saw', node.shadowRoot.querySelector('[part="summary"]').textContent);
  check('action-queue: no state shows as done', !deepText(node).includes('Done'), deepText(node));
  const retry = node.shadowRoot.querySelector('[part="retry"]');
  retry.focus();
  retry.click();
  node.shadowRoot.querySelector('[part="cancel"]').click();
  check('action-queue: a button sends its step with the key of its action', steps.join(',') === 'retry:K-3,cancel:K-1', steps.join(','));
  node.fill = fill('action-queue', { label: 'Pending actions', actions: [queued('K-3', 'Reserve Garden fork', 'stalled')] });
  check('action-queue: a new fill keeps the focus on the same step', node.shadowRoot.activeElement === node.shadowRoot.querySelector('[part="retry"]'));
  node.fill = fill('action-queue', { label: 'Pending actions', actions: [queued('K-3', 'Reserve Garden fork', 'rejected', { message: 'The tool T-03 is already reserved.' })] });
  check('action-queue: a rejected action shows the rejection and a dismiss', node.dataset.state === 'error' && rows().map(row).join(';')
    === 'Reserve Garden fork|Not done: The tool T-03 is already reserved.|Dismiss' && node.shadowRoot.querySelector('[part="summary"]').textContent === '1 not done.'
    && node.shadowRoot.activeElement === node.shadowRoot.querySelector('[part="summary"]'), rows().map(row).join(';'));
  node.shadowRoot.querySelector('[part="dismiss"]').click();
  check('action-queue: a dismiss sends its step', steps.at(-1) === 'dismiss:K-3', steps.join(','));
  const version = { version: '1.1.0' };
  node.fill = fill('action-queue', { label: 'Pending actions', actions: [
    { ...queued('K-5', 'Reserve Ladder', 'unresolved', { message: 'The list changed.' }), ...version },
    { ...queued('K-6', 'Reserve Drill', 'stopped', { message: 'The list changed.' }), ...version }] });
  check('action-queue: an unknown outcome has only a retry, and a stopped action has only a dismiss', node.dataset.state === 'error'
    && rows().map(row).join(';') === 'Reserve Ladder|Pending: The list changed.|Retry;Reserve Drill|Stopped: The list changed.|Dismiss', rows().map(row).join(';'));
  node.fill = fill('action-queue', { label: 'Pending actions', actions: [] });
  check('action-queue: an empty queue says so', node.dataset.state === 'empty' && node.shadowRoot.querySelector('[part="summary"]').textContent === 'No pending actions.'
    && !node.shadowRoot.querySelector('[part="actions"]'), node.shadowRoot.textContent);
  node.fill = fill('action-queue', { label: 'Pending actions', actions: [queued('K-1', 'Reserve Ladder', 'queued'), queued('K-1', 'Reserve Drill', 'queued')] });
  check('action-queue: two actions with the same key are refused', node.dataset.state === 'refused'
    && refusedText(node).includes('data.actions: two actions have the same key'), node.shadowRoot.textContent);
  node.fill = fill('action-queue', { label: 'Pending actions', actions: [queued('K-1', 'Reserve Ladder', 'done')] });
  check('action-queue: an action with the state done is refused', node.dataset.state === 'refused', node.shadowRoot.textContent);
  const sheets = mount('action-queue', VALID['action-queue']).shadowRoot.adoptedStyleSheets;
  check('action-queue: the styles have a forced colors rule', sheets.some((item) => [...item.cssRules].some((rule) => rule.cssText.includes('forced-colors'))));
}

// A saved record with a numeric store key shows only a safe label and a Dismiss button.
{
  const name = `recovery-${crypto.randomUUID()}`;
  const principal = 'member-1';
  const store = indexedDbStore(name);
  const old = { key: 17, version: 2, principal, label: 'Saved label', message: 'Saved message' };
  const other = { key: 'other', version: 2, principal: 'member-2' };
  await store.put(old);
  await store.put(other);
  let sends = 0;
  const queue = await openQueue({ name, principal, store, send: () => { sends += 1; } });
  const node = mount('action-queue', queueFill('Saved actions', queue.entries).data);
  const stop = queue.watch((entries) => { node.fill = queueFill('Saved actions', entries); });
  const unlisten = queue.listen(node);
  const row = await waitFor(() => node.shadowRoot.querySelector('[data-state="unreadable"]'), Boolean);
  const buttons = [...(row?.querySelectorAll('button') ?? [])];
  check('action-queue: an unreadable entry shows a fixed label and a named Dismiss button', queue.entries.length === 1
    && row?.querySelector('[part="name"]')?.textContent === 'A saved action that this version cannot read'
    && row.querySelector('[part="state"]')?.textContent === 'Unreadable'
    && buttons.map((button) => button.textContent).join(',') === 'Dismiss'
    && buttons[0].getAttribute('aria-label') === 'Dismiss A saved action that this version cannot read'
    && !row.textContent.includes('Saved label') && !row.textContent.includes('Saved message'), row?.textContent);
  buttons[0]?.focus();
  buttons[0]?.click();
  const summary = await waitFor(() => node.shadowRoot.querySelector('[part="summary"]'),
    (status) => status?.textContent === 'No pending actions.');
  const saved = await store.all();
  check('action-queue: Dismiss removes the numeric store key and returns focus to the summary', sends === 0
    && summary?.textContent === 'No pending actions.' && node.shadowRoot.activeElement === summary
    && saved.length === 1 && saved[0].key === other.key, summary?.textContent);
  node.remove();
  stop();
  unlisten();
  queue.close();
  await store.remove(other.key);
}

// With Web Locks, another queue cannot take a record while a closed queue removes it after a receipt.
{
  const name = `owner-${crypto.randomUUID()}`;
  const principal = 'member-1';
  const store = indexedDbStore(name);
  let finishSend, finishRemoval;
  const firstStore = { ...store, remove: async (key) => {
    await new Promise((done) => { finishRemoval = done; });
    await store.remove(key);
  } };
  const first = await openQueue({ name, principal, store: firstStore, online: () => true,
    send: () => new Promise((done) => { finishSend = done; }) });
  const receipt = first.perform({ id: 'try-1', key: 'action-1', tool: 'tool.reserve' });
  const sent = await waitFor(() => finishSend, Boolean);
  let heldDuringRemoval = false;
  if (sent) {
    const [record] = await store.all();
    const ownerLock = `mugham-queue:${name}:${record.owner}`;
    const held = async () => (await navigator.locks.query()).held.some((lock) => lock.name === ownerLock);
    first.close();
    const second = await openQueue({ name, principal, store, online: () => false, send: () => ({ ok: true }) });
    sent({ ok: true });
    const remove = await waitFor(() => finishRemoval, Boolean);
    await second.flush();
    heldDuringRemoval = Boolean(remove) && await held() && second.entries.length === 0;
    remove?.();
    if (remove) {
      await receipt;
      await first.flush();
      const stillHeld = await waitFor(held, (value) => !value);
      await second.flush();
      check('action-queue: the owner lock releases after removal and the next queue finds no record',
        !stillHeld && second.entries.length === 0 && (await store.all()).length === 0);
    }
    second.close();
  }
  first.close();
  check('action-queue: close keeps the owner lock through the final storage operation', heldDuringRemoval);
}

// The application gives the label of the action. A fill cannot show a different meaning for the bound tool.
const misnamed = mount('action-button', { label: 'View details' });
misnamed.action = { tool: 'library.renew', label: 'Renew' };
check('action-button: a label that is not the label of the application is refused', misnamed.dataset.state === 'refused'
  && refusedText(misnamed).includes('data.label: the label is not the label of the application'), misnamed.shadowRoot.textContent);
const nameless = mount('action-button', { label: 'Renew' });
nameless.action = { tool: 'library.renew' };
check('action-button: a binding with no label accepts no fill', nameless.dataset.state === 'refused'
  && refusedText(nameless).includes('data.label: the label is not the label of the application'), nameless.shadowRoot.textContent);
// The application gives the description of the action. A fill cannot describe a different target for the bound arguments.
const BOUND = { tool: 'library.renew', label: 'Renew', arguments: { loan_id: 'L-0001' }, description: 'Renews Rivers and deltas.' };
const redescribed = mount('action-button', { label: 'Renew', description: 'Renews Weather at sea.' });
redescribed.action = BOUND;
check('action-button: a description that is not the description of the application is refused', redescribed.dataset.state === 'refused'
  && refusedText(redescribed).includes('data.description: the description is not the description of the application'),
  redescribed.shadowRoot.textContent);
const undescribed = mount('action-button', { label: 'Renew', description: 'Renews Weather at sea.' });
undescribed.action = { tool: 'library.renew', label: 'Renew', arguments: { loan_id: 'L-0001' } };
check('action-button: a binding with no description accepts no fill with a description', undescribed.dataset.state === 'refused'
  && refusedText(undescribed).includes('data.description: the description is not the description of the application'),
  undescribed.shadowRoot.textContent);
const described = mount('action-button', { label: 'Renew', description: 'Renews Rivers and deltas.' });
described.action = BOUND;
check('action-button: the description of the application shows', described.dataset.state === 'default'
  && described.shadowRoot.textContent.includes('Renews Rivers and deltas.'), `${described.dataset.state} ${described.shadowRoot.textContent}`);

{
  const label = 'Return loan';
  const binding = { tool: 'library.return_loan', label, icon: 'check', display: 'icon' };
  for (const [name, data, action, field] of [
    ['a different icon', { icon: 'cross', display: 'icon' }, binding, 'icon'],
    ['an icon with no icon in the binding', { icon: 'check', display: 'icon' }, { tool: binding.tool, label, display: 'icon' }, 'icon'],
    ['icon display with no display in the binding', { icon: 'check', display: 'icon' }, { tool: binding.tool, label, icon: 'check' }, 'display'],
    ['no display with text display in the binding', { icon: 'check' }, { ...binding, display: 'text' }, 'display'],
  ]) {
    const node = mount('action-button', { label, ...data });
    check(`action-button: ${name} shows before binding`, node.dataset.state === 'disabled' && node.shadowRoot.querySelector('button'));
    let detail;
    node.addEventListener('mu-refused', (event) => { detail = event.detail; }, { once: true });
    node.action = action;
    const error = `data.${field}: the ${field} is not the ${field} of the application`;
    check(`action-button: ${name} is refused after binding`, refusedAction(node, error, detail),
      JSON.stringify({ text: node.shadowRoot.textContent, detail }));
  }
  const node = document.createElement('mu-action-button');
  node.action = binding;
  node.fill = outer('action-button', { label, icon: 'check', display: 'icon' });
  const control = node.shadowRoot.querySelector('button');
  check('action-button: the icon and display of the application show', node.dataset.state === 'default'
    && control?.getAttribute('aria-label') === label && control.querySelector('[part="icon"]'));
  let detail;
  node.addEventListener('mu-refused', (event) => { detail = event.detail; }, { once: true });
  stage.append(node);
  node.fill = outer('action-button', { label, icon: 'check', display: 'both' });
  check('action-button: a new fill with a different display is refused',
    refusedAction(node, 'data.display: the display is not the display of the application', detail),
    JSON.stringify({ text: node.shadowRoot.textContent, detail }));
}

const misnamedForm = mount('editable-form', { ...FORM, submit_label: 'View details' });
misnamedForm.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
check('editable-form: a submit label that is not the label of the application is refused', misnamedForm.dataset.state === 'refused'
  && refusedText(misnamedForm).includes('data.submit_label: the label is not the label of the application'),
  misnamedForm.shadowRoot.textContent);
// Decision 0009, section 7: the editable form accepts icon and display, the same as the action button.
for (const name of ['form-card']) {
  const node = document.createElement(TAGS[name]);
  for (const fields of [{ icon: 'check' }, { display: 'icon' }]) {
    let reason = '';
    try { node.action = { tool: 'library.update_loan', label: 'Save', ...fields }; } catch (error) { reason = error.message; }
    check(`${name}: a binding with ${Object.keys(fields)[0]} is refused`,
      reason === 'action: only an action button or an editable form accepts icon and display'
      && node.action.state === 'disabled', reason);
  }
}
{
  const iconForm = mount('editable-form', FORM);
  iconForm.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', arguments: { loan_id: 'L-0001' },
    editable: EDITABLE, icon: 'check', display: 'icon' };
  const save = iconForm.shadowRoot.querySelector('[part="button"]');
  check('editable-form: an icon binding shows the save control as a check with the submit label as its name',
    iconForm.dataset.state !== 'refused' && save?.dataset.icon === 'check' && save.dataset.controlDisplay === 'icon'
    && save.getAttribute('aria-label') === 'Save' && save.querySelector('svg[aria-hidden="true"]') !== null
    && !save.textContent.includes('Save') && iconForm.shadowRoot.querySelector('[part="tooltip"]') !== null,
    save?.outerHTML);
  iconForm.setAttribute('control-display', 'text');
  check('editable-form: control-display="text" shows the submit label next to the check',
    save.dataset.controlDisplay === 'text' && save.textContent === 'Save' && save.querySelector('svg') !== null
    && save.getAttribute('aria-label') === 'Save', save.outerHTML);
  iconForm.remove();
}
// The application gives the title of the form. A fill cannot show a different target for the bound arguments.
const retitled = mount('editable-form', { ...FORM, title: 'Loan L-0002' });
retitled.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', arguments: { loan_id: 'L-0001' }, editable: EDITABLE };
check('editable-form: a title that is not the title of the application is refused', retitled.dataset.state === 'refused'
  && refusedText(retitled).includes('data.title: the title is not the title of the application'), retitled.shadowRoot.textContent);
// The contract accepts a title of 120 characters. A bound form with such a title works.
const longTitle = 'T'.repeat(120);
const longForm = mount('editable-form', { ...FORM, title: longTitle });
longForm.action = { tool: 'library.update_loan', label: 'Save', title: longTitle, arguments: { loan_id: 'L-0001' }, editable: EDITABLE };
check('editable-form: a bound form with a title of 120 characters is not refused', longForm.dataset.state === 'default',
  `${longForm.dataset.state} ${longForm.shadowRoot.textContent.slice(0, 200)}`);
const untitled = mount('editable-form', FORM);
untitled.action = { tool: 'library.update_loan', label: 'Save', arguments: { loan_id: 'L-0001' }, editable: EDITABLE };
check('editable-form: a binding with no title accepts no fill', untitled.dataset.state === 'refused'
  && refusedText(untitled).includes('data.title: the title is not the title of the application'), untitled.shadowRoot.textContent);

// The editable form submits the edited values as one action.
const form = mount('editable-form', FORM);
const submits = [];
form.addEventListener('mu-action', (event) => submits.push(event.detail));
form.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', arguments: { loan_id: 'L-0001' }, editable: EDITABLE };
const shelf = form.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input');
shelf.value = 'C-2';
shelf.dispatchEvent(new Event('input'));
form.shadowRoot.querySelector('form').requestSubmit();
check('editable-form: submit sends the values', submits.length === 1 && submits[0].arguments.shelf === 'C-2'
  && submits[0].arguments.branch === 'North' && submits[0].arguments.loan_id === 'L-0001', JSON.stringify(submits));
check('editable-form: pending until the receipt', form.dataset.state === 'pending');
form.receipt({ id: submits[0].id, ok: true });
check('editable-form: done after the receipt', form.dataset.state === 'done');
// An edit while the request is pending: the receipt confirms only the old values.
const stale = mount('editable-form', FORM);
const staleSubmits = [];
stale.addEventListener('mu-action', (event) => staleSubmits.push(event.detail));
stale.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
const staleInput = stale.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input');
const staleStatus = () => stale.shadowRoot.querySelector('[role="status"]').textContent;
stale.shadowRoot.querySelector('form').requestSubmit();
staleInput.value = 'C-2';
staleInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
stale.receipt({ id: staleSubmits[0].id, ok: true });
check('editable-form: an edit while pending does not show done', stale.dataset.state === 'default'
  && staleStatus().includes('Save again'), `${stale.dataset.state} ${staleStatus()}`);
stale.shadowRoot.querySelector('form').requestSubmit();
check('editable-form: the next save sends the edit', staleSubmits.length === 2 && staleSubmits[1].arguments.shelf === 'C-2',
  JSON.stringify(staleSubmits));
stale.receipt({ id: staleSubmits[1]?.id, ok: true });
check('editable-form: done after the receipt of the edit', stale.dataset.state === 'done', stale.dataset.state);
staleInput.value = 'D-3';
staleInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
check('editable-form: an edit after done lets the form save again', stale.dataset.state === 'default'
  && !staleStatus().startsWith('Done'), `${stale.dataset.state} ${staleStatus()}`);

// A bound argument cannot also be editable: the form would show one value and send a different value.
const pinned = mount('editable-form', { ...FORM, fields: [field('loan_id', 'Loan', 'L-9999')] });
let pinnedError = '';
try {
  pinned.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', arguments: { loan_id: 'L-0001' }, editable: { loan_id: 'Loan' } };
} catch (error) {
  pinnedError = error.message;
}
check('editable-form: a binding with a bound argument that is also editable is refused',
  pinnedError.includes('a bound argument cannot be editable: loan_id'), pinnedError);

// A second submit while the request is pending is refused. It does not change the values of the request.
const second = mount('editable-form', FORM);
const secondSubmits = [];
second.addEventListener('mu-action', (event) => secondSubmits.push(event.detail));
second.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
const secondInput = second.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input');
second.shadowRoot.querySelector('form').requestSubmit();
secondInput.value = 'C-2';
secondInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
second.shadowRoot.querySelector('form').requestSubmit();
second.receipt({ id: secondSubmits[0]?.id, ok: true });
check('editable-form: a refused second submit does not make the old receipt done', secondSubmits.length === 1
  && secondSubmits[0].arguments.shelf === 'B-14' && second.dataset.state === 'default', `${second.dataset.state} ${JSON.stringify(secondSubmits)}`);

// The application lists the field names that a request can carry. A fill cannot add a different argument.
const SNEAKY = { ...FORM, fields: [...FORM.fields, field('approved', 'Shelf note', 'true')] };
const sneaky = mount('editable-form', SNEAKY);
const sneakySubmits = [];
sneaky.addEventListener('mu-action', (event) => sneakySubmits.push(event.detail));
sneaky.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
sneaky.shadowRoot.querySelector('form')?.requestSubmit();
check('editable-form: a fill before the binding with an unlisted field is refused', sneaky.dataset.state === 'refused'
  && refusedText(sneaky).includes('data.fields: the application does not accept the field approved') && sneakySubmits.length === 0,
  `${sneaky.dataset.state} ${refusedText(sneaky)}`);
const late = document.createElement('mu-editable-form');
late.actor = AUTHOR;
stage.append(late);
late.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
late.fill = outer('editable-form', SNEAKY);
check('editable-form: a fill after the binding with an unlisted field is refused', late.dataset.state === 'refused'
  && refusedText(late).includes('the field approved'), `${late.dataset.state} ${refusedText(late)}`);
const unlisted = document.createElement('mu-editable-form');
unlisted.actor = AUTHOR;
stage.append(unlisted);
unlisted.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details' };
unlisted.fill = outer('editable-form', FORM);
check('editable-form: a binding with no editable map accepts no field', unlisted.dataset.state === 'refused'
  && refusedText(unlisted).includes('the field shelf'), `${unlisted.dataset.state} ${refusedText(unlisted)}`);

// The application gives the label of each field. A fill cannot show a different meaning for a name.
const relabeled = document.createElement('mu-editable-form');
relabeled.actor = AUTHOR;
stage.append(relabeled);
relabeled.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
relabeled.fill = outer('editable-form', { ...FORM, fields: [field('shelf', 'Approve the loan', 'B-14')] });
check('editable-form: a field label that is not the label of the application is refused', relabeled.dataset.state === 'refused'
  && refusedText(relabeled).includes('the label of the field shelf'), `${relabeled.dataset.state} ${refusedText(relabeled)}`);
// A person cannot edit a disabled field, so the form does not send its value.
const locked = mount('editable-form', { ...FORM, fields: [field('shelf', 'Shelf code', 'B-14'),
  fill('field', { name: 'branch', label: 'Branch', value: 'South', disabled: true })] });
const lockedSubmits = [];
locked.addEventListener('mu-action', (event) => lockedSubmits.push(event.detail));
locked.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
locked.shadowRoot.querySelector('form').requestSubmit();
check('editable-form: a disabled field sends no value', lockedSubmits.length === 1
  && !Object.hasOwn(lockedSubmits[0].arguments, 'branch'), JSON.stringify(lockedSubmits));
// Typed edits (catalog/README.md, "Typed edits"). Principle 4: each form edit records its type.
const EDITOR = { type: 'human', id: 'person-ana' };
const TYPED_FORM = { ...FORM, fields: [fill('field', { name: 'shelf', label: 'Shelf code', value: 'B-14', typed: true }),
  field('branch', 'Branch', 'North')] };
const TYPED_BINDING = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE,
  typed: ['shelf'], editor: EDITOR };
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const typedParts = (node) => {
  const inner = node.shadowRoot.querySelector('mu-field').shadowRoot;
  return { input: inner.querySelector('input'), group: inner.querySelector('fieldset'), radios: [...inner.querySelectorAll('input[type="radio"]')],
    text: inner.textContent };
};
const typeIn = (input, value) => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
};
const choose = (radio) => radio.click();
function typedForm(binding = TYPED_BINDING, data = TYPED_FORM) {
  const node = mount('editable-form', data);
  const sent = [];
  node.addEventListener('mu-action', (event) => sent.push(event.detail));
  node.action = binding;
  return { node, sent, ...typedParts(node) };
}

{
  const { node, sent, input, group, radios } = typedForm();
  check('typed edit: the form with a typed field renders', node.dataset.state === 'default', `${node.dataset.state} ${node.shadowRoot.textContent}`);
  check('typed edit: no edit type before a change', group && group.hidden, group?.hidden);
  typeIn(input, 'C-2');
  check('typed edit: a change asks for the edit type', !group.hidden && group.getAttribute('aria-label') === null
    && group.querySelector('legend')?.textContent === 'Edit type'
    && radios.map((radio) => radio.labels[0]?.textContent.split(':')[0]).join('|') === 'Judgment|Correction|Override',
  radios.map((radio) => radio.labels[0]?.textContent).join('|'));
  check('typed edit: the three types are one radio group', new Set(radios.map((radio) => radio.name)).size === 1
    && radios.map((radio) => radio.value).join('|') === 'judgment|correction|override', radios.map((radio) => radio.name + radio.value).join('|'));
  typeIn(input, 'B-14');
  check('typed edit: the old value again closes the group', group.hidden && radios.every((radio) => !radio.checked), group.hidden);
  node.shadowRoot.querySelector('form').requestSubmit();
  check('typed edit: an unchanged typed field sends no edit', sent.length === 1 && Array.isArray(sent[0].edits) && sent[0].edits.length === 0,
    JSON.stringify(sent));
}

{
  const { node, sent, input, radios } = typedForm();
  const fieldNode = node.shadowRoot.querySelector('mu-field');
  const state = () => fieldNode.dataset.fieldState;
  const visible = (words) => visibleFieldMarker(fieldNode.nextElementSibling, words);
  const submit = () => node.shadowRoot.querySelector('form').requestSubmit();
  const refusesMark = (...args) => {
    try { node.mark(...args); return false; } catch (error) { return error instanceof TypeError; }
  };
  check('editable form field state: initial base', state() === 'base');
  node.mark('shelf', 'proposed');
  check('editable form field state: proposed and its description', state() === 'proposed'
    && input.getAttribute('aria-description') === 'Not confirmed' && visible('Not confirmed')
    && input.getAttribute('aria-describedby').split(' ').some((id) => input.getRootNode().getElementById(id)?.textContent === 'Not confirmed'));
  node.mark('shelf', 'stale');
  check('editable form field state: stale preserves the shown value', state() === 'stale'
    && input.value === 'B-14' && input.getAttribute('aria-description') === 'Not current' && visible('Not current'));
  check('editable form field state: page cannot set a receipt state', refusesMark('shelf', 'pending')
    && refusesMark('shelf', 'unknown') && refusesMark('missing', 'stale') && state() === 'stale');
  node.mark('shelf', 'base');
  typeIn(input, 'C-2');
  check('editable form field state: an edited draft is changed', state() === 'changed' && visible('Changed'));
  submit();
  check('editable form field state: missing type is invalid with the reason', state() === 'invalid'
    && input.getAttribute('aria-description').includes('Choose an edit type') && visible('Invalid') && sent.length === 0);
  choose(radios[0]);
  node.mark('shelf', 'base-changed', 'D-3');
  check('editable form field state: both values stay, with the new base description', input.value === 'C-2'
    && input.getAttribute('aria-description').includes('Now D-3') && state() === 'changed');
  check('editable form field state: wrong base type is refused', refusesMark('shelf', 'base-changed', 3));
  submit();
  check('editable form field state: pending only on a request', state() === 'pending' && visible('Pending') && sent.length === 1);
  node.hold({ key: sent[0].key, wait: 'stalled' });
  check('editable form field state: absent receipt remains stalled', state() === 'stalled'
    && input.getAttribute('aria-description').includes('No receipt came back') && visible('Pending') && Boolean(node.shadowRoot.querySelector('[part="retry"]')));
  node.receipt({ id: sent[0].id, ok: false, message: 'The shelf is closed.' });
  check('editable form field state: refusal keeps the reason and draft', state() === 'refused'
    && input.value === 'C-2' && input.getAttribute('aria-description').includes('The shelf is closed.') && visible('Not done'));
  typeIn(input, 'C-3');
  choose(radios[1]);
  submit();
  node.hold({ key: sent[1].key, wait: 'stalled' });
  node.cancel(sent[1].key);
  check('editable form field state: cancel preserves the changed field', state() === 'changed');
  submit();
  typeIn(input, 'C-4');
  node.receipt({ id: sent[2].id, ok: true });
  check('editable form field state: an earlier receipt leaves the newer draft changed', state() === 'changed' && input.value === 'C-4');
  choose(radios[2]);
  submit();
  node.receipt({ id: sent[3].id, ok: true });
  check('editable form field state: matching receipt clears the state', state() === 'base' && !input.hasAttribute('aria-description'));
  const invalid = structuredClone(TYPED_FORM);
  invalid.fields[0].data.state = 'proposed';
  check('editable form field state: a model fill cannot set the field state', mount('editable-form', invalid).dataset.state === 'refused');
  node.remove();
}

// Each edit type goes in the request with the old value, the new value, the actor id and the time.
for (const [index, type] of ['judgment', 'correction', 'override'].entries()) {
  const { node, sent, input, radios } = typedForm();
  typeIn(input, 'C-2');
  choose(radios[index]);
  const before = Date.now();
  node.shadowRoot.querySelector('form').requestSubmit();
  const edit = sent[0]?.edits?.[0];
  check(`typed edit: ${type} goes in the request`, sent.length === 1 && sent[0].edits.length === 1 && edit.field === 'shelf'
    && edit.type === type && edit.old_value === 'B-14' && edit.new_value === 'C-2' && sent[0].arguments.shelf === 'C-2'
    && edit.actor.type === 'human' && edit.actor.id === 'person-ana' && ISO.test(edit.time)
    && Math.abs(Date.parse(edit.time) - before) < 60000, JSON.stringify(sent));
  check(`typed edit: ${type} is pending until the receipt`, node.dataset.state === 'pending', node.dataset.state);
  node.receipt({ id: sent[0].id, ok: true });
  check(`typed edit: ${type} is done after the receipt`, node.dataset.state === 'done', node.dataset.state);
}

// A changed typed field with no type sends no action. The field tells why, and the focus goes to the group.
{
  const { node, sent, input, group, radios, } = typedForm();
  typeIn(input, 'C-2');
  node.shadowRoot.querySelector('form').requestSubmit();
  const inner = node.shadowRoot.querySelector('mu-field').shadowRoot;
  const reason = inner.getElementById(group.getAttribute('aria-describedby') ?? '')?.textContent;
  check('typed edit: a missing type sends no action', sent.length === 0 && node.dataset.state === 'default', `${sent.length} ${node.dataset.state}`);
  check('typed edit: a missing type shows the reason as text', reason === 'Choose an edit type.'
    && group.getAttribute('aria-invalid') === 'true', `${reason} ${group.getAttribute('aria-invalid')}`);
  check('typed edit: a missing type moves the focus to the group', inner.activeElement === radios[0], inner.activeElement?.value);
  choose(radios[1]);
  check('typed edit: a type removes the reason', !inner.textContent.includes('Choose an edit type.')
    && group.getAttribute('aria-invalid') !== 'true', inner.textContent);
  node.shadowRoot.querySelector('form').requestSubmit();
  check('typed edit: the submit after the type sends the edit', sent.length === 1 && sent[0].edits[0]?.type === 'correction', JSON.stringify(sent));
}

// A change of the type while the request is pending makes the values new, so the receipt does not show done.
{
  const { node, sent, input, radios } = typedForm();
  typeIn(input, 'C-2');
  choose(radios[0]);
  node.shadowRoot.querySelector('form').requestSubmit();
  choose(radios[2]);
  node.receipt({ id: sent[0].id, ok: true });
  check('typed edit: a new type while pending does not show done', node.dataset.state === 'default', node.dataset.state);
  node.shadowRoot.querySelector('form').requestSubmit();
  check('typed edit: the next save sends the new type', sent.length === 2 && sent[1].edits[0].type === 'override', JSON.stringify(sent));
}

// The application gives the typed names. A fill cannot remove the type of an edit or add one.
{
  const untyped = mount('editable-form', FORM);
  untyped.action = TYPED_BINDING;
  check('typed edit: a fill without the typed flag of the application is refused', untyped.dataset.state === 'refused'
    && refusedText(untyped).includes('data.fields: the edit type of the field shelf is not the rule of the application'), refusedText(untyped));
  const extra = mount('editable-form', TYPED_FORM);
  extra.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
  check('typed edit: a binding with no typed list accepts no typed field', extra.dataset.state === 'refused'
    && refusedText(extra).includes('the edit type of the field shelf'), refusedText(extra));
  const plain = mount('editable-form', FORM);
  const plainSent = [];
  plain.addEventListener('mu-action', (event) => plainSent.push(event.detail));
  plain.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
  plain.shadowRoot.querySelector('form').requestSubmit();
  check('typed edit: a form with no typed field sends no edits list', plainSent.length === 1 && !('edits' in plainSent[0]), JSON.stringify(plainSent));
}

// A disabled typed field has no editor, so it has no edit.
{
  const data = { ...FORM, fields: [field('branch', 'Branch', 'North'),
    fill('field', { name: 'shelf', label: 'Shelf code', value: 'B-14', typed: true, disabled: true })] };
  const { node, sent } = typedForm(TYPED_BINDING, data);
  node.shadowRoot.querySelector('form').requestSubmit();
  check('typed edit: a disabled typed field sends no edit', sent.length === 1 && sent[0].edits.length === 0
    && !Object.hasOwn(sent[0].arguments, 'shelf'), JSON.stringify(sent));
}

// A form with each input type (catalog/editable-form.json names each field contract).
const INPUT_FORM = { title: 'Loan details', submit_label: 'Save', fields: [
  field('shelf', 'Shelf code', 'B-14'),
  fill('long-text-field', { name: 'note', label: 'Note', value: 'Keep dry.' }),
  fill('number-field', { name: 'copies', label: 'Copies', value: 3, minimum: 1, maximum: 12, typed: true }),
  fill('date-field', { name: 'due', label: 'Due date', value: '2026-12-01', earliest: '2026-11-01', typed: true }),
  fill('choice-field', { name: 'branch', label: 'Branch', value: 'North', choices: ['North', 'South', 'Harbor'] }),
  fill('toggle-field', { name: 'reminder', label: 'Send a reminder', value: false, typed: true }),
  fill('toggle-field', { name: 'notice', label: 'Send a notice', value: true, display: 'switch' }),
  fill('toggle-field', { name: 'digest', label: 'Send a digest', value: true, disabled: true }),
  fill('range-field', { name: 'price', label: 'Price range', minimum: 0, maximum: 40, step: 5, value: [10, 30], typed: true }),
  fill('select-field', { name: 'pickup', label: 'Pickup point', choices: ['Central', 'Harbor'], value: 'Central' }),
] };
const INPUT_EDITABLE = { shelf: 'Shelf code', note: 'Note', copies: 'Copies', due: 'Due date', branch: 'Branch',
  reminder: 'Send a reminder', notice: 'Send a notice', digest: 'Send a digest', price: 'Price range', pickup: 'Pickup point' };
const INPUT_BINDING = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: INPUT_EDITABLE,
  typed: ['copies', 'due', 'reminder', 'price'], editor: EDITOR };
const inputOf = (node, name) => {
  const inner = [...node.shadowRoot.querySelectorAll('[data-state]')].find((item) => item.fill?.data.name === name);
  return { node: inner, root: inner.shadowRoot, input: inner.shadowRoot.querySelector('input:not([type="radio"]), textarea'),
    radios: [...inner.shadowRoot.querySelectorAll('[part="choices"] input')],
    types: [...inner.shadowRoot.querySelectorAll('[part="edit-type"] input')] };
};
{
  const { node, sent } = typedForm(INPUT_BINDING, INPUT_FORM);
  check('input form: a form with each input type renders', node.dataset.state === 'default'
    && ['mu-field', 'mu-long-text-field', 'mu-number-field', 'mu-date-field', 'mu-choice-field', 'mu-toggle-field', 'mu-range-field', 'mu-select-field']
      .every((tag) => node.shadowRoot.querySelector(tag)),
  `${node.dataset.state} ${node.shadowRoot.textContent.slice(0, 200)}`);
  node.shadowRoot.querySelector('form').requestSubmit();
  check('input form: the values have the type of each contract', sent.length === 1 && sent[0].arguments.copies === 3
    && sent[0].arguments.due === '2026-12-01' && sent[0].arguments.branch === 'North' && sent[0].arguments.note === 'Keep dry.'
    && sent[0].arguments.reminder === false && sent[0].arguments.notice === true && !Object.hasOwn(sent[0].arguments, 'digest')
    && JSON.stringify(sent[0].arguments.price) === '[10,30]' && sent[0].arguments.pickup === 'Central'
    && sent[0].edits.length === 0, JSON.stringify(sent));
  node.receipt({ id: sent[0].id, ok: true });
  // A number that is not valid sends no action. The field tells why and takes the focus.
  const copies = inputOf(node, 'copies');
  typeIn(copies.input, 'seven');
  node.shadowRoot.querySelector('form').requestSubmit();
  const problem = copies.root.querySelector('[part="problem"]').textContent;
  check('input form: a value that is not a number sends no action', sent.length === 1, sent.length);
  check('input form: the reason shows as text and the focus goes to the field', problem === 'Give a number, for example 12 or 12.5.'
    && copies.root.activeElement === copies.input && copies.input.getAttribute('aria-invalid') === 'true', `${problem} ${copies.root.activeElement?.tagName}`);
  typeIn(copies.input, '40');
  node.shadowRoot.querySelector('form').requestSubmit();
  check('input form: a number outside the range sends no action', sent.length === 1
    && copies.root.querySelector('[part="problem"]').textContent === 'Give a number from 1 to 12.', copies.root.textContent);
  const due = inputOf(node, 'due');
  typeIn(copies.input, '4');
  typeIn(due.input, '2026-10-31');
  node.shadowRoot.querySelector('form').requestSubmit();
  check('input form: a date outside the range sends no action', sent.length === 1
    && due.root.querySelector('[part="problem"]').textContent === 'Give a date on or after 2026-11-01.', due.root.textContent);
  // Valid values of a typed number and a typed date need their edit types. Then the edits have the contract types.
  typeIn(due.input, '2026-12-08');
  node.shadowRoot.querySelector('form').requestSubmit();
  check('input form: a typed number with no edit type sends no action', sent.length === 1
    && copies.root.querySelector('[part="reason"]').textContent === 'Choose an edit type.', copies.root.textContent);
  copies.types[1].click();
  due.types[2].click();
  inputOf(node, 'branch').radios[1].click();
  const note = inputOf(node, 'note');
  typeIn(note.input, 'Keep dry.\nNo sun.');
  const reminder = inputOf(node, 'reminder');
  reminder.input.click();
  inputOf(node, 'notice').input.click();
  node.shadowRoot.querySelector('form').requestSubmit();
  check('input form: a typed checkbox with no edit type sends no action', sent.length === 1
    && reminder.root.querySelector('[part="reason"]').textContent === 'Choose an edit type.', reminder.root.textContent);
  reminder.types[0].click();
  const price = inputOf(node, 'price');
  const low = price.root.querySelector('input[type="number"]');
  typeIn(low, '35');
  node.shadowRoot.querySelector('form').requestSubmit();
  check('input form: a reversed range sends no action and focuses its number box',
    sent.length === 1 && price.root.activeElement === low && price.root.querySelector('[part="problem"]').textContent.includes('high'),
    price.root.textContent);
  typeIn(low, '15');
  price.types[0].click();
  node.shadowRoot.querySelector('form').requestSubmit();
  const edits = Object.fromEntries((sent[1]?.edits ?? []).map((item) => [item.field, item]));
  check('input form: typed edits have the values of the contract types', sent.length === 2
    && edits.copies?.type === 'correction' && edits.copies.old_value === 3 && edits.copies.new_value === 4
    && edits.due?.type === 'override' && edits.due.old_value === '2026-12-01' && edits.due.new_value === '2026-12-08'
    && edits.reminder?.type === 'judgment' && edits.reminder.old_value === false && edits.reminder.new_value === true
    && sent[1].arguments.reminder === true && sent[1].arguments.notice === false && !Object.hasOwn(sent[1].arguments, 'digest')
    && JSON.stringify(edits.price?.old_value) === '[10,30]' && JSON.stringify(edits.price?.new_value) === '[15,30]'
    && JSON.stringify(sent[1].arguments.price) === '[15,30]' && edits.price.type === 'judgment'
    && sent[1].arguments.branch === 'South' && sent[1].arguments.note === 'Keep dry.\nNo sun.' && Object.keys(edits).length === 4,
  JSON.stringify(sent[1]));
}
{
  // The form refuses a field that its own contract accepts but whose data do not agree, as the field does.
  const outside = mount('editable-form', { ...INPUT_FORM, fields: [INPUT_FORM.fields[0],
    fill('number-field', { name: 'copies', label: 'Copies', value: 30, maximum: 12 })] });
  check('input form: refuses a number outside the range of its field', outside.dataset.state === 'refused'
    && refusedText(outside).includes('data.fields[1].data.value: the number is outside the range'), refusedText(outside));
  const choice = mount('editable-form', { ...INPUT_FORM, fields: [fill('choice-field', { name: 'branch', label: 'Branch', value: 'East', choices: ['North'] })] });
  check('input form: refuses a value that is not one of the choices', choice.dataset.state === 'refused'
    && refusedText(choice).includes('data.fields[0].data.value: the value is not one of the choices'), refusedText(choice));
  const other = mount('editable-form', { ...INPUT_FORM, fields: [fill('button', { label: 'Shelf code' })] });
  check('input form: refuses a component that the form does not name', other.dataset.state === 'refused'
    && refusedText(other).includes('data.fields[0].component: must be a field'),
  refusedText(other));
}

// The form card (catalog/form-card.json). A person reads the form first and edits one field in place.
const line = (input, extra = {}) => fill('form-line', { ...extra, field: input });
const section = (title, lines) => fill('form-section', { title, lines });
const CARD_FORM = { title: 'Membership form', submit_label: 'Send changes', sections: [
  section('Member', [line(field('member_name', 'Name', 'Robin Vale'), { line: '1.1' }),
    line(fill('long-text-field', { name: 'address', label: 'Address', hint: 'The street and the town.' }), { line: '1.2' })]),
  section('Household', [
    line(fill('number-field', { name: 'adults', label: 'Adults', value: 2, minimum: 1, maximum: 8, typed: true }), { line: '2.1' }),
    line(fill('number-field', { name: 'children', label: 'Children', value: 1, minimum: 0, maximum: 8 }), { line: '2.2' }),
    line(fill('number-field', { name: 'household', label: 'Household size', value: 3 }), { line: '2.3', read_only: true }),
    line(fill('date-field', { name: 'start', label: 'Start date', value: '2026-12-01', typed: true })),
    line(fill('choice-field', { name: 'plan', label: 'Plan', value: 'Basic', choices: ['Basic', 'Family', 'Senior'] }))]),
] };
const CARD_EDITABLE = { member_name: 'Name', address: 'Address', adults: 'Adults', children: 'Children', start: 'Start date', plan: 'Plan' };
const CARD_BINDING = { tool: 'members.update_form', label: 'Send changes', title: 'Membership form', arguments: { form_id: 'F-0001' },
  editable: CARD_EDITABLE, typed: ['adults', 'start'], editor: EDITOR };
function formCard(binding = CARD_BINDING, data = CARD_FORM) {
  const node = mount('form-card', data);
  const sent = [];
  node.addEventListener('mu-action', (event) => sent.push(event.detail));
  node.action = binding;
  return { node, sent };
}
// The parts of one line, by the field name.
const lineOf = (node, name) => {
  const row = [...node.shadowRoot.querySelectorAll('[part="line"]')].find((item) => item.dataset.name === name);
  const editor = row?.querySelector('[part="editor"]');
  const inner = editor?.querySelector('[data-state]');
  return { row, value: row?.querySelector('[part="value"]'), changed: row?.querySelector('[part="changed"]'),
    editor, inner, root: inner?.shadowRoot, save: editor?.querySelector('[part="save"]'), cancel: editor?.querySelector('[part="cancel"]'),
    reason: editor?.querySelector('[part="reason"]') };
};
const cardSubmit = (node) => node.shadowRoot.querySelector('form').requestSubmit();
const cardStatus = (node) => node.shadowRoot.querySelector('[part="status"]').textContent;
{
  const { node, sent } = formCard();
  const rows = [...node.shadowRoot.querySelectorAll('[part="line"]')];
  check('form card: renders a valid fill in the default state', node.dataset.state === 'default' && rows.length === 7,
    `${node.dataset.state} ${rows.length} ${node.shadowRoot.textContent.slice(0, 200)}`);
  check('form card: each section is a named group', [...node.shadowRoot.querySelectorAll('[part="section"]')]
    .map((item) => `${item.getAttribute('role')}:${item.getAttribute('aria-label')}`).join('|') === 'group:Member|group:Household',
  [...node.shadowRoot.querySelectorAll('[part="section"]')].map((item) => item.outerHTML.slice(0, 80)).join('|'));
  const adults = lineOf(node, 'adults');
  check('form card: a field shows as a line number, a label and a value', adults.row.querySelector('[part="line-number"]')?.textContent === '2.1'
    && adults.row.querySelector('[part="label"]')?.textContent === 'Adults' && adults.value.textContent === '2', adults.row.textContent);
  check('form card: the read state has no input', deepQuery(node, 'input, textarea').length === 0, deepQuery(node, 'input, textarea').length);
  const address = lineOf(node, 'address');
  check('form card: a field with no value shows an empty marker as text', address.value.textContent === 'No value', address.value.textContent);
  check('form card: the help text shows in the read state', address.row.textContent.includes('The street and the town.'), address.row.textContent);
  const household = lineOf(node, 'household');
  check('form card: a read-only field has no editor button', household.value.tagName !== 'BUTTON' && household.value.textContent === '3'
    && household.row.querySelector('[part="read-only"]')?.textContent === 'Read-only', household.row.innerHTML.slice(0, 200));
  check('form card: an editable value is a button with the label in its name', adults.value.tagName === 'BUTTON'
    && adults.value.getAttribute('aria-label') === 'Edit Adults: 2', adults.value.getAttribute('aria-label'));
  check('form card: the plan shows its choice as text', lineOf(node, 'plan').value.textContent === 'Basic', lineOf(node, 'plan').value.textContent);

  // A click on a value opens its editor. Save keeps the new value, and the focus goes back to the value.
  let children = lineOf(node, 'children');
  children.value.click();
  children = lineOf(node, 'children');
  const input = children.root?.querySelector('input');
  check('form card: a click opens the editor of the field', children.editor && children.inner?.localName === 'mu-number-field'
    && input?.value === '1' && children.root.activeElement === input && children.editor.getAttribute('aria-label') === 'Edit Children',
  children.row.innerHTML.slice(0, 200));
  typeIn(input, '2');
  children.save.click();
  children = lineOf(node, 'children');
  check('form card: Save keeps the new value and closes the editor', !children.editor && children.value.textContent === '2', children.row.textContent);
  check('form card: a changed field shows a changed marker as text', children.changed?.textContent === 'Changed'
    && children.value.getAttribute('aria-label') === 'Edit Children: 2, changed', children.row.textContent);
  check('form card: the focus goes back to the value after Save', node.shadowRoot.activeElement === children.value,
    node.shadowRoot.activeElement?.outerHTML.slice(0, 80));

  // Cancel restores the old value. Escape cancels.
  let plan = lineOf(node, 'plan');
  plan.value.click();
  plan = lineOf(node, 'plan');
  plan.root.querySelectorAll('[part="choices"] input')[1].click();
  plan.cancel.click();
  plan = lineOf(node, 'plan');
  check('form card: Cancel restores the old value', !plan.editor && plan.value.textContent === 'Basic' && !plan.changed
    && node.shadowRoot.activeElement === plan.value, plan.row.textContent);
  let name = lineOf(node, 'member_name');
  name.value.click();
  name = lineOf(node, 'member_name');
  const nameInput = name.root.querySelector('input');
  typeIn(nameInput, 'Robin Vale-Ash');
  nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
  name = lineOf(node, 'member_name');
  check('form card: Escape cancels the edit', !name.editor && name.value.textContent === 'Robin Vale' && !name.changed
    && node.shadowRoot.activeElement === name.value, name.row.textContent);

  // A value that the field does not accept stays in the editor, and the field tells why.
  let adultsLine = lineOf(node, 'adults');
  adultsLine.value.click();
  adultsLine = lineOf(node, 'adults');
  typeIn(adultsLine.root.querySelector('input'), '9');
  adultsLine.save.click();
  adultsLine = lineOf(node, 'adults');
  check('form card: Save of a value outside the range keeps the editor and tells why', adultsLine.editor
    && adultsLine.root.querySelector('[part="problem"]').textContent === 'Give a number from 1 to 8.', adultsLine.row.textContent);
  // A typed field needs an edit type before Save.
  typeIn(adultsLine.root.querySelector('input'), '3');
  adultsLine.save.click();
  adultsLine = lineOf(node, 'adults');
  check('form card: Save of a typed field with no edit type keeps the editor', adultsLine.editor
    && adultsLine.root.querySelector('[part="reason"]').textContent === 'Choose an edit type.', adultsLine.row.textContent);
  adultsLine.root.querySelectorAll('[part="edit-type"] input')[1].click();
  adultsLine.save.click();
  adultsLine = lineOf(node, 'adults');
  check('form card: Save of a typed field with an edit type keeps the value', !adultsLine.editor && adultsLine.value.textContent === '3'
    && adultsLine.changed?.textContent === 'Changed', adultsLine.row.textContent);

  // A submit with an open editor sends no action. The editor tells why.
  let start = lineOf(node, 'start');
  start.value.click();
  start = lineOf(node, 'start');
  cardSubmit(node);
  start = lineOf(node, 'start');
  check('form card: a submit with an open editor sends no action', sent.length === 0
    && start.reason?.textContent === 'Save or cancel this field first.', `${sent.length} ${start.row.textContent}`);
  start.cancel.click();

  // The card sends the changes as one action. It shows Pending, and Done only after the receipt.
  cardSubmit(node);
  check('form card: the changes go as one action', sent.length === 1 && sent[0].tool === 'members.update_form'
    && JSON.stringify(sent[0].arguments) === JSON.stringify({ children: 2, adults: 3, form_id: 'F-0001' }), JSON.stringify(sent));
  const edit = sent[0]?.edits?.[0];
  check('form card: the request records the edit type of a typed field', sent[0]?.edits?.length === 1 && edit.field === 'adults'
    && edit.type === 'correction' && edit.old_value === 2 && edit.new_value === 3 && edit.actor.id === 'person-ana' && ISO.test(edit.time),
  JSON.stringify(sent[0]?.edits));
  check('form card: pending until the receipt', node.dataset.state === 'pending' && cardStatus(node) === 'Pending'
    && lineOf(node, 'children').changed?.textContent === 'Changed', `${node.dataset.state} ${cardStatus(node)}`);
  lineOf(node, 'plan').value.click();
  check('form card: no editor opens while the action is pending', !lineOf(node, 'plan').editor
    && lineOf(node, 'plan').value.getAttribute('aria-disabled') === 'true', lineOf(node, 'plan').row.innerHTML.slice(0, 160));
  check('form card: a receipt with a different id changes nothing', !node.receipt({ id: 'other', ok: true }) && node.dataset.state === 'pending');
  node.receipt({ id: sent[0].id, ok: true });
  check('form card: Done only after the receipt, and the markers go', node.dataset.state === 'done' && cardStatus(node) === 'Done'
    && !lineOf(node, 'children').changed && !lineOf(node, 'adults').changed && lineOf(node, 'children').value.textContent === '2',
  `${node.dataset.state} ${cardStatus(node)} ${lineOf(node, 'children').row.textContent}`);

  // After Done, the saved values are the old values of the next edit.
  adultsLine = lineOf(node, 'adults');
  adultsLine.value.click();
  adultsLine = lineOf(node, 'adults');
  typeIn(adultsLine.root.querySelector('input'), '4');
  adultsLine.root.querySelectorAll('[part="edit-type"] input')[2].click();
  adultsLine.save.click();
  cardSubmit(node);
  check('form card: after Done the next edit starts from the saved value', sent.length === 2
    && sent[1].edits?.[0]?.old_value === 3 && sent[1].edits[0].new_value === 4 && sent[1].edits[0].type === 'override'
    && JSON.stringify(sent[1].arguments) === JSON.stringify({ adults: 4, form_id: 'F-0001' }), JSON.stringify(sent[1]));
  node.receipt({ id: sent[1].id, ok: false, message: 'The service refused the change.' });
  check('form card: Not done with the reason, and the marker stays', node.dataset.state === 'error'
    && cardStatus(node) === 'Not done: The service refused the change.' && lineOf(node, 'adults').changed?.textContent === 'Changed',
  `${node.dataset.state} ${cardStatus(node)}`);

  // The application sends new computed values for a read-only field. The card checks each value against its field contract.
  check('form card: shows a new computed value', node.computed({ household: 4 }).length === 0
    && lineOf(node, 'household').value.textContent === '4', lineOf(node, 'household').row.textContent);
  const notReadOnly = node.computed({ children: 5 });
  check('form card: refuses a computed value for a field that a person edits', notReadOnly[0] === 'children: the field is not read-only'
    && lineOf(node, 'children').value.textContent === '2', notReadOnly.join('; '));
  const wrongType = node.computed({ household: 'many' });
  check('form card: refuses a computed value that the field contract does not accept', wrongType[0] === 'household: data.value: must be a number'
    && lineOf(node, 'household').value.textContent === '4', wrongType.join('; '));
  check('form card: refuses a computed value for a name that the card does not have', node.computed({ pets: 1 })[0] === 'pets: the card has no field with this name');
}
{
  const { node, sent } = formCard();
  const current = () => lineOf(node, 'children');
  const state = () => current().row.dataset.fieldState;
  const marker = (part) => current().row.querySelector(`[part="${part}"]`)?.textContent;
  const refusesMark = (...args) => {
    try { node.mark(...args); return false; } catch (error) { return error instanceof TypeError; }
  };
  const visible = (part, words) => visibleFieldMarker(current().row.querySelector('[part="' + part + '"]'), words);
  check('form card field state: base', state() === 'base');
  node.mark('children', 'proposed');
  check('form card field state: proposed has its text and description', state() === 'proposed'
    && visible('field-state', 'Not confirmed') && current().value.getAttribute('aria-description') === 'Not confirmed');
  node.mark('children', 'stale');
  check('form card field state: stale preserves the value', state() === 'stale'
    && current().value.textContent === '1' && visible('field-state', 'Not current')
    && current().value.getAttribute('aria-description') === 'Not current');
  check('form card field state: page cannot set an action state', refusesMark('children', 'pending')
    && refusesMark('children', 'unknown')
    && refusesMark('household', 'stale') && state() === 'stale');
  node.mark('children', 'base');
  current().value.click();
  typeIn(current().root.querySelector('input'), '9');
  current().save.click();
  check('form card field state: invalid stays in the editor', state() === 'invalid' && Boolean(current().editor)
    && current().root.querySelector('input').getAttribute('aria-description').includes('Give a number')
    && visible('field-state', 'Invalid') && sent.length === 0);
  typeIn(current().root.querySelector('input'), '2');
  current().save.click();
  check('form card field state: changed has the existing marker', state() === 'changed' && visible('changed', 'Changed'));
  node.mark('children', 'base-changed', 3);
  check('form card field state: new base and draft stay distinct', state() === 'changed'
    && current().value.textContent === '2' && visible('base-changed', 'Now 3'));
  check('form card field state: wrong base is refused', refusesMark('children', 'base-changed', '3')
    && marker('base-changed').includes('Now 3'));
  cardSubmit(node);
  check('form card field state: pending only after send', sent.length === 1 && state() === 'pending' && visible('field-state', 'Pending'));
  node.hold({ key: sent[0].key, wait: 'stalled' });
  check('form card field state: wait is stalled with the retry and cancel exits', state() === 'stalled'
    && visible('field-state', 'No receipt came back') && Boolean(node.shadowRoot.querySelector('[part="retry"]')));
  node.receipt({ id: sent[0].id, ok: false, message: 'The shelf is closed.' });
  check('form card field state: negative receipt keeps the draft and shows its reason', state() === 'refused'
    && visible('field-state', 'The shelf is closed.') && current().value.textContent === '2');
  current().value.click();
  typeIn(current().root.querySelector('input'), '4');
  current().save.click();
  cardSubmit(node);
  node.hold({ key: sent[1].key, wait: 'stalled' });
  node.cancel(sent[1].key);
  check('form card field state: cancel keeps the draft changed', state() === 'changed' && current().value.textContent === '4');
  cardSubmit(node);
  node.receipt({ id: sent[2].id, ok: true });
  check('form card field state: receipt clears the mark and draft', state() === 'base'
    && current().value.textContent === '4' && !marker('base-changed') && !marker('changed'));
  const bad = structuredClone(CARD_FORM);
  bad.sections[1].data.lines[1].data.field.data.state = 'proposed';
  check('form card field state: a fill cannot set a page mark', mount('form-card', bad).dataset.state === 'refused');
  node.remove();
}
{
  // A refused receipt with a field list shows each reason at its field. The list is not in the order of the form.
  const names = ['title', 'due_date', 'shelf'];
  const labels = { title: 'Title', due_date: 'Due date', shelf: 'Shelf' };
  const entry = (name, code, message) => ({ field: name, code, message });
  const shelf = entry('shelf', 'range', 'Shelf codes go from A1 to F9.');
  const due = entry('due_date', 'closed-day', 'The desk is closed on that day');
  const form = () => {
    const node = mount('editable-form', { title: 'Move a book', submit_label: 'Save', fields: names.map((name) => field(name, labels[name], 'A')) });
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    node.action = { tool: 'library.move', label: 'Save', title: 'Move a book', arguments: { book: 'B-1' }, editable: labels };
    const nodes = Object.fromEntries([...node.shadowRoot.querySelectorAll('mu-field')].map((item, index) => [names[index], item]));
    const input = (name) => nodes[name].shadowRoot.querySelector('input');
    return { node, sent, input, state: (name) => nodes[name].dataset.fieldState, marker: (name) => nodes[name].nextElementSibling,
      described: (name) => input(name).getAttribute('aria-description') ?? '', focused: () => names.find((name) => node.shadowRoot.activeElement === nodes[name]),
      change: (name, value) => typeIn(input(name), value), submit: () => node.shadowRoot.querySelector('form').requestSubmit() };
  };
  const card = () => {
    const node = mount('form-card', { title: 'Move a book', submit_label: 'Save', sections: [
      section('Book', names.map((name) => line(field(name, labels[name], 'A'))))] });
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    node.action = { tool: 'library.move', label: 'Save', title: 'Move a book', arguments: { book: 'B-1' }, editable: labels };
    return { node, sent, state: (name) => lineOf(node, name).row.dataset.fieldState,
      marker: (name) => lineOf(node, name).row.querySelector('[part="field-state"]'),
      described: (name) => lineOf(node, name).value.getAttribute('aria-description') ?? '',
      focused: () => names.find((name) => node.shadowRoot.activeElement === lineOf(node, name).value),
      change: (name, value) => {
        lineOf(node, name).value.click();
        typeIn(lineOf(node, name).root.querySelector('input'), value);
        lineOf(node, name).save.click();
      },
      submit: () => cardSubmit(node) };
  };
  for (const [kind, make] of [['editable form', form], ['form card', card]]) {
    const view = make();
    const { node, sent, state } = view;
    const words = (name, text) => visibleFieldMarker(view.marker(name), text) && view.described(name).includes(text);
    const unnamed = (name) => state(name) === 'changed' && !view.described(name).includes('Not done');
    for (const name of names) view.change(name, 'B');
    view.submit();
    const receipt = (more) => node.receipt({ id: sent.at(-1).id, ok: false, message: 'The move was refused.', ...more });
    const pending = () => node.dataset.state === 'pending' && names.every((name) => state(name) === 'pending');
    check(`field refusal, ${kind}: a list with an unknown field, a repeated field, a fixed argument or ok true is refused`,
      !receipt({ fields: [shelf, entry('room', 'range', 'No.')] }) && pending() && !receipt({ fields: [shelf, shelf] }) && pending()
      && !receipt({ fields: [entry('book', 'range', 'No.')] }) && pending() && !receipt({ ok: true, fields: [shelf] }) && pending());
    check(`field refusal, ${kind}: one field shows its reason and its code`, receipt({ fields: [shelf] }) && state('shelf') === 'refused'
      && words('shelf', 'Not done') && words('shelf', 'Shelf codes go from A1 to F9.') && words('shelf', 'Code: range.'),
    view.described('shelf'));
    check(`field refusal, ${kind}: the other fields show no reason`, unnamed('title') && unnamed('due_date'));
    check(`field refusal, ${kind}: the status keeps the message of the receipt`, cardStatus(node) === 'Not done: The move was refused.', cardStatus(node));
    check(`field refusal, ${kind}: the focus goes to the field`, view.focused() === 'shelf', view.focused());
    view.submit();
    check(`field refusal, ${kind}: two fields show their reasons`, receipt({ fields: [shelf, due] }) && state('title') === 'changed'
      && words('due_date', 'The desk is closed on that day. Code: closed-day.') && words('shelf', 'Code: range.'), view.described('due_date'));
    check(`field refusal, ${kind}: the focus goes to the first field in the order of the form`, view.focused() === 'due_date', view.focused());
    view.change('due_date', 'C');
    check(`field refusal, ${kind}: an edit clears only the reason of its field`, unnamed('due_date') && state('shelf') === 'refused');
    view.submit();
    receipt({ fields: [due] });
    check(`field refusal, ${kind}: a later list replaces the earlier reasons`, state('due_date') === 'refused' && unnamed('shelf'));
    view.submit();
    node.shadowRoot.activeElement?.blur();
    receipt();
    check(`field refusal, ${kind}: a receipt with no list marks each sent field and moves no focus`,
      names.every((name) => state(name) === 'refused' && words(name, 'The move was refused.')) && view.focused() === undefined);
    view.submit();
    node.receipt({ id: sent.at(-1).id, ok: true });
    check(`field refusal, ${kind}: a good receipt clears each reason`, names.every((name) => state(name) === 'base' && !view.described(name)));
    node.remove();
  }
  {
    const view = form();
    view.change('shelf', 'B');
    view.change('due_date', 'B');
    view.submit();
    view.change('due_date', 'C');
    view.node.receipt({ id: view.sent[0].id, ok: false, message: 'No.', fields: [due, shelf] });
    check('field refusal, editable form: an edit after the send keeps its own state and the focus goes to the next reason',
      view.state('due_date') === 'changed' && view.state('shelf') === 'refused' && view.focused() === 'shelf', view.focused());
    view.node.remove();
  }
  // The runner reads the accessibility tree after the refusal. The next call removes the element.
  let shown = null;
  window.muRefusedField = (kind) => {
    shown?.remove();
    shown = null;
    if (!kind) return true;
    const view = (kind === 'form' ? form : card)();
    shown = view.node;
    for (const name of names) view.change(name, 'B');
    view.submit();
    return shown.receipt({ id: view.sent[0].id, ok: false, message: 'The move was refused.', fields: [shelf] });
  };
}
{
  // The expected tokens come from "Revision tokens" in catalog/README.md (#355). Only due_date needs an edit type.
  const labels = { due_date: 'Due date', note: 'Note', shelf: 'Shelf' };
  const names = Object.keys(labels);
  const item = (name) => fill('field', { name, label: labels[name], value: 'A', ...(name === 'due_date' ? { typed: true } : {}) });
  const binding = (due, note) => ({ tool: 'library.update_loan', label: 'Save', title: 'Change a loan', arguments: { loan_id: 'L-1' }, editable: labels,
    typed: ['due_date'], editor: { type: 'human', id: 'person-ana' }, ...(due ? { revisions: { due_date: due, note } } : {}) });
  const choose = (root) => root.querySelector('fieldset input[value="judgment"]').click();
  const form = () => {
    const node = mount('editable-form', { title: 'Change a loan', submit_label: 'Save', fields: names.map(item) });
    const root = (name) => node.shadowRoot.querySelectorAll('mu-field')[names.indexOf(name)].shadowRoot;
    return { node, begin: (name, value) => { typeIn(root(name).querySelector('input'), value); if (name === 'due_date' && value !== 'A') choose(root(name)); },
      end: () => {}, submit: () => node.shadowRoot.querySelector('form').requestSubmit() };
  };
  const card = () => {
    const node = mount('form-card', { title: 'Change a loan', submit_label: 'Save', sections: [section('Loan', names.map((name) => line(item(name))))] });
    return { node, begin: (name, value) => {
      if (!lineOf(node, name).save) lineOf(node, name).value.click();
      const { root } = lineOf(node, name);
      typeIn(root.querySelector('input'), value);
      if (name === 'due_date' && value !== 'A') choose(root);
    }, end: (name) => lineOf(node, name).save.click(), submit: () => cardSubmit(node) };
  };
  for (const [kind, make] of [['editable form', form], ['form card', card]]) {
    const { node, begin, end, submit } = make();
    const typedRoot = () => (kind === 'form card' ? lineOf(node, 'due_date').root : node.shadowRoot.querySelectorAll('mu-field')[0].shadowRoot);
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    const shown = () => JSON.stringify([sent.at(-1)?.edits?.map((edit) => edit.base_revision ?? null), sent.at(-1)?.base_revisions ?? null]);
    const change = (name, value) => { begin(name, value); end(name); };
    const done = () => node.receipt({ id: sent.at(-1).id, ok: true });
    node.action = binding('loan-r4', 'note-r1');
    begin('due_date', 'B');
    // A new token after the start of the edit does not change the token of the edit.
    node.action = binding('loan-r5', 'note-r2');
    end('due_date');
    change('note', 'B');
    change('shelf', 'B');
    submit();
    check(`revision, ${kind}: each edit has the token from its start, and a field with no token has none`,
      sent.length === 1 && shown() === '[["loan-r4"],{"note":"note-r2"}]', shown());
    node.noReceipt(sent[0].id);
    node.shadowRoot.querySelector('[part="retry"]').click();
    check(`revision, ${kind}: a retry keeps the key and the tokens`, sent.length === 2 && sent[1].key === sent[0].key && sent[1].id !== sent[0].id
      && shown() === '[["loan-r4"],{"note":"note-r2"}]', shown());
    node.receipt({ id: sent[1].id, ok: false, message: 'The loan changed.' });
    node.action = binding('loan-r6', 'note-r3');
    submit();
    check(`revision, ${kind}: an edit after a refusal keeps its token`, sent.length === 3 && shown() === '[["loan-r4"],{"note":"note-r2"}]', shown());
    done();
    node.action = binding('loan-r7', 'note-r4');
    change('note', 'C');
    submit();
    check(`revision, ${kind}: after a good receipt the next edit has the new token`, sent.length === 4
      && sent[3].base_revisions?.note === 'note-r4' && !(sent[3].edits ?? []).some((edit) => edit.base_revision === 'loan-r4'), shown());
    done();
    node.fill = structuredClone(node.fill);
    begin('note', 'D');
    begin('note', 'A');
    end('note');
    node.action = binding('loan-r8', 'note-r5');
    change('note', 'D');
    submit();
    check(`revision, ${kind}: the old value ends the edit`, sent.length === 5 && shown() === '[[],{"note":"note-r5"}]', shown());
    done();
    // After a good receipt, the received value is the old value of the next edit, also for a field with an edit type.
    node.fill = structuredClone(node.fill);
    node.action = binding('loan-r9', 'note-r6');
    change('due_date', 'B');
    submit();
    done();
    begin('due_date', 'C');
    begin('due_date', 'B');
    end('due_date');
    node.action = binding('loan-r10', 'note-r6');
    change('due_date', 'D');
    submit();
    check(`revision, ${kind}: the received value of a typed field ends the edit`, sent.length === 7 && shown() === '[["loan-r10"],null]', shown());
    done();
    // The received value D is the old value now. A change of a different field does not repeat the edit, and the value of the fill is a change.
    node.action = binding('loan-r11', 'note-r7');
    change('note', 'X');
    submit();
    check(`revision, ${kind}: a typed field with its received value has no edit`, sent.length === 8 && shown() === '[[],{"note":"note-r7"}]', shown());
    done();
    begin('due_date', 'A');
    choose(typedRoot());
    end('due_date');
    submit();
    const [back] = sent.at(-1).edits;
    check(`revision, ${kind}: the value of the fill is an edit after a good receipt`, sent.length === 9 && back?.old_value === 'D' && back.new_value === 'A'
      && back.type === 'judgment' && back.base_revision === 'loan-r11', JSON.stringify(sent.at(-1).edits));
    done();
    node.fill = structuredClone(node.fill);
    node.action = binding();
    change('note', 'E');
    submit();
    check(`revision, ${kind}: a binding with no token gives a request with no new key`, sent.length === 10
      && Object.keys(sent[9]).join() === 'id,key,tool,arguments,edits', Object.keys(sent.at(-1)).join());
    node.remove();
  }
  // A repeated group after a good receipt: the received items are the old value of the next edit.
  const acknowledged = (items) => {
    const members = (title) => [fill('field', { name: 'title', label: 'Title', ...(title === undefined ? {} : { value: title }) })];
    const node = mount('editable-form', { title: 'Order', submit_label: 'Save', fields: [fill('field-group', { name: 'books', label: 'Books', item_label: 'Book', minimum: 0, maximum: 5, typed: true,
      fields: members(), items: [fill('group-item', { id: 'b-1', fields: members('Fern') })] })] });
    node.action = { tool: 'order.save', label: 'Save', title: 'Order', arguments: {}, editable: { books: 'Books' }, typed: ['books'], editor: { type: 'human', id: 'person-ana' },
      groups: { books: { item_label: 'Book', minimum: 0, maximum: 5, fields: { title: 'Title' }, ...(items ? { items } : {}) } } };
    const group = node.shadowRoot.querySelector('mu-field-group');
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    const input = (index) => group.shadowRoot.querySelectorAll('mu-field')[index].shadowRoot.querySelector('input');
    const save = () => { node.shadowRoot.querySelector('form').requestSubmit(); node.receipt({ id: sent.at(-1).id, ok: true }); return sent.at(-1).edits.map(({ op }) => op).join(); };
    group.shadowRoot.querySelector('[part="add"]').click();
    typeIn(input(1), 'Moss');
    const first = save();
    typeIn(input(1), 'Reed');
    if (!items) group.shadowRoot.querySelectorAll('mu-field')[1].shadowRoot.querySelector('input[value="correction"]').click();
    const second = save();
    node.remove();
    return `${first};${second};${sent.length}`;
  };
  check('revision, field group: a received new item is a saved item', acknowledged() === 'add;set;2', acknowledged());
  check('revision, field group: with bound items, a new item stays an addition until the new binding', acknowledged(['b-1']) === 'add;add;2', acknowledged(['b-1']));
  const bad = item('note');
  bad.data.base_revision = 'note-r9';
  check('revision: a fill with a token is refused', mount('editable-form', { title: 'Change a loan', submit_label: 'Save', fields: [bad] }).dataset.state === 'refused'
    && mount('form-card', { title: 'Change a loan', submit_label: 'Save', sections: [section('Loan', [line(bad)])] }).dataset.state === 'refused');
}
{
  // The expected results come from "Updates of a mounted form" in catalog/README.md (#359). Only due_date needs an edit type.
  const labels = { branch: 'Branch', due_date: 'Due date', note: 'Note' };
  const names = Object.keys(labels);
  const start = { branch: 'North', due_date: '2027-03-01', note: 'Quiet' };
  const item = (name) => fill('field', { name, label: labels[name], value: start[name], ...(name === 'due_date' ? { typed: true } : {}) });
  const binding = (more = {}) => ({ tool: 'library.update_loan', label: 'Save', title: 'Change a loan', arguments: { loan_id: 'L-1' }, editable: labels,
    typed: ['due_date'], editor: { type: 'human', id: 'person-ana' }, revisions: { branch: 'r-7', due_date: 'd-7', note: 'n-7' }, ...more });
  const judge = (root) => root.querySelector('fieldset input[value="judgment"]').click();
  const visible = (nodes) => [...nodes].find((node) => !node.hidden && !node.closest('[hidden]')) ?? null;
  const form = () => {
    const node = mount('editable-form', { title: 'Change a loan', submit_label: 'Save', fields: names.map(item) });
    const at = (name) => node.shadowRoot.querySelectorAll('mu-field')[names.indexOf(name)];
    const input = (name) => at(name).shadowRoot.querySelector('input');
    const near = (name, part) => node.shadowRoot.querySelectorAll(`[part="${part}"]`)[names.indexOf(name)];
    return { node, host: at, value: (name) => input(name).value, state: (name) => at(name).dataset.fieldState,
      type: (name, value) => typeIn(input(name), value), judge: (name) => judge(at(name).shadowRoot), end: () => {},
      button: (name, part) => visible(near(name, 'base-choices').querySelectorAll(`[part="${part}"]`)),
      mark: (name) => visible([near(name, 'base-changed')])?.textContent ?? '', focused: (name) => node.shadowRoot.activeElement === at(name),
      submit: () => node.shadowRoot.querySelector('form').requestSubmit(), why: () => node.shadowRoot.querySelector('.field-error').textContent };
  };
  const card = () => {
    const node = mount('form-card', { title: 'Change a loan', submit_label: 'Save', sections: [section('Loan', names.map((name) => line(item(name))))] });
    const at = (name) => lineOf(node, name);
    return { node, host: (name) => at(name).row, value: (name) => (at(name).root?.querySelector('input').value ?? at(name).value.textContent),
      state: (name) => at(name).row.dataset.fieldState,
      type: (name, value) => { if (!at(name).save) at(name).value.click(); typeIn(at(name).root.querySelector('input'), value); },
      judge: (name) => judge(at(name).root), end: (name) => at(name).save.click(),
      button: (name, part) => visible(at(name).row.querySelectorAll(`[part="${part}"]`)),
      mark: (name) => at(name).row.querySelector('[part="base-changed"]')?.textContent ?? '', focused: (name) => node.shadowRoot.activeElement === at(name).value,
      submit: () => cardSubmit(node), why: () => node.shadowRoot.querySelector('[part="note"]').textContent };
  };
  for (const [kind, make] of [['editable form', form], ['form card', card]]) {
    const begin = (more) => {
      const view = make();
      const sent = [];
      view.node.addEventListener('mu-action', (event) => sent.push(event.detail));
      view.node.action = binding(more);
      const change = (name, value) => { view.type(name, value); if (name === 'due_date') view.judge(name); view.end(name); };
      const answer = (ok) => view.node.receipt({ id: sent.at(-1).id, ok, message: ok ? '' : 'The loan changed.' });
      return { ...view, sent, change, answer };
    };
    const told = (name, ok, detail) => check(`update, ${kind}: ${name}`, ok, typeof detail === 'string' ? detail : JSON.stringify(detail));
    const same = (one, two) => JSON.stringify(one) === JSON.stringify(two);
    {
      const view = begin();
      const host = view.host('branch');
      const filled = JSON.stringify(view.node.fill);
      const none = view.node.update({ branch: { value: 'East', revision: 'r-8' } }, 2);
      told('a field with no edit shows the new value', same(none, []) && view.value('branch') === 'East' && view.state('branch') === 'base'
        && view.host('branch') === host && view.value('note') === 'Quiet' && !view.button('branch', 'base-keep'), view.value('branch'));
      told('the fill does not change', JSON.stringify(view.node.fill) === filled);
      const late = [view.node.update({ branch: { value: 'South' } }, 1), view.node.update({ branch: { value: 'South' } }, 2)];
      told('a late or an equal sequence changes nothing and is no error', same(late, [[], []]) && view.value('branch') === 'East', late);
      view.change('branch', 'West');
      view.submit();
      told('the next edit has the new token', view.sent.length === 1 && view.sent[0].base_revisions?.branch === 'r-8' && view.sent[0].arguments.branch === 'West', view.sent[0]);
      view.node.remove();
    }
    {
      const view = begin();
      const bad = [[{ branch: { value: 5 } }, 3], [{ other: { value: 'East' } }, 3], [{ branch: { value: 'East' }, note: { value: 'x'.repeat(5000) } }, 3],
        [{ branch: { value: 'East', revision: '' } }, 3], [{ branch: { value: 'East', kind: 'model' } }, 3], [{ branch: 'East' }, 3], [null, 3], [[], 3],
        [{ branch: { revision: 'r-8' } }, 3], [{ branch: { value: 'East' } }, 0], [{ branch: { value: 'East' } }, 1.5], [{ branch: { value: 'East' } }, '3'], [{ branch: { value: 'East' } }]];
      const counts = bad.map(([values, sequence]) => view.node.update(values, sequence).length);
      told('each bad update gives an error and changes nothing', counts.every((count) => count > 0) && names.every((name) => view.value(name) === start[name]), counts);
      told('a refused update keeps the sequence', same(view.node.update({ branch: { value: 'East' } }, 3), []) && view.value('branch') === 'East', view.value('branch'));
      view.change('branch', 'West');
      view.submit();
      told('an update with no revision gives an edit with no token', view.sent.length === 1 && !('branch' in (view.sent[0].base_revisions ?? {})), view.sent[0]);
      view.node.remove();
    }
    {
      const view = begin();
      view.change('branch', 'West');
      view.node.update({ branch: { value: 'East', revision: 'r-8' } }, 1);
      told('an edit keeps its text and shows the new value with two choices', view.value('branch') === 'West' && view.state('branch') === 'changed'
        && view.mark('branch').includes('Base changed') && view.mark('branch').includes('Now East')
        && view.button('branch', 'base-keep')?.textContent === 'Keep my choice' && view.button('branch', 'base-use')?.textContent === 'Use East', view.mark('branch'));
      told('the choices are announced', view.node.shadowRoot.querySelector('.field-announcement').textContent.includes('Now East'));
      view.submit();
      told('the form can go out with no choice and has the starting token', view.sent.length === 1 && view.sent[0].base_revisions.branch === 'r-7'
        && view.state('branch') === 'pending' && !view.button('branch', 'base-keep'), view.sent[0]);
      view.answer(false);
      told('the choices show again after a refusal', view.state('branch') === 'refused' && Boolean(view.button('branch', 'base-keep')), view.state('branch'));
      view.button('branch', 'base-keep').click();
      told('Keep my choice keeps the text and removes the mark', view.value('branch') === 'West' && view.state('branch') === 'changed' && view.mark('branch') === ''
        && !view.button('branch', 'base-keep') && view.focused('branch') && view.sent.length === 1, view.state('branch'));
      view.submit();
      told('the kept edit has the new token', view.sent.length === 2 && view.sent[1].base_revisions.branch === 'r-8' && view.sent[1].arguments.branch === 'West', view.sent[1]);
      view.node.remove();
    }
    {
      const view = begin();
      view.change('branch', 'West');
      view.node.update({ branch: { value: 'East', revision: 'r-8' } }, 1);
      view.button('branch', 'base-use').click();
      told('Use removes the edit', view.value('branch') === 'East' && view.state('branch') === 'base' && view.mark('branch') === '' && view.focused('branch')
        && view.sent.length === 0, view.value('branch'));
      view.change('branch', 'South');
      view.submit();
      told('an edit after Use has the new token', view.sent.at(-1)?.base_revisions.branch === 'r-8', view.sent.at(-1));
      view.node.remove();
    }
    {
      const view = begin();
      view.change('due_date', '2027-03-15');
      view.node.update({ due_date: { value: '2027-03-08', revision: 'd-8' } }, 12);
      view.button('due_date', 'base-keep').click();
      view.submit();
      const [edit] = view.sent[0]?.edits ?? [];
      told('a kept typed edit has the new old value, its type and the new token', edit?.old_value === '2027-03-08' && edit.new_value === '2027-03-15'
        && edit.type === 'judgment' && edit.base_revision === 'd-8', view.sent[0]);
      view.node.remove();
    }
    {
      const view = begin();
      view.change('branch', 'West');
      view.node.update({ branch: { value: 'East', revision: 'r-8' } }, 1);
      view.node.update({ branch: { value: 'North', revision: 'r-9' } }, 2);
      told('the starting value again removes the choices', view.state('branch') === 'changed' && view.mark('branch') === '' && !view.button('branch', 'base-keep'));
      view.submit();
      told('the edit then has the token of the value that the person saw', view.sent[0].base_revisions.branch === 'r-9', view.sent[0]);
      view.node.remove();
    }
    {
      const view = begin();
      view.change('branch', 'West');
      view.node.update({ branch: { value: 'West', revision: 'r-8' } }, 1);
      told('a new value that is equal to the text ends the edit', view.state('branch') === 'base' && view.value('branch') === 'West' && view.mark('branch') === '', view.state('branch'));
      view.change('branch', 'South');
      view.node.update({ branch: { value: 'East', revision: 'r-9' } }, 2);
      view.change('branch', 'East');
      told('a text that becomes equal to the new value ends the edit', view.state('branch') === 'base' && view.value('branch') === 'East' && view.mark('branch') === ''
        && !view.button('branch', 'base-keep'), view.state('branch'));
      view.node.remove();
    }
    {
      const view = begin();
      view.change('branch', 'West');
      view.node.update({ branch: { value: 'East', revision: 'r-8' } }, 1);
      view.change('branch', 'North');
      view.submit();
      told('the old value again needs a choice', view.sent.length === 0 && view.why() === 'The base value changed. Select the value to keep first.'
        && view.node.shadowRoot.activeElement === view.button('branch', 'base-keep'), view.why());
      view.button('branch', 'base-keep').click();
      view.submit();
      told('the old value goes out after the choice', view.sent.length === 1 && view.sent[0].arguments.branch === 'North' && view.sent[0].base_revisions.branch === 'r-8', view.sent[0]);
      view.node.remove();
    }
    {
      const view = begin();
      view.change('branch', 'West');
      view.submit();
      view.node.update({ branch: { value: 'South', revision: 'r-8' } }, 1);
      view.node.update({ branch: { value: 'East', revision: 'r-9' } }, 2);
      told('a pending field holds the update', view.state('branch') === 'pending' && view.value('branch') === 'West' && view.mark('branch') === '', view.state('branch'));
      view.answer(false);
      told('a refused receipt gives the newest held value', view.value('branch') === 'West' && view.mark('branch').includes('Now East'), view.mark('branch'));
      view.button('branch', 'base-keep').click();
      view.submit();
      view.node.update({ branch: { value: 'South', revision: 'r-10' } }, 3);
      view.answer(true);
      told('after a good receipt a different held value shows as not current', view.value('branch') === 'South' && view.state('branch') === 'stale', view.state('branch'));
      view.node.update({ branch: { value: 'West', revision: 'r-11' } }, 4);
      told('the next update removes that mark', view.value('branch') === 'West' && view.state('branch') === 'base', view.state('branch'));
      view.change('branch', 'East');
      view.submit();
      view.node.update({ branch: { value: 'East', revision: 'r-12' } }, 5);
      view.answer(true);
      told('a held value that is the sent value shows as current', view.value('branch') === 'East' && view.state('branch') === 'base', view.state('branch'));
      view.change('branch', 'South');
      view.submit();
      view.node.update({ branch: { value: 'North', revision: 'r-13' } }, 6);
      view.node.noReceipt(view.sent.at(-1).id);
      view.node.cancel(view.sent.at(-1).key);
      told('a cancel gives the held value', view.value('branch') === 'South' && view.mark('branch').includes('Now North'), view.mark('branch'));
      view.node.remove();
    }
    {
      // The value of a good receipt is the value below the next edit, also for a field with an edit type.
      const view = begin();
      view.change('due_date', '2027-03-08');
      view.submit();
      view.answer(true);
      view.change('due_date', '2027-03-15');
      view.node.update({ due_date: { value: '2027-03-08', revision: 'd-9' } }, 1);
      told('an update with the received value gives its token to the edit and no choice', view.value('due_date') === '2027-03-15' && !view.button('due_date', 'base-keep'));
      view.submit();
      const [edit] = view.sent[1]?.edits ?? [];
      told('that typed edit has the received value as its old value', edit?.old_value === '2027-03-08' && edit.new_value === '2027-03-15' && edit.base_revision === 'd-9', view.sent[1]);
      view.node.remove();
    }
    {
      const view = begin({ confirm: { message: 'Save the loan?', label: 'Save now' } });
      view.change('branch', 'West');
      view.submit();
      const asked = view.node.dataset.state;
      view.node.update({ note: { value: 'Quiet' } }, 1);
      const kept = view.node.dataset.state;
      view.node.update({ note: { value: 'Loud' } }, 2);
      told('a changed field closes the confirm step', asked === 'confirm' && kept === 'confirm' && view.node.dataset.state === 'default' && view.sent.length === 0,
        [asked, kept, view.node.dataset.state]);
      view.node.remove();
    }
    {
      const view = begin();
      view.node.update({ branch: { value: 'East', revision: 'r-8' } }, 5);
      view.node.action = binding({ revisions: { branch: 'r-9' } });
      told('a new binding keeps the new value', view.value('branch') === 'East', view.value('branch'));
      view.change('branch', 'West');
      view.submit();
      told('a new binding gives the newest token', view.sent[0].base_revisions.branch === 'r-9', view.sent[0]);
      view.node.noReceipt(view.sent[0].id);
      view.node.cancel(view.sent[0].key);
      view.node.fill = structuredClone(view.node.fill);
      view.node.update({ branch: { value: 'South' } }, 5);
      told('a new fill shows its values and keeps the sequence', view.value('branch') === 'North' && view.state('branch') === 'base', view.value('branch'));
      view.node.mark('branch', 'stale');
      view.node.update({ branch: { value: 'North' } }, 6);
      told('an update removes a page mark', view.state('branch') === 'base', view.state('branch'));
      view.node.remove();
    }
  }
  {
    // The focus and an open editor stay (rule 8).
    const view = form();
    view.node.action = binding();
    const input = () => view.host('branch').shadowRoot.activeElement;
    view.host('branch').focus();
    input().setSelectionRange(2, 2);
    view.node.update({ branch: { value: 'Northeast' } }, 1);
    check('update, editable form: the focus and the caret stay', view.node.shadowRoot.activeElement === view.host('branch') && input()?.value === 'Northeast'
      && input().selectionStart === 2 && input().selectionEnd === 2, input()?.selectionStart);
    view.node.update({ branch: { value: 'North' } }, 2);
    input().setSelectionRange(5, 5);
    view.node.update({ branch: { value: 'Northeast' } }, 3);
    check('update, editable form: a caret at the end selects nothing', input().value === 'Northeast' && input().selectionStart === 5 && input().selectionEnd === 5,
      `${input().selectionStart} ${input().selectionEnd}`);
    typeIn(input(), 'West');
    const typed = input();
    view.node.update({ branch: { value: 'East' } }, 4);
    check('update, editable form: a typed text keeps its input', input() === typed && typed.value === 'West');
    view.node.remove();
    const lines = card();
    lines.node.action = binding();
    lineOf(lines.node, 'branch').value.click();
    const { editor } = lineOf(lines.node, 'branch');
    lines.node.update({ branch: { value: 'East', revision: 'r-8' } }, 1);
    check('update, form card: an open editor with no edit shows the new value and keeps the focus', lineOf(lines.node, 'branch').editor === editor
      && lines.value('branch') === 'East' && lineOf(lines.node, 'branch').root.activeElement?.localName === 'input', lines.value('branch'));
    lines.type('branch', 'West');
    lines.node.update({ branch: { value: 'South', revision: 'r-9' } }, 2);
    check('update, form card: an open editor with a text shows the choices', lineOf(lines.node, 'branch').editor === editor && lines.value('branch') === 'West'
      && lines.mark('branch').includes('Now South') && Boolean(lines.button('branch', 'base-use')));
    lineOf(lines.node, 'branch').cancel.click();
    check('update, form card: Cancel shows the new value', lines.value('branch') === 'South' && lines.state('branch') === 'base' && lines.mark('branch') === '', lines.value('branch'));
    // The person types, gets a choice, and then types the base value again. The newest value of the page is the one that stays.
    lineOf(lines.node, 'branch').value.click();
    lines.type('branch', 'West');
    lines.node.update({ branch: { value: 'East', revision: 'r-10' } }, 3);
    lines.type('branch', 'South');
    lines.node.update({ branch: { value: 'North', revision: 'r-11' } }, 4);
    check('update, form card: an editor with its base value again takes the newest value and shows no choices', lines.value('branch') === 'North'
      && lines.mark('branch') === '' && !lines.button('branch', 'base-use')?.checkVisibility(), `${lines.value('branch')} ${lines.mark('branch')}`);
    lineOf(lines.node, 'branch').cancel.click();
    check('update, form card: the editor closes with the newest value, not with an older one', lines.value('branch') === 'North', lines.value('branch'));
    lines.node.remove();
  }
  {
    // A read-only line and a disabled field take a value and no token. The rule of the bound values applies.
    const data = { title: 'Fee', submit_label: 'Save', sections: [section('Fee', [line(fill('field', { name: 'note', label: 'Note' })),
      line(fill('number-field', { name: 'total', label: 'Total', value: 4 }), { read_only: true }),
      line(fill('number-field', { name: 'days', label: 'Days', value: 2 }), { read_only: true })])] };
    const node = mount('form-card', data);
    node.action = { tool: 'fee.save', label: 'Save', title: 'Fee', arguments: { days: 2 }, editable: { note: 'Note' } };
    const errors = [node.update({ total: { value: 5, revision: 't-1' } }, 1), node.update({ days: { value: 3 } }, 1)];
    check('update, form card: a read-only line takes no token and keeps a bound value', errors.every((list) => list.length === 1), JSON.stringify(errors));
    check('update, form card: a read-only line shows its new value', node.update({ total: { value: 5 } }, 1).length === 0 && lineOf(node, 'total').value.textContent === '5',
      lineOf(node, 'total').value?.textContent);
    node.remove();
  }
  {
    // A repeated group with the edits of the person: a changed item, an added item and an item that the page removed.
    const members = (title, copies) => [fill('field', { name: 'title', label: 'Title', ...(title === undefined ? {} : { value: title }) }),
      fill('number-field', { name: 'copies', label: 'Copies', ...(copies === undefined ? {} : { value: copies }) })];
    const books = (...items) => ({ kind: 'group', items: items.map(([id, title, copies]) => ({ id, fields: { title, copies } })) });
    const node = mount('editable-form', { title: 'Order', submit_label: 'Save', fields: [fill('field-group', { name: 'books', label: 'Books', item_label: 'Book', minimum: 0, maximum: 5, typed: true,
      fields: members(), items: [fill('group-item', { id: 'b-1', fields: members('Fern', 1) }), fill('group-item', { id: 'b-2', fields: members('Moss', 2) })] })] });
    node.action = { tool: 'order.save', label: 'Save', title: 'Order', arguments: {}, editable: { books: 'Books' }, typed: ['books'], editor: { type: 'human', id: 'person-ana' },
      groups: { books: { item_label: 'Book', minimum: 0, maximum: 5, fields: { title: 'Title', copies: 'Copies' } } }, revisions: { books: 'g-1' } };
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    const group = () => node.shadowRoot.querySelector('mu-field-group');
    const member = (id, tag) => group().shadowRoot.querySelector(`[data-item="${id}"] ${tag}`);
    member('b-2', 'mu-field').focus();
    node.update({ books: { value: books(['b-3', 'Ivy', 1], ['b-1', 'Fern', 1], ['b-2', 'Moss', 2]), revision: 'g-2' } }, 1);
    check('update, field group: the focus stays in its item', group().shadowRoot.activeElement === member('b-2', 'mu-field')
      && group().shadowRoot.querySelectorAll('[data-item]').length === 3, group().shadowRoot.activeElement?.closest('[data-item]')?.dataset.item);
    typeIn(member('b-1', 'mu-number-field').shadowRoot.querySelector('input'), '4');
    member('b-1', 'mu-number-field').shadowRoot.querySelector('input[value="correction"]').click();
    node.update({ books: { value: books(['b-1', 'Fern', 2], ['b-3', 'Ivy', 1], ['b-4', 'Reed', 1]), revision: 'g-3' } }, 2);
    const text = [...node.shadowRoot.querySelectorAll('[part="base-changed"]')].map((each) => each.textContent).join();
    check('update, field group: an edit shows the new group and keeps its text', text.includes('Reed') && member('b-1', 'mu-number-field').value === 4
      && node.shadowRoot.querySelector('[part="base-use"]').textContent === 'Use the new value', text);
    node.shadowRoot.querySelector('[part="base-keep"]').click();
    node.shadowRoot.querySelector('form').requestSubmit();
    const edits = (sent[0]?.edits ?? []).map(({ item: id, op, member: name, old_value: old, base_revision: token }) => [id, op, name ?? null, old?.title ?? old ?? null, token]);
    check('update, field group: the kept group gives its differences from the new value', JSON.stringify(edits.sort()) === JSON.stringify([
      ['b-1', 'set', 'copies', 2, 'g-3'], ['b-2', 'add', null, null, 'g-3'], ['b-4', 'remove', null, 'Reed', 'g-3']]), JSON.stringify([edits, node.shadowRoot.querySelector('.field-error').textContent]));
    node.remove();
  }
  {
    // The binding gives the IDs of the saved items, so an update with a different ID changes nothing (rule 2).
    const items = (...ids) => ids.map((id) => fill('group-item', { id, fields: [fill('field', { name: 'title', label: 'Title', value: 'Fern' })] }));
    const node = mount('editable-form', { title: 'Order', submit_label: 'Save', fields: [fill('field-group', { name: 'books', label: 'Books', item_label: 'Book', minimum: 0, maximum: 5,
      fields: [fill('field', { name: 'title', label: 'Title' })], items: items('b-1') })] });
    const action = (bound) => ({ tool: 'order.save', label: 'Save', title: 'Order', arguments: {}, editable: { books: 'Books' },
      groups: { books: { item_label: 'Book', minimum: 0, maximum: 5, fields: { title: 'Title' }, items: bound } } });
    node.action = action(['b-1']);
    const books = (...ids) => ({ books: { value: { kind: 'group', items: ids.map((id) => ({ id, fields: { title: 'Moss' } })) } } });
    const ids = () => [...node.shadowRoot.querySelector('mu-field-group').shadowRoot.querySelectorAll('[data-item]')].map((each) => each.dataset.item).join();
    const refused = node.update(books('b-1', 'b-2'), 1);
    check('update, field group: an item with no bound ID refuses the update', refused.join() === 'books: the item b-2 is not an item of the application' && ids() === 'b-1', `${refused} ${ids()}`);
    node.action = action(['b-1', 'b-2']);
    check('update, field group: a bound item is valid with the same sequence', node.update(books('b-1', 'b-2'), 1).length === 0 && ids() === 'b-1,b-2', ids());
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    node.shadowRoot.querySelector('form').requestSubmit();
    check('update, field group: the new items go in the request', sent[0]?.arguments.books.items.length === 2, JSON.stringify(sent));
    node.remove();
  }
  {
    // The control normalizes CRLF, so the new value is no edit.
    const node = mount('editable-form', { title: 'Note', submit_label: 'Save', fields: [fill('long-text-field', { name: 'note', label: 'Note', value: 'One' })] });
    node.action = { tool: 'note.save', label: 'Save', title: 'Note', arguments: {}, editable: { note: 'Note' } };
    node.update({ note: { value: 'One\r\nTwo' } }, 1);
    check('update, editable form: a text that the control changes is no edit', node.shadowRoot.querySelector('mu-long-text-field').dataset.fieldState === 'base');
    node.update({ note: { value: '' } }, 2);
    check('update, editable form: an empty text removes the value', node.values().note === '' && node.shadowRoot.querySelector('mu-long-text-field').dataset.fieldState === 'base');
    node.remove();
  }
  {
    // One question with a saved answer.
    const node = mount('editable-form', { title: 'Loan', submit_label: 'Save', question: true,
      fields: [fill('choice-field', { name: 'branch', label: 'Branch', choices: ['North', 'East', 'West'], value: 'North' })] });
    node.action = { tool: 'loan.save', label: 'Save', title: 'Loan', arguments: {}, editable: { branch: 'Branch' }, saved: true };
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    const part = (name) => node.shadowRoot.querySelector(`[part="${name}"]`);
    node.update({ branch: { value: 'East' } }, 1);
    check('update, question: the line shows the new saved answer', !part('answer').hidden && part('answer').textContent.includes('East'), part('answer').textContent);
    part('change').click();
    node.shadowRoot.querySelector('mu-choice-field').shadowRoot.querySelector('input[value="West"], select')?.focus();
    const control = node.shadowRoot.querySelector('mu-choice-field').shadowRoot;
    const radio = [...control.querySelectorAll('input')].find((each) => each.value === 'West');
    radio.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
    node.update({ branch: { value: 'North' } }, 2);
    check('update, question: an answer that is not sent keeps its text and shows the choices', node.values().branch === 'West' && !part('base-choices').hidden
      && part('base-use').textContent === 'Use North' && sent.length === 0, part('base-changed').textContent);
    part('base-use').click();
    check('update, question: Use shows the saved line', !part('answer').hidden && part('answer').textContent.includes('North') && part('base-choices').hidden, part('answer').textContent);
    node.remove();
  }
}
{
  // The expected results come from "The update of a bound value" in docs/contracts/tree.md (#359).
  const { mount: mountBound, surface } = await import('../../src/kit.js');
  const actor = { type: 'agent', id: 'desk-helper' };
  const due = (value, more = {}) => ({ value, label: 'Amount due', meaning: 'amount-due', unit: 'EUR', subject: 'loan L-1', ...more });
  const fee = (value) => ({ value, label: 'Fee before waiver', meaning: 'fee-before-waiver' });
  const bound = { 'fact.value': ['amount-due'] };
  const data = (title, name) => ({ title, collapsible: true, facts: [fill('fact', { value: { bind: name } })] });
  const host = document.createElement('div');
  host.innerHTML = '<section data-mu-region="balance"></section><section data-mu-region="fees"></section>';
  document.body.append(host);
  const place = surface(host, { regions: [{ name: 'balance', allow: ['card', 'card-grid'], max: 3, bound }, { name: 'fees', allow: ['card'], max: 1, bound: { 'fact.value': ['fee-before-waiver'] } }],
    values: { due: due('80.00'), other: due('5.00', { subject: 'loan L-2' }), fee: fee('120.00') }, actor });
  const arranged = [place.arrange({ arrange: 'balance', items: [fill('card', data('Loan L-1', 'due')), fill('card', data('Loan L-2', 'other')),
    fill('card-grid', { label: 'Loans', cards: [fill('card', data('Loan L-1 again', 'due'))] })] }),
  place.arrange({ arrange: 'fees', items: [fill('card', data('Fee', 'fee'))] })];
  const shown = () => [...host.querySelectorAll('mu-card')].concat([...host.querySelector('mu-card-grid').shadowRoot.querySelectorAll('mu-card')])
    .map((each) => each.shadowRoot.querySelector('[part="bound"] > span').textContent).join();
  const first = host.querySelector('mu-card');
  const inner = host.querySelector('mu-card-grid').shadowRoot.querySelector('mu-card');
  check('bound update: the start', arranged.flat().length === 0 && shown() === '80.00,5.00,120.00,80.00', JSON.stringify([arranged, shown()]));
  first.collapsed = true;
  inner.collapsed = true;
  first.shadowRoot.querySelector('[part="toggle"]').focus();
  const good = place.updateValues({ due: due('60.00') }, 2);
  check('bound update: each field of the binding shows the new value', good.length === 0 && shown() === '60.00,5.00,120.00,60.00', JSON.stringify([good, shown()]));
  check('bound update: the elements, the focus and the collapsed state stay', host.querySelector('mu-card') === first && first.collapsed && inner.collapsed
    && host.querySelector('mu-card-grid').shadowRoot.querySelector('mu-card') === inner && first.shadowRoot.activeElement?.getAttribute('part') === 'toggle');
  check('bound update: a late sequence changes nothing', place.updateValues({ due: due('1.00') }, 1).length === 0 && shown() === '60.00,5.00,120.00,60.00');
  const wrong = [place.updateValues({ due: due('1.00', { meaning: 'fee-before-waiver' }) }, 3), place.updateValues({ fee: fee('1.00'), due: fee('1.00') }, 3),
    place.updateValues({ next: due('1.00') }, 3), place.updateValues({ due: { value: '1.00' } }, 3), place.updateValues({ due: due('1.00') }, 0), place.updateValues(null, 3)];
  check('bound update: a wrong meaning, name, binding or sequence refuses the full update', wrong.every((list) => list.length > 0) && shown() === '60.00,5.00,120.00,60.00', JSON.stringify(wrong));
  const kept = place.updateValues({ fee: fee('90.00') }, 3);
  check('bound update: a refused update keeps the sequence', kept.length === 0 && shown() === '60.00,5.00,90.00,60.00', JSON.stringify([kept, shown()]));
  const second = place.updateValues({ due: due('55.00') }, 4);
  check('bound update: a second update of the same binding reaches each card', second.length === 0 && shown() === '55.00,5.00,90.00,55.00', JSON.stringify([second, shown()]));
  place.updateValues({ due: due('60.00') }, 5);
  const later = place.arrange({ arrange: 'balance', items: [fill('card', data('Loan L-1', 'due')), fill('card', data('New', 'due')), fill('card-grid', { label: 'Loans', cards: [fill('card', data('Loan L-1 again', 'due'))] })] });
  check('bound update: a later fill uses the new values', later.length === 0 && shown() === '60.00,60.00,90.00,60.00' && host.querySelector('mu-card') === first, shown());
  surface(host, { regions: [{ name: 'balance', allow: ['card'], max: 1 }], actor });
  check('bound update: an older surface is refused', place.updateValues({ due: due('1.00') }, 6).length === 1 && shown() === '60.00,60.00,90.00,60.00');
  host.remove();
  const single = mountBound('card', data('Loan L-1', 'due'), { values: { due: due('80.00') }, bound, actor, parent: document.body });
  const text = () => single.shadowRoot.querySelector('[part="bound"] > span').textContent;
  check('bound update: a mounted element shows the new value', single.updateValues({ due: due('70.00') }, 1).length === 0 && text() === '70.00'
    && single.updateValues({ due: fee('1.00') }, 2).length > 0 && text() === '70.00', text());
  check('bound update: an element with no bound values has no such call', mountBound('card', { title: 'Plain' }, { actor }).updateValues === undefined);
  const cards = mountBound('card-grid', { label: 'Loans', cards: [fill('card', data('Loan L-1', 'due'))] }, { values: { due: due('80.00') }, bound, actor, parent: document.body });
  const amounts = ['70.00', '60.00', '50.00'].map((value, index) => {
    cards.updateValues({ due: due(value) }, index + 1);
    return cards.shadowRoot.querySelector('mu-card').shadowRoot.querySelector('[part="bound"] > span').textContent;
  });
  check('bound update: a mounted card grid shows each later update', amounts.join() === '70.00,60.00,50.00', amounts.join());
  cards.remove();
  single.remove();
}
{
  // With no change, a submit sends no action, and the card tells why.
  const { node, sent } = formCard();
  cardSubmit(node);
  check('form card: a submit with no change sends no action', sent.length === 0
    && node.shadowRoot.querySelector('[part="note"]')?.textContent === 'No changes to send.', node.shadowRoot.textContent.slice(-120));
}
{
  // The application gives the title, the editable names, their labels and the typed names. The card refuses a fill that does not agree.
  const refused = (name, data, expected, binding = CARD_BINDING) => {
    const { node } = formCard(binding, data);
    check(`form card: refuses ${name}`, node.dataset.state === 'refused' && refusedText(node).includes(expected), refusedText(node));
  };
  const lines = (index, change) => CARD_FORM.sections.map((item, at) => (at === 1 ? section(item.data.title,
    item.data.lines.map((entry, place) => (place === index ? change(entry) : entry))) : item));
  const withField = (entry, data) => line(fill(entry.data.field.component, { ...entry.data.field.data, ...data }), { ...entry.data, field: undefined });
  refused('a different title', { ...CARD_FORM, title: 'Other form' }, 'data.title: the title is not the title of the application');
  refused('a different submit label', { ...CARD_FORM, submit_label: 'Send' }, 'data.submit_label: the label is not the label of the application');
  refused('a field that the application does not accept', { ...CARD_FORM, sections: lines(1, (entry) => withField(entry, { name: 'pets', label: 'Pets' })) },
    'data.sections: the application does not accept the field pets');
  refused('a field with a different label', { ...CARD_FORM, sections: lines(1, (entry) => withField(entry, { label: 'Kids' })) },
    'data.sections: the label of the field children is not the label of the application');
  refused('a typed flag that does not agree', { ...CARD_FORM, sections: lines(1, (entry) => withField(entry, { typed: true })) },
    'data.sections: the edit type of the field children is not the rule of the application');
  refused('a read-only field with an edit type', { ...CARD_FORM, sections: lines(2, (entry) => withField(entry, { typed: true })) },
    'data.sections: the read-only field household cannot have an edit type');
  refused('a disabled field', { ...CARD_FORM, sections: lines(1, (entry) => withField(entry, { disabled: true })) },
    'data.sections[1].data.lines[1].data.field.data.disabled: a form card uses read_only');
  refused('a value outside the range of its field', { ...CARD_FORM, sections: lines(0, (entry) => withField(entry, { value: 12 })) },
    'data.sections[1].data.lines[0].data.field.data.value: the number is outside the range');
  refused('two fields with one name', { ...CARD_FORM, sections: lines(1, (entry) => withField(entry, { name: 'adults', label: 'Adults' })) },
    'data.sections: the field names must be unique');
  const readOnly = { ...CARD_FORM, submit_label: 'Send changes', sections: [section('Household', [CARD_FORM.sections[1].data.lines[2]])] };
  refused('a card with no field that a person can edit', readOnly, 'data.sections: the card needs at least one field that a person can edit');
  // A read-only line with the name of a bound argument shows the value that the request sends, or the card refuses it.
  const bound = (value) => ({ ...CARD_FORM, sections: [...CARD_FORM.sections,
    section('Record', [line(field('form_id', 'Form', value), { read_only: true })])] });
  refused('a read-only field that shows a value other than its bound argument', bound('F-9999'),
    'data.sections: the read-only field form_id does not show the bound value');
  const agreed = formCard(CARD_BINDING, bound('F-0001')).node;
  check('form card: accepts a read-only field that shows its bound argument', agreed.dataset.state === 'default', refusedText(agreed));
  const moved = agreed.computed({ form_id: 'F-9999' });
  check('form card: refuses a computed value other than the bound argument', moved[0] === 'form_id: the value is not the bound value'
    && lineOf(agreed, 'form_id').row?.textContent.includes('F-0001'), JSON.stringify(moved));
  // A bind checks the values that the card shows now. A computed value from before the bind can conflict with the bound value.
  const early = mount('form-card', bound('F-0001'));
  const earlyErrors = early.computed({ form_id: 'F-9999' });
  early.action = CARD_BINDING;
  check('form card: refuses a computed value from before the bind that is not the bound value', earlyErrors.length === 0
    && early.dataset.state === 'refused' && refusedText(early).includes('data.sections: the read-only field form_id does not show the bound value'),
    refusedText(early));
  const rebound = formCard(CARD_BINDING, bound('F-0001')).node;
  rebound.action = null;
  const unboundErrors = rebound.computed({ form_id: 'F-9999' });
  rebound.action = CARD_BINDING;
  check('form card: refuses a computed value from an unbound card after the next bind', unboundErrors.length === 0
    && rebound.dataset.state === 'refused' && refusedText(rebound).includes('data.sections: the read-only field form_id does not show the bound value'),
    refusedText(rebound));
  const kept = mount('form-card', bound('F-0001'));
  kept.computed({ form_id: 'F-0001' });
  kept.action = CARD_BINDING;
  check('form card: accepts a computed value from before the bind that is the bound value', kept.dataset.state === 'default', refusedText(kept));

  // The rule of the bound values in many orders of the operations. After each step, a card that is not refused and
  // has a bound form_id shows that value. A submit sends no action while the rule does not hold.
  const OPERATIONS = {
    'fill F-0001': (node) => { node.fill = outer('form-card', bound('F-0001')); },
    'fill F-9999': (node) => { node.fill = outer('form-card', bound('F-9999')); },
    'same fill': (node) => { node.fill = node.fill; },
    'computed F-0001': (node) => { node.computed({ form_id: 'F-0001' }); },
    'computed F-9999': (node) => { node.computed({ form_id: 'F-9999' }); },
    bind: (node) => { node.action = CARD_BINDING; },
    unbind: (node) => { node.action = null; },
    'same actor': (node) => { node.actor = AUTHOR; },
  };
  const names = Object.keys(OPERATIONS);
  const shownValue = (node) => lineOf(node, 'form_id').row?.querySelector('[part="value"]')?.textContent;
  // A fixed seed gives the same orders in each run.
  let seed = 7;
  const next = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed; };
  const orders = names.flatMap((first) => names.flatMap((second) => names.map((third) => [first, second, third])));
  for (let count = 0; count < 300; count += 1) orders.push(Array.from({ length: 7 }, () => names[next() % names.length]));
  const broken = [];
  let submits = 0;
  for (const order of orders) {
    const node = mount('form-card', bound('F-9999'));
    const sent = [];
    node.addEventListener('mu-action', (event) => sent.push(event.detail));
    for (const [step, operation] of order.entries()) {
      try { OPERATIONS[operation](node); } catch (error) { broken.push(`${order.slice(0, step + 1).join(', ')}: ${error.message}`); break; }
      const boundValue = node.action.arguments?.form_id;
      if (node.dataset.state !== 'refused' && boundValue !== undefined && shownValue(node) !== boundValue) {
        broken.push(`${order.slice(0, step + 1).join(', ')}: shows ${shownValue(node)}, sends ${boundValue}`);
        break;
      }
    }
    if (node.dataset.state !== 'refused' && node.action.arguments?.form_id !== undefined) {
      lineOf(node, 'member_name').value?.click();
      const name = lineOf(node, 'member_name');
      const input = name.root?.querySelector('input');
      if (input) {
        typeIn(input, 'Robin Vale Junior');
        name.save.click();
        cardSubmit(node);
        const request = sent.at(-1);
        if (request) submits += 1;
        if (request && request.arguments.form_id !== shownValue(node) && node.dataset.state !== 'refused') {
          broken.push(`${order.join(', ')}, submit: shows ${shownValue(node)}, sends ${request.arguments.form_id}`);
        }
      }
    }
    node.remove();
  }
  check(`form card: each read-only bound line shows the bound value in ${orders.length} orders of the operations`,
    broken.length === 0 && submits > 0, `${submits} submits. ${broken.slice(0, 5).join(' | ')}`);
}
{
  // A long card: 2 sections of 30 editable fields. The binding of the application gives each of the 60 names.
  const names = Array.from({ length: 60 }, (_, index) => `item_${index}`);
  const long = { ...CARD_FORM, sections: [0, 1].map((part) => section(`Part ${part + 1}`,
    names.slice(part * 30, part * 30 + 30).map((name) => line(field(name, `Item ${name.slice(5)}`, 'Yes'))))) };
  const { node } = formCard({ ...CARD_BINDING, editable: Object.fromEntries(names.map((name) => [name, `Item ${name.slice(5)}`])), typed: [] }, long);
  check('form card: a card with more than 50 editable fields accepts the binding of each field', node.dataset.state === 'default'
    && node.shadowRoot.querySelectorAll('[part="line"]').length === 60, refusedText(node));
}
{
  // Markup in the value of a field shows as text in the editor too, and makes no element.
  const marked = mount('form-card', { title: 'Membership form', submit_label: 'Send changes', sections: [section('Member', [
    line(fill('field', { name: 'note', label: MARKUP.slice(0, 80), value: MARKUP.slice(0, 200), hint: MARKUP })),
    line(fill('choice-field', { name: 'plan', label: 'Plan', value: MARKUP.slice(0, 80), choices: ['Basic', MARKUP.slice(0, 80)] }))])] });
  lineOf(marked, 'note').value.click();
  lineOf(marked, 'plan').value.click();
  const editorInput = lineOf(marked, 'note').root?.querySelector('input');
  check('form card: markup in the editor shows as text', editorInput?.value === MARKUP.slice(0, 200)
    && deepQuery(marked, 'img, script').length === 0 && deepText(marked).includes(MARKUP.slice(0, 80)), deepText(marked).slice(0, 200));
}

// A new fill after done has new values. The old receipt does not confirm them.
const refill = mount('editable-form', FORM);
const refillSubmits = [];
refill.addEventListener('mu-action', (event) => refillSubmits.push(event.detail));
refill.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
refill.shadowRoot.querySelector('form').requestSubmit();
refill.receipt({ id: refillSubmits[0]?.id, ok: true });
refill.fill = outer('editable-form', { ...FORM, fields: [field('shelf', 'Shelf code', 'C-2'), field('branch', 'Branch', 'North')] });
refill.shadowRoot.querySelector('form').requestSubmit();
check('editable-form: a new fill after done lets the form save again', refillSubmits.length === 2
  && refillSubmits[1].arguments.shelf === 'C-2', `${refill.dataset.state} ${JSON.stringify(refillSubmits)}`);

const formStyle = getComputedStyle(pinned.shadowRoot.querySelector('form'));
check('editable-form: the form has the card border', formStyle.borderTopStyle === 'solid'
  && parseFloat(formStyle.borderTopWidth) >= 1, `${formStyle.borderTopStyle} ${formStyle.borderTopWidth}`);

// The confirm step and the receipt reference. The expected results come from catalog/README.md#actions.
const CANCEL_LOAN = { tool: 'library.cancel', label: 'Cancel loan', arguments: { loan_id: 'L-0001' },
  confirm: { message: 'Cancel the loan L-0001? You cannot undo this.', label: 'Yes, cancel the loan' } };
const asked = mount('action-button', { label: 'Cancel loan' });
const askedEvents = [];
asked.addEventListener('mu-action', (event) => askedEvents.push(event.detail));
asked.action = CANCEL_LOAN;
const askedControl = asked.shadowRoot.querySelector('button[part="button"]');
const step = (node) => node.shadowRoot.querySelector('[part="confirm"]');
const stepButtons = (node) => [...step(node).querySelectorAll('button')].map((item) => item.textContent);
check('action-button: no confirm step before a press', step(asked) === null && asked.dataset.state === 'default', asked.dataset.state);
askedControl.click();
check('action-button: a press shows the confirm step and sends no action', askedEvents.length === 0
  && asked.dataset.state === 'confirm' && step(asked)?.getAttribute('role') === 'group'
  && step(asked).getAttribute('aria-label') === CANCEL_LOAN.confirm.message
  && askedControl.getAttribute('aria-disabled') === 'true', `${asked.dataset.state} ${askedEvents.length}`);
check('action-button: the confirm step has Cancel and the confirm label', step(asked)
  && JSON.stringify(stepButtons(asked)) === JSON.stringify(['Cancel', 'Yes, cancel the loan']), step(asked) && stepButtons(asked));
check('action-button: the focus goes to Cancel', asked.shadowRoot.activeElement?.textContent === 'Cancel',
  asked.shadowRoot.activeElement?.textContent);
askedControl.click();
check('action-button: a second press while the step shows sends no action', askedEvents.length === 0
  && asked.shadowRoot.querySelectorAll('[part="confirm"]').length === 1);
step(asked).querySelector('button').click();
check('action-button: Cancel closes the step and sends no action', askedEvents.length === 0 && step(asked) === null
  && asked.dataset.state === 'default' && askedControl.getAttribute('aria-disabled') === 'false'
  && asked.shadowRoot.activeElement === askedControl, `${asked.dataset.state} ${askedEvents.length}`);
askedControl.click();
step(asked).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
check('action-button: Escape closes the step and sends no action', askedEvents.length === 0 && step(asked) === null
  && asked.dataset.state === 'default', asked.dataset.state);
askedControl.click();
step(asked).querySelectorAll('button')[1].click();
check('action-button: confirm sends the action', askedEvents.length === 1 && askedEvents[0].tool === 'library.cancel'
  && askedEvents[0].arguments.loan_id === 'L-0001' && step(asked) === null && asked.dataset.state === 'pending'
  && asked.shadowRoot.activeElement === askedControl, `${asked.dataset.state} ${JSON.stringify(askedEvents)}`);
const reference = () => asked.shadowRoot.querySelector('[part="reference"]')?.textContent ?? null;
check('action-button: an overlong reference is refused and the action stays pending',
  !asked.receipt({ id: askedEvents[0].id, ok: true, reference: 'R'.repeat(81) }) && asked.dataset.state === 'pending'
  && reference() === null, `${asked.dataset.state} ${reference()}`);
check('action-button: a reference with markup shows as text', asked.receipt({ id: askedEvents[0].id, ok: true,
  message: 'Cancelled.', reference: MARKUP.slice(0, 80) }) && asked.dataset.state === 'done'
  && reference() === 'Reference: ' + MARKUP.slice(0, 80) && deepQuery(asked, 'img, script').length === 0, reference());
const plainReceipt = mount('action-button', { label: 'Renew' });
const plainEvents = [];
plainReceipt.addEventListener('mu-action', (event) => plainEvents.push(event.detail));
plainReceipt.action = { tool: 'library.renew', label: 'Renew' };
plainReceipt.shadowRoot.querySelector('button').click();
check('action-button: no confirm step without confirm in the binding', plainEvents.length === 1 && step(plainReceipt) === null);
plainReceipt.receipt({ id: plainEvents[0].id, ok: true, reference: 'R'.repeat(80) });
check('action-button: a reference of 80 characters shows', plainReceipt.shadowRoot.querySelector('[part="reference"]')?.textContent
  === 'Reference: ' + 'R'.repeat(80));
const noReference = mount('action-button', { label: 'Renew' });
const noReferenceEvents = [];
noReference.addEventListener('mu-action', (event) => noReferenceEvents.push(event.detail));
noReference.action = { tool: 'library.renew', label: 'Renew' };
noReference.shadowRoot.querySelector('button').click();
noReference.receipt({ id: noReferenceEvents[0].id, ok: true, message: 'Renewed.' });
check('action-button: a receipt with no reference shows no reference', noReference.dataset.state === 'done'
  && noReference.shadowRoot.querySelector('[part="reference"]') === null
  && noReference.shadowRoot.querySelector('[role="status"]').textContent === 'Done: Renewed.');
const markedStep = mount('action-button', { label: 'Cancel loan' });
markedStep.action = { ...CANCEL_LOAN, confirm: { message: MARKUP.slice(0, 200), label: MARKUP.slice(0, 40) } };
markedStep.shadowRoot.querySelector('button').click();
check('action-button: markup in the confirm step shows as text', step(markedStep)?.textContent.includes(MARKUP.slice(0, 40))
  && deepQuery(markedStep, 'img, script').length === 0, step(markedStep)?.textContent);

// The editable form shows the confirm step before it sends the values.
const askedForm = mount('editable-form', FORM);
const askedSubmits = [];
askedForm.addEventListener('mu-action', (event) => askedSubmits.push(event.detail));
askedForm.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', arguments: { loan_id: 'L-0001' },
  editable: EDITABLE, confirm: { message: 'Move the loan L-0001 to a new shelf?', label: 'Yes, move it' } };
const askedInput = askedForm.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input');
askedInput.value = 'C-2';
askedInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
askedForm.shadowRoot.querySelector('form').requestSubmit();
check('editable-form: a submit shows the confirm step and sends no action', askedSubmits.length === 0
  && askedForm.dataset.state === 'confirm' && step(askedForm)?.getAttribute('aria-label') === 'Move the loan L-0001 to a new shelf?'
  && JSON.stringify(stepButtons(askedForm)) === JSON.stringify(['Cancel', 'Yes, move it']), askedForm.dataset.state);
askedInput.value = 'C-3';
askedInput.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
check('editable-form: an edit closes the confirm step and sends no action', askedSubmits.length === 0
  && step(askedForm) === null && askedForm.dataset.state === 'default', askedForm.dataset.state);
askedForm.shadowRoot.querySelector('form').requestSubmit();
step(askedForm).querySelector('button').click();
check('editable-form: Cancel sends no action', askedSubmits.length === 0 && askedForm.dataset.state === 'default');
askedForm.shadowRoot.querySelector('form').requestSubmit();
step(askedForm).querySelectorAll('button')[1].click();
check('editable-form: confirm sends the values', askedSubmits.length === 1 && askedSubmits[0].arguments.shelf === 'C-3'
  && askedSubmits[0].arguments.loan_id === 'L-0001' && askedForm.dataset.state === 'pending', JSON.stringify(askedSubmits));
askedForm.receipt({ id: askedSubmits[0].id, ok: true, reference: 'MOVE-0001' });
check('editable-form: the receipt reference shows', askedForm.dataset.state === 'done'
  && askedForm.shadowRoot.querySelector('[part="reference"]')?.textContent === 'Reference: MOVE-0001', askedForm.dataset.state);
// These checks moved the focus. Move the start point of Tab to the top of the page, before the keyboard targets.
const top = document.createElement('span');
top.tabIndex = -1;
document.getElementById('keyboard').before(top);
top.focus();
top.blur();

// Media modes.
const mode = new URLSearchParams(location.search).get('mode') || 'light';
const article = mount('card', LOAN).shadowRoot.querySelector('article');
const cardStyle = getComputedStyle(article);
const fresh = mount('action-button', VALID['action-button']);
fresh.action = { tool: 'library.renew', label: 'Renew' };
const actionStyle = getComputedStyle(fresh.shadowRoot.querySelector('button'));
const probe = document.createElement('span');
stage.append(probe);
const resolved = (value) => { probe.style.color = value; return getComputedStyle(probe).color; };
const checkDoneForm = (name, form, id) => {
  const button = form.shadowRoot.querySelector('[part="button"]');
  const status = form.shadowRoot.querySelector('[part="status"]');
  const reference = form.shadowRoot.querySelector('[part="reference"]');
  const forced = mode === 'forced-colors';
  check(name + ': the done submit button stays disabled and shows the receipt',
    button.getAttribute('aria-disabled') === 'true' && getComputedStyle(button).opacity === '1'
    && getComputedStyle(button).borderTopColor === resolved(forced ? 'ButtonText' : 'var(--mu-color-success)')
    && status.checkVisibility() && status.textContent === 'Done'
    && getComputedStyle(status).color === resolved(forced ? 'CanvasText' : 'var(--mu-color-success)')
    && reference?.textContent === 'Reference: ' + id && reference.parentElement.querySelector('[part="copy"]')?.checkVisibility());
};
checkDoneForm('editable form', askedForm, 'MOVE-0001');
if (mode === 'forced-colors') {
  check('forced colors: the card border uses CanvasText', cardStyle.borderTopColor === resolved('CanvasText'), cardStyle.borderTopColor);
  check('forced colors: the action button uses ButtonText', actionStyle.color === resolved('ButtonText'), actionStyle.color);
}
if (mode === 'reduced-motion') {
  check('reduced motion: no transition on the action button', actionStyle.transitionDuration.split(',').every((d) => parseFloat(d) === 0), actionStyle.transitionDuration);
}
// The form card: the value buttons and the section line in each mode. These checks move no focus, because the
// keyboard steps of the runner start from the last focus.
// A cancel of a pending form card keeps the changes, so a person can send them again with a new key.
{
  const { node, sent } = formCard();
  lineOf(node, 'children').value.click();
  typeIn(lineOf(node, 'children').root.querySelector('input'), '2');
  lineOf(node, 'children').save.click();
  cardSubmit(node);
  const first = sent[0];
  node.hold({ key: first.key, wait: 'stalled', tries: 1 });
  check('form card: a stalled request offers a retry and a cancel', node.dataset.state === 'pending' && node.dataset.wait === 'stalled'
    && [...node.shadowRoot.querySelectorAll('[part="exit"] button')].map((item) => item.getAttribute('aria-label')).join(',') === 'Retry Send changes,Cancel Send changes',
  node.shadowRoot.querySelector('[part="exit"]')?.textContent);
  node.shadowRoot.querySelector('[part="exit"] [part="cancel"]').click();
  check('form card: a cancel keeps the change and opens the card again', node.dataset.state === 'default' && lineOf(node, 'children').value.textContent === '2'
    && Boolean(lineOf(node, 'children').changed) && lineOf(node, 'children').value.getAttribute('aria-disabled') === 'false', lineOf(node, 'children').row.textContent);
  cardSubmit(node);
  check('form card: the next request has a new key and the same values', sent.length === 2 && sent[1].key !== first.key && sent[1].arguments.children === 2,
    JSON.stringify(sent[1]));
  node.receipt({ id: sent[1].id, ok: true, reference: 'F-0001' });
  checkDoneForm('form card', node, 'F-0001');
  // Save moved the focus to the value. Move the start point of Tab to the top of the page again.
  top.focus();
  top.blur();
}
const modeCard = formCard();
const modeValue = getComputedStyle(lineOf(modeCard.node, 'children').value);
const modeSection = getComputedStyle(modeCard.node.shadowRoot.querySelector('[part="section"]'));
if (mode === 'forced-colors') {
  check('forced colors: the value button of a form card uses ButtonText', modeValue.color === resolved('ButtonText')
    && modeValue.borderTopColor === resolved('ButtonText'), `${modeValue.color} ${modeValue.borderTopColor}`);
  check('forced colors: the section line of a form card uses CanvasText', modeSection.borderTopColor === resolved('CanvasText'), modeSection.borderTopColor);
}
if (mode === 'reduced-motion') {
  check('reduced motion: no transition on the value button of a form card',
    modeValue.transitionDuration.split(',').every((d) => parseFloat(d) === 0), modeValue.transitionDuration);
}
if (mode === 'light' || mode === 'dark') {
  check(`${mode}: the value button of a form card uses the text color of the theme`, modeValue.color === cardStyle.color, `${modeValue.color} ${cardStyle.color}`);
}
if (mode === 'dark') check('dark: the card uses the dark surface', cardStyle.backgroundColor === 'rgb(23, 27, 33)', cardStyle.backgroundColor);
if (mode === 'light') check('light: the card uses the light surface', cardStyle.backgroundColor === 'rgb(255, 255, 255)', cardStyle.backgroundColor);
check('no markup ran', window.muUnsafe === undefined);

// Decision 0003. Each element has an open shadow root. A custom property that an application sets on a host
// reaches the styles inside. A rule of the page does not reach the elements inside.
for (const name of Object.keys(TAGS)) {
  check(`${name}: the shadow root is open`, mount(name, VALID[name]).shadowRoot?.mode === 'open');
}
if (mode === 'light') {
  const themed = mount('card', LOAN);
  themed.style.setProperty('--mu-color-surface', 'rgb(1, 2, 3)');
  check('card: a custom property on the host changes the style inside',
    getComputedStyle(themed.shadowRoot.querySelector('article')).backgroundColor === 'rgb(1, 2, 3)');
  const rule = new CSSStyleSheet();
  rule.replaceSync('article { background: rgb(9, 9, 9) !important; }');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, rule];
  const shielded = getComputedStyle(mount('card', LOAN).shadowRoot.querySelector('article')).backgroundColor;
  const hosted = mount('card', LOAN);
  rule.replaceSync('mu-card::part(card) { background: rgb(7, 7, 7); }');
  const parted = getComputedStyle(hosted.shadowRoot.querySelector('article')).backgroundColor;
  document.adoptedStyleSheets = document.adoptedStyleSheets.filter((item) => item !== rule);
  check('card: a ::part rule of the page reaches the card part', parted === 'rgb(7, 7, 7)', parted);
  check('card: a rule of the page does not reach the shadow tree', shielded === 'rgb(255, 255, 255)', shielded);
}

// The keyboard target for the runner.
const keyboard = document.getElementById('keyboard');
const target = document.createElement('mu-action-button');
target.fill = outer('action-button', { label: 'Keyboard target' });
target.action = { tool: 'library.renew', label: 'Keyboard target' };
let presses = 0;
target.addEventListener('mu-action', (event) => { presses += 1; target.receipt({ id: event.detail.id, ok: false }); });
keyboard.append(target);
const iconTarget = document.createElement('mu-action-button');
iconTarget.fill = outer('action-button', { label: 'Icon keyboard target', icon: 'check', display: 'icon' });
iconTarget.action = { tool: 'request.test', label: 'Icon keyboard target', icon: 'check', display: 'icon' };
const iconRow = document.createElement('div');
iconRow.append(iconTarget);
keyboard.append(iconRow);
window.muFocusBeforeIcon = () => { target.shadowRoot.querySelector('button').focus(); return true; };
window.muActionIcon = async (waitForTransitions = false) => {
  const control = iconTarget.shadowRoot.querySelector('button');
  if (waitForTransitions) {
    const transitions = control.getAnimations().filter((animation) => animation instanceof CSSTransition);
    await Promise.allSettled(transitions.map((transition) => transition.finished));
  }
  const svg = control.querySelector('svg');
  const tooltip = iconTarget.shadowRoot.querySelector('[part="tooltip"]');
  const box = control.getBoundingClientRect();
  const least = parseFloat(getComputedStyle(iconTarget).getPropertyValue('--mu-size-control'))
    * parseFloat(getComputedStyle(document.documentElement).fontSize) - 0.01;
  const style = getComputedStyle(control);
  const tooltipStyle = getComputedStyle(tooltip);
  const forcedColorsActive = matchMedia('(forced-colors: active)').matches;
  const buttonText = resolved('ButtonText');
  const canvasText = resolved('CanvasText');
  const colors = {
    buttonColor: { actual: style.color, expected: buttonText },
    buttonBorder: { actual: style.borderTopColor, expected: buttonText },
    buttonOutline: { actual: style.outlineColor, expected: resolved('Highlight') },
    tooltipColor: { actual: tooltipStyle.color, expected: canvasText },
    tooltipBackground: { actual: tooltipStyle.backgroundColor, expected: resolved('Canvas') },
    tooltipBorder: { actual: tooltipStyle.borderTopColor, expected: canvasText },
  };
  const noMotion = (node) => ['transitionDuration', 'animationDuration'].every((property) =>
    getComputedStyle(node)[property].split(',').every((value) => parseFloat(value) === 0));
  return {
    x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height, least,
    hovered: control.matches(':hover'), focused: iconTarget.shadowRoot.activeElement === control,
    tooltip: tooltip.checkVisibility() ? tooltip.innerText : '',
    focusRing: control.matches(':focus-visible') && style.outlineStyle === 'solid' && style.outlineWidth === '2px',
    iconColor: getComputedStyle(svg).stroke === style.color,
    forcedColorsActive, colors,
    forcedColors: forcedColorsActive && Object.values(colors).every(({ actual, expected }) => actual === expected),
    noMotion: [control, svg, tooltip].every(noMotion),
  };
};
// The runner presses Enter in a field of this form. The form must submit one time.
const enterForm = document.createElement('mu-editable-form');
enterForm.actor = AUTHOR;
enterForm.fill = outer('editable-form', FORM);
enterForm.action = { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE };
let formSubmits = 0;
enterForm.addEventListener('mu-action', () => { formSubmits += 1; });
keyboard.append(enterForm);
// The runner gives the type of a typed edit with the keyboard: Tab to the group, Space, then an arrow key.
const typedTarget = document.createElement('mu-editable-form');
typedTarget.actor = AUTHOR;
typedTarget.fill = outer('editable-form', { ...TYPED_FORM, title: 'Typed form' });
typedTarget.action = { ...TYPED_BINDING, title: 'Typed form' };
keyboard.append(typedTarget);
window.muFocusTyped = () => {
  const input = typedTarget.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input');
  input.focus();
  typeIn(input, 'C-3');
  return true;
};
window.muTyped = () => typedTarget.shadowRoot.querySelector('mu-field').editType;
// The runner presses Enter in long text and an arrow key in a choice. Enter adds a line and does not submit the form.
const inputTarget = document.createElement('mu-editable-form');
inputTarget.actor = AUTHOR;
inputTarget.fill = outer('editable-form', { ...INPUT_FORM, title: 'Input form' });
inputTarget.action = { ...INPUT_BINDING, title: 'Input form' };
let inputSubmits = 0;
inputTarget.addEventListener('mu-action', () => { inputSubmits += 1; });
keyboard.append(inputTarget);
window.muFocusLongText = () => {
  const area = inputOf(inputTarget, 'note').input;
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
  return true;
};
window.muFocusChoice = () => { inputOf(inputTarget, 'branch').radios[0].focus(); return true; };
window.muInputs = () => ({ submits: inputSubmits, note: inputOf(inputTarget, 'note').node.value,
  branch: inputOf(inputTarget, 'branch').node.value });
// The runner edits one field of this form card with the keyboard only: Enter or Space opens the editor,
// Escape cancels, Enter in the field saves, and Tab and Space on Save save.
const cardTarget = document.createElement('mu-form-card');
cardTarget.actor = AUTHOR;
cardTarget.fill = outer('form-card', { ...CARD_FORM, title: 'Keyboard card' });
cardTarget.action = { ...CARD_BINDING, title: 'Keyboard card' };
keyboard.append(cardTarget);
window.muFocusCardValue = () => { lineOf(cardTarget, 'children').value.focus(); return true; };
window.muCardType = (value) => { typeIn(lineOf(cardTarget, 'children').root.querySelector('input'), value); return true; };
window.muCard = () => {
  const parts = lineOf(cardTarget, 'children');
  const active = cardTarget.shadowRoot.activeElement;
  return { editing: Boolean(parts.editor), focus: active?.getAttribute('aria-label') ?? active?.localName ?? '',
    inner: parts.root?.activeElement?.localName ?? '', value: parts.value?.textContent ?? '' };
};
window.muFocusField = () => { enterForm.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input').focus(); return true; };
window.muFormSubmits = () => formSubmits;
// The runner opens the confirm step of this button and this form with the keyboard.
const confirmTarget = document.createElement('mu-action-button');
confirmTarget.fill = outer('action-button', { label: 'Confirm target' });
confirmTarget.action = { tool: 'library.cancel', label: 'Confirm target', confirm: { message: 'Cancel the loan? You cannot undo this.', label: 'Yes, cancel' } };
let confirmPresses = 0;
confirmTarget.addEventListener('mu-action', (event) => { confirmPresses += 1; confirmTarget.receipt({ id: event.detail.id, ok: false }); });
keyboard.append(confirmTarget);
const confirmForm = document.createElement('mu-editable-form');
confirmForm.actor = AUTHOR;
confirmForm.fill = outer('editable-form', { ...FORM, title: 'Confirm form' });
confirmForm.action = { tool: 'library.update_loan', label: 'Save', title: 'Confirm form', editable: EDITABLE,
  confirm: { message: 'Save the new shelf?', label: 'Yes, save' } };
let confirmFormSubmits = 0;
confirmForm.addEventListener('mu-action', (event) => { confirmFormSubmits += 1; confirmForm.receipt({ id: event.detail.id, ok: false }); });
keyboard.append(confirmForm);
window.muFocusConfirm = () => { confirmTarget.shadowRoot.querySelector('button').focus(); return true; };
window.muFocusConfirmField = () => { confirmForm.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input').focus(); return true; };
window.muConfirm = () => ({ presses: confirmPresses, state: confirmTarget.dataset.state, submits: confirmFormSubmits,
  formState: confirmForm.dataset.state });
const keyboardCitation = document.createElement('mu-citation');
keyboardCitation.actor = AUTHOR;
keyboardCitation.fill = { ...fill('citation', {}), slots: { authorship: AUTHOR, citation: { source: 'Keyboard source', locator: 'https://example.org/keyboard' } } };
let citationOpens = 0;
// The page acts as the application. It cancels the event, so the check opens no tab.
keyboardCitation.addEventListener('mu-open', (event) => { citationOpens += 1; event.preventDefault(); });
keyboard.append(keyboardCitation);
window.muFocusCitation = () => { keyboardCitation.shadowRoot.querySelector('[part="open"]').focus(); return true; };
window.muCitationOpens = () => citationOpens;
const keyboardExcerpt = document.createElement('mu-excerpt');
keyboardExcerpt.actor = AUTHOR;
keyboardExcerpt.fill = { ...fill('excerpt', { passage: 'Keyboard passage with a mark.', span_start: 23, span_end: 28 }),
  slots: { authorship: AUTHOR, citation: { source: 'Keyboard excerpt source', locator: 'https://example.org/keyboard/excerpt' } } };
keyboardExcerpt.addEventListener('mu-open', (event) => event.preventDefault());
keyboard.append(keyboardExcerpt);
// The runner opens and closes a part of this diff with Enter and Space.
const keyboardDiff = document.createElement('mu-diff');
keyboardDiff.actor = AUTHOR;
keyboardDiff.fill = outer('diff', { ...DIFF, title: 'Keyboard diff' });
keyboard.append(keyboardDiff);
window.muFocusDiff = () => { keyboardDiff.shadowRoot.querySelector('summary').focus(); return true; };
window.muDiffOpen = () => keyboardDiff.shadowRoot.querySelector('details').open;
window.muPresses = () => presses;
// A scoped observer sees a real render and actual action outcomes. Each assertion has an observer-off or
// a positive counterpart in the existing action and refusal checks. This is not the paired latency run.
const observationHost = document.createElement('div');
stage.append(observationHost);
const observationRecords = [];
const stopObservation = observeUI(observationHost, (batch) => observationRecords.push(...batch));
const observed = kitMount('action-button', { label: 'Save sample' }, { parent: observationHost,
  action: { tool: 'library.save', label: 'Save sample' } });
const observationRequests = [];
observed.addEventListener('mu-action', (event) => observationRequests.push(event.detail));
const observationTick = () => new Promise((done) => queueMicrotask(done));
const hasObservation = (phase, code) => observationRecords.some((record) => record.phase === phase && record.code === code);
await observationTick();
check('observer: a detached mount reports validation and render', hasObservation('validation', 'valid') && hasObservation('render', 'rendered'));
observed.shadowRoot.querySelector('button').click();
await observationTick();
check('observer: a request is pending and has no success without its receipt', observed.dataset.state === 'pending'
  && hasObservation('action', 'pending') && !hasObservation('receipt', 'done'));
const firstObservationRequest = observationRequests[0];
observed.receipt({ id: 'synthetic-marker-wrong-id', ok: true });
observed.hold({ key: firstObservationRequest.key, wait: 'stalled' });
await observationTick();
check('observer: wrong receipt and wait stay pending', observed.dataset.state === 'pending'
  && hasObservation('receipt', 'ignored') && hasObservation('receipt', 'absent') && !hasObservation('receipt', 'done'));
observed.receipt({ id: firstObservationRequest.id, ok: false, message: MARKUP });
await observationTick();
check('observer: only the matched negative receipt shows refused', observed.dataset.state === 'error'
  && hasObservation('receipt', 'refused') && !hasObservation('receipt', 'done'));
observed.shadowRoot.querySelector('button').click();
observed.receipt({ id: observationRequests[1].id, ok: true, reference: 'synthetic-marker-reference' });
await observationTick();
check('observer: the matched success shows done', observed.dataset.state === 'done' && hasObservation('receipt', 'done'));
const invalidObserved = kitMount('action-button', { label: 'Refused sample', 'synthetic-marker-path': MARKUP }, { parent: observationHost });
await observationTick();
check('observer: a malformed fill shows refusal and only fixed observations', invalidObserved.dataset.state === 'refused'
  && hasObservation('validation', 'invalid') && hasObservation('render', 'refused')
  && !JSON.stringify(observationRecords).includes('synthetic-marker') && !JSON.stringify(observationRecords).includes(MARKUP));
{
  // Review regressions. These are direct browser cases apart from the fixed paired workload.
  for (const deferred of [false, true]) {
    observationRecords.length = 0;
    const blocked = kitMount('action-button', { label: 'Blocked sample' }, { parent: observationHost,
      action: { tool: 'library.save', label: 'Blocked sample' } });
    blocked.addEventListener('mu-action', (event) => {
      if (deferred) queueMicrotask(() => refuseAction(blocked, event.detail));
      else refuseAction(blocked, event.detail);
    });
    blocked.shadowRoot.querySelector('button').click();
    await observationTick();
    await observationTick();
    check('observer: a ' + (deferred ? 'deferred' : 'synchronous') + ' local refusal gives blocked only',
      blocked.dataset.state === 'error' && hasObservation('action', 'blocked')
      && !hasObservation('action', 'pending') && !hasObservation('receipt', 'done') && !hasObservation('receipt', 'refused'));
    blocked.remove();
  }
  for (const fails of [true, false]) {
    observationRecords.length = 0;
    const service = document.createElement('div');
    observationHost.append(service);
    const stopService = onAction(service, () => {
      if (fails) throw new Error(MARKUP);
      return { id: 'synthetic-marker-wrong-receipt', ok: true };
    });
    const rejected = kitMount('action-button', { label: 'Service sample' }, { parent: service,
      action: { tool: 'library.save', label: 'Service sample' } });
    rejected.shadowRoot.querySelector('button').click();
    await observationTick();
    await observationTick();
    check('observer: a ' + (fails ? 'failed call reports failure and absent receipt' : 'wrong response reports absent receipt'),
      rejected.dataset.state === 'pending' && rejected.dataset.wait === 'stalled'
      && hasObservation('action', 'failed') === fails && hasObservation('receipt', 'absent')
      && hasObservation('receipt', 'ignored') === !fails
      && !hasObservation('action', 'blocked') && !hasObservation('receipt', 'done')
      && !JSON.stringify(observationRecords).includes(MARKUP) && !JSON.stringify(observationRecords).includes('synthetic-marker'));
    stopService();
    service.remove();
  }
  // The service can return a valid receipt after the person cancels. The delivered result must not reopen the action.
  for (const cancel of [false, true]) {
    observationRecords.length = 0;
    const service = document.createElement('div');
    observationHost.append(service);
    let answer;
    let submitted;
    const stopService = onAction(service, (_tool, _args, _id, request) => {
      submitted = request;
      return new Promise((resolve) => { answer = resolve; });
    });
    const button = kitMount('action-button', { label: 'Save sample' }, { parent: service,
      action: { tool: 'library.save', label: 'Save sample' } });
    button.shadowRoot.querySelector('button').click();
    await observationTick();
    const pending = button.dataset.state === 'pending' && submitted && answer
      && hasObservation('action', 'pending') && !hasObservation('receipt', 'done');
    let canceled = false;
    if (cancel && pending) {
      button.hold({ key: submitted.key, wait: 'stalled' });
      canceled = button.cancel(submitted.key);
    }
    await observationTick();
    const canceledVisible = canceled && button.dataset.state === 'default' && hasObservation('action', 'canceled');
    observationRecords.length = 0;
    if (pending) answer({ id: submitted.id, ok: true, reference: 'synthetic-marker-service-receipt' });
    await observationTick();
    await observationTick();
    check('observer: ' + (cancel ? 'a canceled service receipt is ignored' : 'a matching service receipt is done'),
      pending && (cancel ? canceledVisible && button.dataset.state === 'default'
        && hasObservation('receipt', 'ignored') && !hasObservation('receipt', 'done')
        : button.dataset.state === 'done' && hasObservation('receipt', 'done') && !hasObservation('receipt', 'ignored'))
      && !hasObservation('receipt', 'refused') && !hasObservation('receipt', 'absent')
      && !JSON.stringify(observationRecords).includes('synthetic-marker'));
    stopService();
    service.remove();
  }

  // A changed proposal is not bound again until the decision is resolved. The old decision's accepted
  // receipt remains a success even when the row unbinds as it shows the new proposal.
  for (const cancel of [false, true]) {
    observationRecords.length = 0;
    const item = { id: 'move', title: 'Move the tray', summary: 'Put the tray on the east shelf.' };
    const proposal = { label: 'Tray approvals', items: [item] };
    const queue = kitMount('approval-queue', proposal, { parent: observationHost, actor: AUTHOR });
    const decision = (tool) => ({ tool, arguments: { tray: 'B1' }, confirm: { message: 'Is the decision correct?', label: 'Confirm' } });
    queue.bind(item.id, { approve: decision('garden.approve_move'), reject: decision('garden.reject_move') });
    const requests = [];
    queue.addEventListener('mu-action', (event) => requests.push(event.detail));
    const approve = queue.shadowRoot.querySelector('mu-action-button');
    const row = queue.shadowRoot.querySelector('[part="item"]');
    approve.shadowRoot.querySelector('[part="button"]').click();
    approve.shadowRoot.querySelector('[part="accept"]').click();
    await observationTick();
    const pending = requests.length === 1 && row.dataset.state === 'pending' && hasObservation('action', 'pending')
      && !hasObservation('receipt', 'done');
    queue.fill = outer('approval-queue', { ...proposal, items: [{ ...item, summary: 'Put the tray on the west shelf.' }] });
    const kept = row.dataset.state === 'pending' && row.querySelector('[part="summary"]')?.textContent === item.summary;
    observationRecords.length = 0;
    const wrong = queue.receipt({ id: 'synthetic-marker-wrong-approval', ok: true });
    await observationTick();
    check('observer: a wrong receipt keeps the ' + (cancel ? 'cancel' : 'success') + ' approval pending',
      pending && kept && wrong === false && row.dataset.state === 'pending'
      && hasObservation('receipt', 'ignored') && !hasObservation('receipt', 'done') && !hasObservation('receipt', 'refused'));
    observationRecords.length = 0;
    let canceled = false;
    if (cancel && pending) {
      approve.hold({ key: requests[0].key, wait: 'stalled' });
      canceled = approve.cancel(requests[0].key);
    }
    await observationTick();
    const canceledVisible = canceled && hasObservation('action', 'canceled');
    observationRecords.length = 0;
    const accepted = pending && queue.receipt({ id: requests[0].id, ok: true, reference: 'synthetic-marker-approval' });
    await observationTick();
    const newProposal = row.dataset.state === 'disabled' && approve.action.state === 'disabled'
      && row.querySelector('[part="summary"]')?.textContent === 'Put the tray on the west shelf.';
    check('observer: ' + (cancel ? 'a canceled approval ignores a late receipt' : 'a changed approval keeps its accepted success'),
      pending && kept && newProposal && (cancel ? canceledVisible && accepted === false
        && hasObservation('receipt', 'ignored') && !hasObservation('receipt', 'done')
        : accepted === true && queue.shadowRoot.querySelector('[part="announcement"]')?.textContent.includes('Approved')
        && hasObservation('receipt', 'done') && !hasObservation('receipt', 'ignored'))
      && !hasObservation('receipt', 'refused') && !JSON.stringify(observationRecords).includes('synthetic-marker'));
    queue.remove();
  }

  // A change of the freshness updates both buttons of a row. The button that the person did not use keeps the row as it is.
  for (const [index, kind, result] of [[0, 'approve', 'Approved'], [1, 'reject', 'Rejected']]) {
    const item = { id: 'move', title: 'Move the tray', summary: 'Put the tray on the east shelf.' };
    const proposal = { label: 'Tray approvals', items: [item] };
    const place = document.createElement('div');
    observationHost.append(place);
    const queue = kitMount('approval-queue', proposal, { parent: place, actor: AUTHOR });
    const decision = (tool) => ({ tool, arguments: { tray: 'B1' }, confirm: { message: 'Is the decision correct?', label: 'Confirm' } });
    queue.bind(item.id, { approve: decision('garden.approve_move'), reject: decision('garden.reject_move') });
    const requests = [];
    queue.addEventListener('mu-action', (event) => requests.push(event.detail));
    const row = queue.shadowRoot.querySelector('[part="item"]');
    const shown = () => [row.dataset.state, row.querySelector('[part="state"]').textContent, row.querySelector('[part="summary"]').textContent].join('|');
    const change = () => {
      try { setFreshness(place, { state: 'wrong' }, () => {}); } catch { /* The state is now unknown. */ }
      const held = shown();
      setFreshness(place, null, () => {});
      return [held, shown()];
    };
    const used = queue.shadowRoot.querySelectorAll('mu-action-button')[index].shadowRoot;
    used.querySelector('[part="button"]').click();
    used.querySelector('[part="accept"]').click();
    const pending = shown();
    const during = change();
    check('approval queue: a change of the freshness keeps a pending decision: ' + kind, pending === 'pending|Pending|' + item.summary
      && during.every((text) => text === pending), JSON.stringify([pending, during]));
    queue.fill = outer('approval-queue', { ...proposal, items: [{ ...item, summary: 'Put the tray on the west shelf.' }] });
    const kept = shown();
    const accepted = queue.receipt({ id: requests[0]?.id, ok: true });
    check('approval queue: a new fill after that change does not lose the receipt: ' + kind, kept === pending && accepted === true
      && queue.shadowRoot.querySelector('[part="announcement"]').textContent.includes(result), JSON.stringify([kept, accepted]));
    queue.remove();
    const again = kitMount('approval-queue', proposal, { parent: place, actor: AUTHOR });
    again.bind(item.id, { approve: decision('garden.approve_move'), reject: decision('garden.reject_move') });
    again.addEventListener('mu-action', (event) => requests.push(event.detail));
    const last = again.shadowRoot.querySelectorAll('mu-action-button')[index].shadowRoot;
    last.querySelector('[part="button"]').click();
    last.querySelector('[part="accept"]').click();
    again.receipt({ id: requests[1]?.id, ok: true });
    const line = again.shadowRoot.querySelector('[part="item"]');
    const done = () => line.dataset.state + '|' + line.querySelector('[part="state"]').textContent;
    const before = done();
    try { setFreshness(place, { state: 'wrong' }, () => {}); } catch { /* The state is now unknown. */ }
    const held = done();
    setFreshness(place, null, () => {});
    check('approval queue: a change of the freshness keeps the result: ' + kind, before.startsWith('done|') && before.includes(result)
      && held === before && done() === before, JSON.stringify([before, held, done()]));
    again.remove();
    const failed = kitMount('approval-queue', proposal, { parent: place, actor: AUTHOR });
    failed.bind(item.id, { approve: decision('garden.approve_move'), reject: decision('garden.reject_move') });
    failed.addEventListener('mu-action', (event) => requests.push(event.detail));
    const refusal = failed.shadowRoot.querySelectorAll('mu-action-button')[index].shadowRoot;
    const words = () => failed.shadowRoot.querySelector('[part="item"]').dataset.state + '|' + failed.shadowRoot.querySelector('[part="state"]').textContent;
    const texts = [];
    for (const tool of ['garden.approve_move', 'garden.reject_move']) {
      setFreshness(place, { state: 'needs_check', reason: 'The shelf changed', stated: '2031-05-02', blocked: [tool] }, () => {});
      texts.push(words());
    }
    check('approval queue: a hold of one button gives the reason: ' + kind, texts.every((text) => text === 'default|Not permitted: The shelf changed'), JSON.stringify(texts));
    failed.fill = outer('approval-queue', { ...proposal, items: [{ ...item, summary: 'Put the tray on the west shelf.' }] });
    failed.bind(item.id, { approve: decision('garden.approve_move'), reject: decision('garden.reject_move') });
    check('approval queue: a binding in a held view gives the reason: ' + kind, words() === 'default|Not permitted: The shelf changed', words());
    setFreshness(place, null, () => {});
    refusal.querySelector('[part="button"]').click();
    refusal.querySelector('[part="accept"]').click();
    failed.receipt({ id: requests[2]?.id, ok: false, message: 'The shelf is full.' });
    const after = [words()];
    for (const tool of ['garden.approve_move', 'garden.reject_move']) {
      setFreshness(place, { state: 'needs_check', reason: 'The shelf changed', stated: '2031-05-02', blocked: [tool] }, () => {});
      after.push(words());
    }
    setFreshness(place, null, () => {});
    after.push(words());
    const full = 'error|Not done: The shelf is full.';
    check('approval queue: a change of the freshness keeps a refused decision and adds its reason: ' + kind,
      JSON.stringify(after) === JSON.stringify([full, full + ' Not permitted: The shelf changed', full + ' Not permitted: The shelf changed', full]), JSON.stringify(after));
    place.remove();
    await observationTick();
  }

  observationRecords.length = 0;
  const staleObserved = kitMount('editable-form', FORM, { parent: observationHost, actor: AUTHOR,
    action: { tool: 'library.update_loan', label: 'Save', title: 'Loan details', editable: EDITABLE } });
  const staleRequests = [];
  staleObserved.addEventListener('mu-action', (event) => staleRequests.push(event.detail));
  const staleInput = staleObserved.shadowRoot.querySelector('mu-field')?.shadowRoot?.querySelector('input');
  const staleForm = staleObserved.shadowRoot.querySelector('form');
  if (staleInput && staleForm) {
    typeIn(staleInput, 'C-2');
    staleForm.requestSubmit();
    await observationTick();
    check('observer: a form waits before a matching receipt', staleObserved.dataset.state === 'pending'
      && staleRequests.length === 1 && hasObservation('action', 'pending') && !hasObservation('receipt', 'done'));
    typeIn(staleInput, 'C-3');
    if (staleRequests[0]) staleObserved.receipt({ id: staleRequests[0].id, ok: true, reference: 'synthetic-marker-previous-edit' });
    await observationTick();
    check('observer: receipt for an earlier edit leaves the new draft open', staleObserved.dataset.state === 'default'
      && staleInput.value === 'C-3' && staleObserved.shadowRoot.querySelector('[part="status"]')?.textContent.includes('Save again')
      && hasObservation('receipt', 'stale') && !hasObservation('receipt', 'done')
      && !JSON.stringify(observationRecords).includes('synthetic-marker'));
  } else {
    const reason = staleObserved.shadowRoot.textContent;
    check('observer: a form waits before a matching receipt', false, reason);
    check('observer: receipt for an earlier edit leaves the new draft open', false, reason);
  }
}
stopObservation();
observationHost.remove();
// Source kinds (catalog/README.md, "Source kinds"): the page gives the kind of one value, and a different value has none.
declareSourceKinds([{ name: 'scanner', label: 'From the scanner' }, { name: 'staff', label: 'Typed by staff' }]);
for (const kind of ['editable-form', 'form-card']) {
  const card = kind === 'form-card';
  const fillOf = (stock, more = {}) => {
    const fields = [fill('field', { name: 'stock', label: 'Stock count', value: stock, ...more }), fill('field', { name: 'price', label: 'Price', value: '3.50' })];
    return outer(kind, { title: 'Shelf B2', submit_label: 'Save', ...(card
      ? { sections: [fill('form-section', { title: 'Count', lines: fields.map((item) => fill('form-line', { field: item })) })] } : { fields }) });
  };
  const binding = (sources) => ({ tool: 'shop.count', label: 'Save', title: 'Shelf B2', editable: { stock: 'Stock count', price: 'Price' }, ...(sources ? { sources } : {}) });
  const node = document.createElement('mu-' + kind);
  node.actor = AUTHOR;
  stage.append(node);
  node.action = binding({ stock: 'scanner', price: 'staff' });
  node.fill = fillOf('14');
  const sent = [];
  node.addEventListener('mu-action', (event) => sent.push(event.detail));
  const shown = () => [...node.shadowRoot.querySelectorAll('[part="source"]')].filter((item) => !item.hidden).map((item) => item.textContent).join();
  const described = (index) => (card ? node.shadowRoot.querySelectorAll('button[part="value"]')[index]
    : node.shadowRoot.querySelectorAll('mu-field')[index].shadowRoot.querySelector('input')).getAttribute('aria-description');
  const change = (text) => {
    if (card) node.shadowRoot.querySelectorAll('button[part="value"]')[0].click();
    typeIn(node.shadowRoot.querySelector('mu-field').shadowRoot.querySelector('input'), text);
    if (card) node.shadowRoot.querySelector('[part="save"]').click();
  };
  check(`source, ${kind}: each kind shows as text`, shown() === 'From the scanner,Typed by staff', shown());
  check(`source, ${kind}: the accessible description has the kind`, described(0) === 'From the scanner' && described(1) === 'Typed by staff', `${described(0)} ${described(1)}`);
  change('15');
  check(`source, ${kind}: a value of a person shows no kind`, shown() === 'Typed by staff' && !described(0)?.includes('scanner'), `${shown()} ${described(0)}`);
  change('14');
  check(`source, ${kind}: the restored value shows its kind again`, shown() === 'From the scanner,Typed by staff', shown());
  change('15');
  node.shadowRoot.querySelector('form').requestSubmit();
  check(`source, ${kind}: the request has no kind`, sent.length === 1 && !JSON.stringify(sent[0]).includes('scanner'), JSON.stringify(sent[0]));
  node.receipt({ id: sent[0].id, ok: true });
  check(`source, ${kind}: the received value has no kind`, shown() === 'Typed by staff', shown());
  check(`source, ${kind}: an update gives a kind`, node.update({ stock: { value: '16', source: 'scanner' }, price: { value: '3.50' } }, 1).length === 0
    && shown() === 'From the scanner', shown());
  const errors = node.update({ stock: { value: '17', source: 'robot' } }, 2);
  check(`source, ${kind}: an update with an undeclared kind changes nothing`, errors.length === 1 && shown() === 'From the scanner', errors.join());
  node.fill = fillOf('99');
  check(`source, ${kind}: a later fill with a different value has no kind`, shown() === '', shown());
  node.action = binding({ stock: 'model' });
  check(`source, ${kind}: the kind model has the label of model text`, shown() === 'Model text', shown());
  let error = null;
  try { node.action = binding({ stock: 'robot' }); } catch (caught) { error = caught; }
  check(`source, ${kind}: an undeclared kind causes a TypeError and changes nothing`, error instanceof TypeError && shown() === 'Model text', `${error} ${shown()}`);
  node.action = binding();
  check(`source, ${kind}: a binding with no kind shows none`, shown() === '', shown());
  node.fill = fillOf('14', { source: 'staff' });
  check(`source, ${kind}: a fill that sets a kind is refused`, node.dataset.state === 'refused', node.dataset.state);
  node.remove();
}

// Bound values of form fields (docs/contracts/tree.md, "The meaning of a bound value" and "The update of a bound value").
for (const kind of ['editable-form', 'form-card']) {
  const card = kind === 'form-card';
  const dueOf = (date, more = {}) => ({ value: date, data: date, label: 'Due date', meaning: 'loan-due-date', subject: 'loan L-1', source: 'scanner',
    citation: { source: 'Loan register', locator: 'https://example.org/loans/L-1' }, ...more });
  const feeOf = (text, more = {}) => ({ value: text, data: Number(text), label: 'Fee', meaning: 'loan-fee', unit: 'EUR', ...more });
  const fields = [fill('date-field', { name: 'due', typed: true, value: { bind: 'due' } }), fill('number-field', { name: 'fee', typed: true, value: { bind: 'fee' } }),
    fill('field', { name: 'note', label: 'Note', value: 'Call first' })];
  const data = { title: 'Loan L-1', submit_label: 'Save', ...(card
    ? { sections: [fill('form-section', { title: 'Loan', lines: fields.map((item) => fill('form-line', { field: item })) })] } : { fields }) };
  const action = { tool: 'library.update', label: 'Save', title: 'Loan L-1', editable: { due: 'Due date', fee: 'Fee', note: 'Note' }, typed: ['due', 'fee'],
    editor: { type: 'human', id: 'person-ana' } };
  const node = kitMount(kind, data, { actor: AUTHOR, action, parent: stage, values: { due: dueOf('2027-03-01'), fee: feeOf('80.00') },
    bound: { 'date-field.value': ['loan-due-date'], 'number-field.value': ['loan-fee'] } });
  const sent = [];
  node.addEventListener('mu-action', (event) => sent.push(event.detail));
  const inside = (selector) => [...node.shadowRoot.querySelectorAll(selector)];
  const visible = (item) => !item.hidden && !item.closest('.bound > [hidden], .bound[hidden]');
  const notes = () => inside('.bound').map((each) => [...each.querySelectorAll('[part]')].filter((item) => visible(item) && item.getAttribute('part') !== 'provenance')
    .map((item) => item.textContent).join('|')).join(' ; ');
  const ORIGIN = 'loan L-1|From the scanner|Source: Loan register|https://example.org/loans/L-1|Open source';
  const control = (index) => (card ? inside('button[part="value"]')[index] : inside('mu-date-field, mu-number-field, mu-field')[index].shadowRoot.querySelector('input'));
  const change = (index, text) => {
    if (card) control(index).click();
    const editor = inside('mu-date-field, mu-number-field, mu-field')[card ? 0 : index].shadowRoot;
    typeIn(editor.querySelector('input'), text);
    if (!editor.querySelector('fieldset')?.hidden) editor.querySelector('fieldset input[value="correction"]')?.click();
    if (card) inside('[part="save"]')[0].click();
  };
  const values = () => (card ? inside('button[part="value"]').map((item) => item.textContent).join('|') : JSON.stringify(node.values()));
  const names = (request) => request.edits.map((edit) => `${edit.field}:${edit.binding ?? ''}`).join();

  check(`bound, ${kind}: each bound field shows its subject, unit, kind and citation`, node.dataset.state === 'default' && notes() === `${ORIGIN} ; EUR`, `${node.dataset.state} ${notes()} ${node.shadowRoot.textContent.slice(0, 200)}`);
  check(`bound, ${kind}: the label comes from the binding`, node.shadowRoot.textContent.includes('Due date') || !!inside('mu-date-field')[0]?.shadowRoot.textContent.includes('Due date'));
  const said = () => control(0).getAttribute('aria-description') ?? '';
  check(`bound, ${kind}: the accessible description has the same content`, said().startsWith('loan L-1 From the scanner Source: Loan register') && (control(1).getAttribute('aria-description') ?? '').includes('EUR'), said());
  change(0, '2027-03-08');
  check(`bound, ${kind}: a value of a person keeps the subject and has no source`, notes() === 'loan L-1 ; EUR' && !said().includes('register'), `${notes()} ${said()}`);
  change(0, '2027-03-01');
  check(`bound, ${kind}: the restored value has its source again`, notes() === `${ORIGIN} ; EUR`, notes());
  change(0, '2027-03-08');
  change(2, 'Call again');
  node.shadowRoot.querySelector('form').requestSubmit();
  check(`bound, ${kind}: the typed edit names the binding`, sent.length === 1 && names(sent[0]) === 'due:due' && sent[0].edits[0].old_value === '2027-03-01', JSON.stringify(sent[0]));
  node.receipt({ id: sent[0].id, ok: true });
  check(`bound, ${kind}: the saved value of a person has no source`, notes() === 'loan L-1 ; EUR', notes());
  change(0, '2027-03-09');
  node.shadowRoot.querySelector('form').requestSubmit();
  check(`bound, ${kind}: a later edit does not name the binding`, sent.length === 2 && names(sent[1]) === 'due:', JSON.stringify(sent[1]));
  node.receipt({ id: sent[1].id, ok: true });

  // A new bound value: the edit of the person stays, and the page value is the base of the field.
  change(1, '85');
  const good = node.updateValues({ due: dueOf('2027-04-01'), fee: feeOf('90.00') }, 1);
  check(`bound, ${kind}: an update shows the new value with its source`, good.length === 0 && notes() === `${ORIGIN} ; EUR`, `${good} ${notes()}`);
  check(`bound, ${kind}: an update keeps the edit of the person`, values().includes('85') && !values().includes('90'), values());
  const before = `${values()} ${notes()}`;
  const wrong = [node.updateValues({ due: dueOf('2027-05-01', { label: 'Return date' }) }, 2), node.updateValues({ due: dueOf('soon', { data: 'soon' }) }, 2),
    node.updateValues({ fee: feeOf('1', { data: undefined }) }, 2), node.updateValues({ due: dueOf('2027-05-01', { meaning: 'loan-fee' }) }, 2)];
  check(`bound, ${kind}: a different label, a wrong type and a wrong meaning change nothing`, wrong.every((list) => list.length > 0) && `${values()} ${notes()}` === before, JSON.stringify(wrong));
  node.shadowRoot.querySelector('form').requestSubmit();
  check(`bound, ${kind}: an edit that started before the update has its old value and its binding`, sent.length === 3 && names(sent[2]) === 'fee:fee' && sent[2].edits[0].old_value === 80, JSON.stringify(sent[2]));
  node.action = action;
  check(`bound, ${kind}: a new action binding keeps the bound fields`, node.dataset.state !== 'refused', node.dataset.state);
  node.remove();

  const literal = kitMount(kind, { ...data, ...(card ? { sections: [fill('form-section', { title: 'Loan', lines: [fill('form-line', { field: fill('number-field', { name: 'fee', label: 'Fee', value: 80 }) })] })] }
    : { fields: [fill('number-field', { name: 'fee', label: 'Fee', value: 80 })] }) }, { actor: AUTHOR, parent: stage, values: { fee: feeOf('80.00') }, bound: { 'number-field.value': ['loan-fee'] } });
  check(`bound, ${kind}: a literal is refused and its value does not show`, literal.dataset.state === 'refused' && !literal.shadowRoot.querySelector('mu-number-field'), literal.dataset.state);
  literal.remove();
}

{
  // A single field shows its own binding.
  const values = { fee: { value: '80.00', data: 80, label: 'Fee', meaning: 'loan-fee', unit: 'EUR', citation: { source: 'Fee schedule', locator: 'https://example.org/fees' } } };
  const single = kitMount('number-field', { name: 'fee', value: { bind: 'fee' } }, { values, bound: { 'number-field.value': ['loan-fee'] }, parent: stage });
  const part = (name) => single.shadowRoot.querySelector(`[part="${name}"]`);
  const input = single.shadowRoot.querySelector('input');
  const spoken = () => input.getAttribute('aria-describedby')?.split(' ').map((id) => single.shadowRoot.getElementById(id)?.textContent).join(' ') ?? '';
  check('bound, field: it shows the value, the unit and the source', single.value === 80 && part('unit')?.textContent === 'EUR' && !part('provenance')?.hidden && spoken().includes('Fee schedule'), `${single.value} ${spoken()}`);
  typeIn(input, '81');
  check('bound, field: a value of a person has no source', part('provenance').hidden && part('unit').textContent === 'EUR');
  check('bound, field: an update shows the new value', single.updateValues({ fee: { ...values.fee, value: '90.00', data: 90 } }, 1).length === 0 && single.value === 90 && !part('provenance').hidden, single.value);
  single.remove();
}

{
  const values = { stock: { value: '14', label: 'Stock count', meaning: 'stock-count', source: 'scanner' } };
  const given = (data) => ({ title: 'Shelf B2', facts: [fill('fact', data)] });
  const options = { actor: AUTHOR, values, bound: { 'fact.value': ['stock-count'] } };
  const card = kitMount('card', given({ value: { bind: 'stock' } }), options);
  stage.append(card);
  check('source, card: a bound fact shows its kind', card.shadowRoot.querySelector('[part="bound"] [part="source"]')?.textContent === 'From the scanner', card.shadowRoot.textContent);
  card.remove();
  const forged = kitMount('card', given({ value: { bind: 'stock', source: 'staff' } }), options);
  stage.append(forged);
  check('source, card: a fill that sets a kind is refused', forged.dataset.state === 'refused', forged.dataset.state);
  forged.remove();
}

// The approval confirm and cancel checks moved the focus. Put the Tab start point before the keyboard target.
const keyboardStart = document.createElement('span');
keyboardStart.tabIndex = -1;
target.before(keyboardStart);
keyboardStart.focus();
window.muChecks = { mode, results };
