// In-page checks of the numbers, the dates and the amounts in a locale with its own digits and the direction right to left
// (docs/contracts/locale.md, "Numbers and dates"). tools/browser_check.mjs loads this page in each media mode and reads
// window.muChecks. The expected results come from mohanraj00/mugham#316: a format changes only the text that a person sees, and
// each event, each input and each argument of an action has the raw value.
import { define } from '../../src/components/index.js';
import { bindFollowUp, bindSource, captureReplay, createKit, fill, formatValue, setLocale } from '../../src/kit.js';
import { showReplay } from '../../src/replay/show.js';

setLocale('ar-EG', { timeZone: 'Africa/Cairo' });
define();

const results = [];
const check = (name, ok, detail = '') => results.push({ name: 'formats: ' + name, ok: Boolean(ok), detail: String(detail) });
const stage = document.getElementById('stage');
const { mount } = createKit({ actor: { type: 'agent', id: 'a-garden', name: 'Garden agent' } });
// A direction mark is not visible, and a no-break space looks like a space.
const plain = (text) => text.replace(/[‎‏؜⁦-⁩]/g, '').replace(/[  ]/g, ' ');
const shown = (node) => plain(node?.textContent ?? '');
const part = (node, name) => node.shadowRoot.querySelector(`[part="${name}"]`);
const all = (node, selector) => [...node.shadowRoot.querySelectorAll(selector)];
// A component with a source shows its rows after a promise.
async function ready(node) {
  for (let tries = 0; node.dataset.state === 'loading' && tries < 100; tries += 1) await new Promise((done) => setTimeout(done, 5));
  return node;
}
const same = (name, found, expected) => check(name, JSON.stringify(found) === JSON.stringify(expected), JSON.stringify(found));

const FEE = '١٬٢٣٤٫٥٠ €';
const DUE = '٠١/١٢/٢٠٢٦';
const COLUMNS = [{ name: 'id', type: 'number' }, { name: 'title', type: 'text' }, { name: 'fee', type: 'number', format: 'currency', currency: 'EUR' },
  { name: 'share', type: 'number', format: 'percent' }, { name: 'due', type: 'date' }, { name: 'count', type: 'number' }];
const ROWS = [{ id: 12, title: 'Moss 12', fee: 1234.5, share: 0.07, due: '2026-12-01', count: 1234.5 },
  { id: 7, title: 'Fern', fee: 1e-7, share: null, due: null, count: 3 }];
const NAMES = ['title', 'fee', 'share', 'due', 'count'];
const LABELS = ['Title', 'Fee', 'Share', 'Due', 'Count'];
bindSource(stage, 'trays', { columns: COLUMNS, key: 'id', rows: ROWS });
bindFollowUp(stage, 'explain-fee', { label: 'Explain', template: 'Explain the fee {fee} of {due}.' });

async function tableChecks() {
  const source = { source: 'trays', columns: NAMES, view: { expand: { key: 12 } } };
  const node = await ready(mount('table', { label: 'Trays', columns: LABELS, source, follow_up: { followUp: 'explain-fee', label: 'Explain' } }, { parent: stage }));
  const [first, , second] = all(node, 'tbody tr');
  same('a table shows each source value with the format of its column', [...first.cells].slice(1, 6).map(shown), ['Moss 12', FEE, '٧٪', DUE, '١٢٣٤٫٥']);
  same('a value with an exponent shows the raw text, and an empty cell is empty', [...second.cells].slice(1, 6).map(shown), ['Fern', '1e-7', '', '', '٣']);
  const span = first.cells[2].querySelector('span');
  check('a formatted value has the language and the direction of the locale', span?.getAttribute('lang') === 'ar-EG' && span.getAttribute('dir') === 'rtl'
    && !first.cells[1].querySelector('[lang]'), first.innerHTML);
  same('the details of a row show the same texts', all(node, '.row-details dd').map(shown), ['Moss 12', FEE, '٧٪', DUE, '١٢٣٤٫٥']);
  same('the name of the details button has the key as the page shows it', plain(part(node, 'expand').getAttribute('aria-label')), 'Details for ١٢');
  // Only a press of a person sends a follow-up, so tests/browser/follow-up.mjs presses this button.
  same('the name of a follow-up button has the key as the page shows it', plain(part(node, 'follow-up').getAttribute('aria-label')), 'Explain: ١٢');
  window.muFollowUps = [];
  node.addEventListener('mu-follow-up', (event) => window.muFollowUps.push(event.detail));
  window.muFollowUpButton = () => part(node, 'follow-up');
}

async function groupChecks() {
  const source = { source: 'trays', columns: ['title', 'fee'], view: { group: { column: 'due', collapsed: ['2026-12-01'] } } };
  const node = await ready(mount('table', { label: 'Trays by date', columns: ['Title', 'Fee'], source }, { parent: stage }));
  const groups = () => all(node, '[part="group-toggle"]');
  const labels = groups().map((button) => plain(button.getAttribute('aria-label')));
  check('a group has the formatted value in its name', labels.some((label) => label.includes(DUE)) && labels.some((label) => label.includes('No value')), labels.join(' | '));
  const closed = groups().find((button) => button.getAttribute('aria-expanded') === 'false');
  check('the raw value of the view closes its group', closed && plain(closed.getAttribute('aria-label')).includes(DUE), labels.join(' | '));
  closed?.click();
  await ready(node);
  check('a person opens a group that has a formatted name', groups().every((button) => button.getAttribute('aria-expanded') === 'true'), node.shadowRoot.textContent);
}

async function gridChecks() {
  const column = (key, label, type) => fill('data-grid-column', { key, label, type });
  const bound = await ready(mount('data-grid', { label: 'Tray grid', columns: [column('fee', 'Fee', 'number'), column('due', 'Due', 'date')],
    source: { source: 'trays', columns: ['fee', 'due'] } }, { parent: stage }));
  same('a grid shows each source value with the format of its column', all(bound, 'tbody tr')[0] && [...all(bound, 'tbody tr')[0].children].map(shown), ['١٢', 'Details', FEE, DUE]);
  bound.fill = { ...bound.fill, data: { label: 'Tray grid', columns: [column('fee', 'Fee', 'number')],
    rows: [fill('data-grid-row', { key: 'a1', label: 'Tray A1', cells: [fill('number-cell', { value: 1234.5 })] })] } };
  same('a grid with new rows of a fill does not keep the format of the earlier source', all(bound, 'tbody td').map(shown), ['١٢٣٤٫٥']);

  const node = mount('data-grid', { label: 'Tray plan', columns: [column('count', 'Count', 'number'), column('due', 'Due', 'date')],
    rows: [fill('data-grid-row', { key: 'a1', label: 'Tray A1', cells: [fill('number-cell', { value: 1234.5 }), fill('date-cell', { value: '2026-12-01' })] })] }, { parent: stage,
    action: { tool: 'garden.set_count', arguments: { plan: 'P1' }, title: 'Tray plan', rows: { a1: 'Tray A1' }, columns: { count: { label: 'Count', type: 'number' } } } });
  let sent = null;
  node.addEventListener('mu-action', (event) => { sent = event.detail; });
  const press = (target, key) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const cell = all(node, 'tbody td')[0];
  same('a cell of a fill shows a number with no grouping, and a date', all(node, 'tbody td').map(shown), ['١٢٣٤٫٥', DUE]);
  cell.focus();
  press(cell, 'Enter');
  const editor = node.shadowRoot.querySelector('td input');
  same('the editor of a cell has the raw value', editor?.value, '1234.5');
  editor.value = '2500.25';
  press(editor, 'Enter');
  same('the request of a cell has the raw value', sent?.arguments.value, 2500.25);
  same('the cell shows the new value in the form of the locale', shown(cell.querySelector('[part="value"]')), '٢٥٠٠٫٢٥');
}

async function cardChecks() {
  const labelled = mount('card', { title: 'Tray A1', date: '2026-12-01', date_label: 'Due' }, { parent: stage });
  check('a card shows its date in the form of the locale', shown(labelled.shadowRoot).includes(`Due: ${DUE}`), shown(labelled.shadowRoot));
  const grid = await ready(mount('card-grid', { label: 'Tray cards', labels: ['Title', 'Fee', 'Share'], source: { source: 'trays', columns: ['title', 'fee', 'share'] } }, { parent: stage }));
  const cards = all(grid, 'mu-card').map((card) => shown(card.shadowRoot));
  check('a card grid shows each source value with the format of its column', cards[0]?.includes(FEE) && cards[0].includes('٧٪') && cards[1].includes('1e-7'), cards.join(' | '));
}

async function chartChecks() {
  const chart = (label, names, columns) => ready(mount('chart', { title: label, type: 'bar', units: 'per tray', x_label: 'Tray', y_label: 'Value', labels: names,
    source: { source: 'trays', columns: ['title', ...columns] } }, { parent: stage }));
  const titles = (node) => all(node, '[part="point"] title').map(shown);
  const cells = (node) => [...node.shadowRoot.querySelector('mu-table').shadowRoot.querySelectorAll('tbody td')].map(shown);
  const fee = await chart('Fees', ['Fee'], ['fee']);
  same('the text of a point has the amount with no units, and a raw amount has its currency code', titles(fee), [`Fee, Moss 12: ${FEE}`, 'Fee, Fern: 1e-7 EUR']);
  same('the data table of the chart has the same texts', cells(fee), ['Moss 12', FEE, 'Fern', '1e-7 EUR']);
  const both = await chart('Two values', ['Fee', 'Count'], ['fee', 'count']);
  same('a number with no format keeps the units', titles(both).filter((text) => text.startsWith('Count')), ['Count, Moss 12: ١٢٣٤٫٥ per tray', 'Count, Fern: ٣ per tray']);
  const ends = (node) => [...node.shadowRoot.querySelector('svg').children].filter((item) => item.localName === 'text').slice(0, 2).map(shown);
  same('the ends of the axis have a format only if each series has the same one', [ends(fee), ends(both)], [['٠٫٠٠ €', FEE], ['٠', '١٢٣٤٫٥']]);
  const axis = (node) => shown(node.shadowRoot.querySelector('#chart-title + p'));
  same('the axis title has the units only if a series shows them', [axis(fee), axis(both)], ['Value', 'Value (per tray)']);
}

// A person approves the arguments of an action. Its texts have the raw values, also on a page with formatted columns.
function approvalChecks() {
  const number = (name, label, value) => fill('form-line', { read_only: true, field: fill('number-field', { name, label, value }) });
  const card = mount('form-card', { title: 'Pay the fee', submit_label: 'Pay', sections: [fill('form-section', { title: 'Fee', lines: [number('fee', 'Fee', ROWS[0].fee),
    fill('form-line', { field: fill('field', { name: 'note', label: 'Note', value: 'Monthly' }) })] })] }, { parent: stage,
    action: { tool: 'garden.pay', title: 'Pay the fee', label: 'Pay', arguments: { fee: ROWS[0].fee }, editable: { note: 'Note' } } });
  check('the line of a bound argument shows the raw value', card.shadowRoot.textContent.includes('1234.5') && !shown(card.shadowRoot).includes('١٢٣٤'), card.shadowRoot.textContent);
  const button = mount('action-button', { label: 'Pay' }, { parent: stage, action: { tool: 'garden.pay', label: 'Pay', arguments: { fee: ROWS[0].fee },
    confirm: { message: `Pay ${ROWS[0].fee} EUR?`, label: 'Pay now' } } });
  let sent = null;
  button.addEventListener('mu-action', (event) => { sent = event.detail; });
  part(button, 'button').click();
  check('the confirm text of an action is the text of the page', button.shadowRoot.textContent.includes('Pay 1234.5 EUR?'), button.shadowRoot.textContent);
  part(button, 'accept').click();
  same('the request has the raw argument', sent?.arguments.fee, 1234.5);
}

// The page goes from right to left. The expected key results come from the native slider of the browser and from the visible order.
async function directionChecks() {
  const press = (target, key) => target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  const form = mount('editable-form', { title: 'Tray note', submit_label: 'Save', fields: [
    fill('select-field', { name: 'shelf', label: 'Shelf', choices: ['East', 'West'], value: 'East' }),
    fill('multi-choice-field', { name: 'tags', label: 'Tags', choices: ['Dry', 'Wet', 'Shade', 'Sun', 'Seed', 'Root', 'Leaf', 'Moss'] }),
    fill('range-field', { name: 'water', label: 'Water', minimum: 0, maximum: 10, step: 1, value: 5 }),
    fill('rich-text-field', { name: 'note', label: 'Note' })] }, { parent: stage,
    action: { tool: 'garden.note', title: 'Tray note', label: 'Save', editable: { shelf: 'Shelf', tags: 'Tags', water: 'Water', note: 'Note' } } });
  const field = (name) => form.shadowRoot.querySelector(`mu-${name}`);
  const slider = field('range-field').shadowRoot.querySelector('input[type="range"]');
  const moves = ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].map((key) => {
    press(slider, key);
    return slider.value;
  });
  same('the left key makes the value of a slider larger', moves, ['4', '5', '6', '7', '6']);
  const left = (node) => node.getBoundingClientRect().left;
  const grid = mount('data-grid', { label: 'Three trays', columns: ['a', 'b', 'c'].map((key) => fill('data-grid-column', { key, label: key.toUpperCase(), type: 'text' })),
    rows: [fill('data-grid-row', { key: 'r', label: 'Row', cells: ['one', 'two', 'three'].map((value) => fill('text-cell', { value })) })] }, { parent: stage });
  const buttons = [...field('rich-text-field').shadowRoot.querySelectorAll('[part="toolbar"] button')];
  for (const [name, nodes] of [['a grid', all(grid, 'tbody td')], ['a format toolbar', buttons]]) {
    const found = ['ArrowRight', 'ArrowLeft'].map((key) => {
      nodes[1].focus();
      press(nodes[1], key);
      return Math.sign(left(nodes[1].getRootNode().activeElement) - left(nodes[1]));
    });
    same(`the arrow keys of ${name} go in the visible direction`, found, [1, -1]);
  }
  const style = (node, pseudo) => getComputedStyle(node, pseudo);
  const arrow = style(part(field('select-field'), 'control'), '::after');
  same('the arrow of a select points down', [arrow.borderLeftWidth, arrow.borderRightWidth, arrow.borderBottomWidth], ['0px', '2px', '2px']);
  // A list of more than 7 choices has a popup with a mark for each selected choice.
  const choices = field('multi-choice-field').shadowRoot;
  const input = choices.querySelector('[role="combobox"]');
  input.focus();
  press(input, 'ArrowDown');
  press(input, 'Enter');
  const mark = style(choices.querySelector('[part="option"][aria-selected="true"]'), '::after');
  same('the mark of a selected choice is a check mark', [mark.borderLeftWidth, mark.borderRightWidth, mark.borderBottomWidth], ['0px', '2px', '2px']);
  press(input, 'Escape');
  const text = mount('rich-text', { blocks: [fill('rich-code', { text: 'mix --beds=4.' }), fill('rich-paragraph', { content: [fill('rich-span', { text: 'mix --beds=4.', mark: 'code' })] })] }, { parent: stage });
  same('code goes from left to right', all(text, 'code').map((node) => style(node).direction), ['ltr', 'ltr']);
  same('the plot of a chart goes from left to right', style(stage.querySelector('mu-chart').shadowRoot.querySelector('.plot')).direction, 'ltr');
}

async function replayChecks() {
  const node = await ready(mount('table', { label: 'Stored trays', columns: LABELS, source: { source: 'trays', columns: NAMES } }, { parent: stage }));
  const { errors, record } = captureReplay(node, { versions: { trays: 'v1' } });
  same('a source with a format gives a record', errors, []);
  same('the record has the locale and the format of each column', [record?.locale, record?.sources[0].columns.find(({ name }) => name === 'fee')],
    ['ar-EG', { name: 'fee', type: 'number', format: 'currency', currency: 'EUR' }]);
  same('the record has the raw values', NAMES.map((name) => record?.sources[0].rows[0][name]), ['Moss 12', 1234.5, 0.07, '2026-12-01', 1234.5]);
  // The elements that a chart and a card grid make have the shown texts in their fill.
  for (const [outer, inner] of [['mu-chart', 'mu-table'], ['mu-card-grid', 'mu-card']]) {
    same(`a capture refuses the ${inner} of a ${outer}`, captureReplay(stage.querySelector(outer).shadowRoot.querySelector(inner)).errors,
      [`content.fill: is in the shadow root of ${outer}. Use that element as the target`]);
  }
  const show = async (value, options) => {
    const replay = showReplay(stage, value, options);
    const { shadowRoot } = stage.lastElementChild;
    const table = shadowRoot.querySelector('mu-table');
    if (table) await ready(table);
    const texts = [...(table?.shadowRoot ?? shadowRoot).querySelector('tbody tr').cells].map(shown);
    const details = [...shadowRoot.querySelectorAll('details li')].map(shown);
    replay.remove();
    return { state: replay.state, texts, details };
  };
  // A different stored locale shows in the details, and the values have the locale of the page.
  const full = await show({ ...record, locale: 'de-DE' });
  same('a full replay shows each value in the locale of the page now', [full.state, full.texts.slice(-5)], ['full', ['Moss 12', FEE, '٧٪', DUE, '١٢٣٤٫٥']]);
  check('the details of a record show its locale', full.details.includes('Locale de-DE'), full.details.join(' | '));
  const partial = await show(record, { theme: 'other' });
  const columns = record.sources[0].columns.map(({ name }) => name);
  same('a fill as text shows the raw values, and an amount has its currency code', [partial.state, NAMES.map((name) => partial.texts[columns.indexOf(name)])],
    ['partial', ['Moss 12', '1234.5 EUR', '0.07', '2026-12-01', '1234.5']]);
}

async function run() {
  same('formatValue gives the text that a column shows', plain(formatValue(1234.5, COLUMNS[2])), FEE);
  for (const part of [tableChecks, groupChecks, gridChecks, cardChecks, chartChecks, approvalChecks, directionChecks, replayChecks]) {
    try {
      await part();
    } catch (error) {
      check(`${part.name} ran with no error`, false, error && error.stack);
    }
  }
}

const target = mount('button', { label: 'Keyboard target' }, { parent: document.getElementById('keyboard') });
let presses = 0;
target.addEventListener('mu-press', () => { presses += 1; });
window.muPresses = () => presses;
await run();
// The grid checks moved the focus. Put the Tab start point before the keyboard target.
const start = document.createElement('span');
start.tabIndex = -1;
target.before(start);
start.focus();
window.muChecks = { mode: new URLSearchParams(location.search).get('mode') || 'light', results };
