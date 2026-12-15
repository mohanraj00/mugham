// A table, a data grid, a chart and a card grid that show a source that the page bound in code (mohanraj00/mugham#278).
// Expected results come from catalog/table.json, catalog/data-grid.json, catalog/chart.json, catalog/card-grid.json and
// docs/guides/adaptive.md. All data is synthetic.
import { define } from '../../src/components/index.js';
import { bindSource } from '../../src/kit.js';

define();
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: Boolean(ok), detail: String(detail) });
const AUTHOR = { type: 'agent', id: 'agent-check' };
const STATUS = ['open', 'late', 'returned'];
const COLUMNS = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'due', type: 'date' },
  { name: 'status', type: 'enum', values: STATUS }, { name: 'fee', type: 'number' }];
const pad = (value) => String(value).padStart(2, '0');
const ROWS = Array.from({ length: 30 }, (_, index) => ({ id: `L-${pad(index + 1)}`, title: `Loan ${pad(index + 1)}`,
  due: `2026-12-${pad(((index * 7) % 28) + 1)}`, status: STATUS[index % 3], fee: index % 5 }));
const stage = document.getElementById('stage');
const page = document.createElement('section');
const other = document.createElement('section');
stage.append(page, other);
let fetches = 0;
const bound = bindSource(page, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => { fetches += 1; return ROWS; } });
check('source: the page binds a source in code', bound.errors.length === 0 && bound.source.key === 'id', bound.errors);
bindSource(page, 'notes', { columns: [{ name: 'title', type: 'text' }], rows: [{ title: 'Note one' }] });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_COLUMNS = [{ name: 'month', type: 'text' }, { name: 'loans', type: 'number' }, { name: 'late', type: 'number' },
  { name: 'flag', type: 'boolean' }];
bindSource(page, 'monthly', { columns: MONTH_COLUMNS,
  rows: MONTHS.map((month, index) => ({ month, loans: 10 + ((index * 5) % 12), late: index % 4, flag: index % 2 === 0 })) });
bindSource(page, 'gaps', { columns: MONTH_COLUMNS, rows: [{ month: 'Jan', loans: 4, late: 1, flag: true }, { month: 'Feb', loans: 5, late: null, flag: false }] });
bindSource(page, 'huge', { columns: MONTH_COLUMNS, rows: [{ month: 'Jan', loans: 1e308, late: 1e308, flag: true }] });
bindSource(page, 'largest', { columns: MONTH_COLUMNS, rows: [{ month: 'Jan', loans: 4, late: Number.MAX_VALUE, flag: true }] });
bindSource(page, 'bound', { columns: MONTH_COLUMNS, rows: [{ month: 'Jan', loans: 1e12, late: 1e12, flag: true },
  { month: 'Feb', loans: -1e12, late: -1e12, flag: false }] });

const wait = async (test) => {
  for (let i = 0; i < 100 && !test(); i += 1) await new Promise((done) => setTimeout(done, 20));
  return test();
};
const refusals = new Map();
function mount(name, data, parent = page) {
  const node = document.createElement(`mu-${name}`);
  node.actor = AUTHOR;
  node.addEventListener('mu-refused', (event) => refusals.set(node, event.detail.errors));
  parent.append(node);
  node.fill = { component: name, version: '1.1.0', data, slots: { authorship: AUTHOR } };
  return node;
}
const SOURCE = { source: 'loans', columns: ['title', 'due', 'status'] };
const TABLE = { label: 'Loans', columns: ['Title', 'Due', 'Status'], source: SOURCE };
const rows = (node) => [...node.shadowRoot.querySelectorAll('tbody tr')].map((tr) => [...tr.cells].map((td) => td.textContent));
const status = (node) => node.shadowRoot.querySelector('[part="view-status"]').textContent;
const refused = (node, text) => node.dataset.state === 'refused' && (refusals.get(node) ?? []).some((error) => error.includes(text));

async function tableChecks() {
  const table = mount('table', TABLE);
  check('table: a source fill waits in the loading state', table.dataset.state === 'loading', table.dataset.state);
  await wait(() => table.dataset.state === 'default');
  const before = JSON.stringify(table.fill);
  check('table: the bound rows show in pages of 25', rows(table).length === 25 && rows(table)[0].join('|') === 'Loan 01|2026-12-01|open'
    && status(table) === 'Rows 1 to 25 of 30. Page 1 of 2.', status(table));
  const next = table.shadowRoot.querySelector('[part="page-next"]');
  next.focus();
  next.click();
  check('table: Next page shows the last rows and keeps the focus', rows(table).length === 5 && status(table) === 'Rows 26 to 30 of 30. Page 2 of 2.'
    && table.shadowRoot.activeElement === next && next.getAttribute('aria-disabled') === 'true', status(table));
  const due = table.shadowRoot.querySelectorAll('th button')[1];
  due.click();
  const dates = rows(table).map((row) => row[1]);
  check('table: a header sorts the source and goes to the first page', due.closest('th').getAttribute('aria-sort') === 'ascending'
    && dates.every((date, index) => index === 0 || dates[index - 1] <= date) && status(table).startsWith('Rows 1 to 25'), dates.slice(0, 3));
  const filter = table.shadowRoot.querySelector('[part="filter"]');
  filter.value = 'late';
  filter.dispatchEvent(new Event('change'));
  check('table: the status filter shows only late loans', rows(table).length === 10 && rows(table).every((row) => row[2] === 'late'), rows(table).length);
  check('table: a view change fetches no rows again and does not change the fill', fetches === 1 && JSON.stringify(table.fill) === before, fetches);

  // A source bound on the page is not visible under a different root.
  const away = mount('table', TABLE, other);
  await wait(() => away.dataset.state === 'refused');
  check('table: a source bound under a different root is not visible', refused(away, 'data.source.source: no source with the name "loans" is bound above this element'),
    refusals.get(away));
  // The element looks for the source again when it moves. A new fill shows it.
  page.append(away);
  away.fill = { component: 'table', version: '1.1.0', data: TABLE, slots: { authorship: AUTHOR } };
  await wait(() => away.dataset.state === 'default');
  check('table: a moved element finds the source above its new place', away.dataset.state === 'default' && rows(away).length === 25, away.dataset.state);
  const moved = mount('table', TABLE);
  await wait(() => moved.dataset.state === 'default');
  other.append(moved);
  await wait(() => moved.dataset.state === 'refused');
  check('table: an element that moves away from its source is refused', refused(moved, 'is bound above this element'), refusals.get(moved));

  const unknown = mount('table', { ...TABLE, columns: ['Title', 'Shelf'], source: { source: 'loans', columns: ['title', 'shelf'] } });
  await wait(() => unknown.dataset.state === 'refused');
  check('table: an unknown column is refused', refused(unknown, 'shelf'), refusals.get(unknown));
  const both = mount('table', { ...TABLE, rows: [] });
  check('table: a fill with rows and a source is refused', refused(both, 'data: give exactly one of the fields rows and source'), refusals.get(both));
  const neither = mount('table', { label: 'Loans', columns: ['Title'] });
  check('table: a fill with no rows and no source is refused', refused(neither, 'data: give exactly one of the fields rows and source'), refusals.get(neither));
  const group = mount('table', { ...TABLE, source: { ...SOURCE, view: { group: { column: 'shelf' } } } });
  check('table: an unknown group column is refused', refused(group, 'data.source.view.group.column: the source loans has no column "shelf"'), refusals.get(group));
  check('table: an earlier fill without the new operations keeps its controls',
    !table.shadowRoot.querySelector('[part="group"], [part="expand"], [part="group-toggle"]'));
  const formula = mount('table', { ...TABLE, source: { ...SOURCE, view: { filter: { column: 'title', equals: '=SUM(A1:A9)' } } } });
  check('table: a formula in a view value is refused', refused(formula, 'looks like an expression'), refusals.get(formula));
  const count = mount('table', { ...TABLE, columns: ['Title'] });
  check('table: the labels and the source columns have the same count', refused(count, 'data.columns: the column count'), refusals.get(count));
}

// A new fill with a new source removes the controls of the earlier view at once, and a late result of an earlier
// open never comes back. The page releases the slow fetch only after the next open.
async function staleChecks() {
  let release;
  const held = new Promise((done) => { release = done; });
  const SLOW = ROWS.map((row) => ({ ...row, title: row.title.replace('Loan', 'Slow') }));
  const slowSignals = [];
  bindSource(page, 'slow', { columns: COLUMNS, key: 'id', fetch: async ({ signal }) => { slowSignals.push(signal); await held; return SLOW; } });
  const errors = [];
  const caught = (event) => errors.push(String(event.message ?? event.error));
  window.addEventListener('error', caught);
  const table = mount('table', TABLE);
  await wait(() => table.dataset.state === 'default');
  const oldNext = table.shadowRoot.querySelector('[part="page-next"]');
  const oldFilter = table.shadowRoot.querySelector('[part="filter"]');
  table.fill = { component: 'table', version: '1.1.0', data: { ...TABLE, source: { ...SOURCE, source: 'slow' } }, slots: { authorship: AUTHOR } };
  const controls = table.shadowRoot.querySelectorAll('[part="view-controls"] select, [part="view-controls"] button').length;
  check('table: a new source removes the controls of the earlier view at once', table.dataset.state === 'loading' && controls === 0
    && status(table) === 'Loading the rows.', `${table.dataset.state} ${controls} ${status(table)}`);
  oldNext.click();
  oldFilter.value = 'late';
  oldFilter.dispatchEvent(new Event('change'));
  check('table: a control of the earlier view does nothing and throws no error', errors.length === 0, errors);
  // A second fill of the slow source with a new view waits on the same pending fetch.
  const sorted = { ...SOURCE, source: 'slow', view: { sort: { column: 'due', order: 'descending' } } };
  table.fill = { component: 'table', version: '1.1.0', data: { ...TABLE, source: sorted }, slots: { authorship: AUTHOR } };
  // A second fill of the slow source calls the fetch of the page again and cancels the earlier open.
  await wait(() => slowSignals.length === 2);
  check('table: a new open fetches again and cancels the earlier open', slowSignals.length === 2 && slowSignals[0].aborted
    && !slowSignals[1].aborted, slowSignals.map((signal) => signal.aborted));
  const late = { ...SOURCE, view: { filter: { column: 'status', equals: 'late' } } };
  table.fill = { component: 'table', version: '1.1.0', data: { ...TABLE, source: late }, slots: { authorship: AUTHOR } };
  await wait(() => table.dataset.state === 'default');
  release();
  await held;
  await new Promise((done) => setTimeout(done, 100));
  window.removeEventListener('error', caught);
  check('table: a late result of an earlier open does not come back', table.dataset.state === 'default' && rows(table).length === 10
    && rows(table).every((row) => row[0].startsWith('Loan') && row[2] === 'late'), rows(table).slice(0, 2));
}

// An element that moves under another root with the same source name shows no row of the earlier root while the
// rows of the new root load.
async function moveChecks() {
  let release;
  const held = new Promise((done) => { release = done; });
  const away = document.createElement('section');
  stage.append(away);
  const OTHER = ROWS.map((row) => ({ ...row, title: row.title.replace('Loan', 'Other') }));
  let awayFetches = 0;
  bindSource(away, 'loans', { columns: COLUMNS, key: 'id', fetch: async () => { awayFetches += 1; await held; return OTHER; } });
  bindSource(away, 'monthly', { columns: MONTH_COLUMNS, fetch: async () => { await held; return [{ month: 'Jan', loans: 1, late: 0, flag: true }]; } });
  const shown = (node) => node.shadowRoot.querySelectorAll('tbody tr').length;
  const table = mount('table', TABLE);
  await wait(() => table.dataset.state === 'default');
  away.append(table);
  check('table: a move to another root shows no row of the earlier root while the rows load',
    table.dataset.state === 'loading' && shown(table) === 0, `${table.dataset.state} ${shown(table)}`);
  const grid = mount('data-grid', GRID);
  await wait(() => grid.dataset.state === 'default');
  away.append(grid);
  check('grid: a move to another root shows no row of the earlier root while the rows load',
    grid.dataset.state === 'loading' && shown(grid) === 0, `${grid.dataset.state} ${shown(grid)}`);
  const chart = mount('chart', CHART);
  await wait(() => chart.dataset.state === 'default');
  away.append(chart);
  check('chart: a move to another root shows no point of the earlier root while the rows load',
    chart.dataset.state === 'loading' && !chart.shadowRoot.querySelector('[part="point"]'), chart.dataset.state);
  const cards = mount('card-grid', CARDS);
  await wait(() => cards.dataset.state === 'default');
  away.append(cards);
  check('card-grid: a move to another root shows no card of the earlier root while the rows load',
    cards.dataset.state === 'loading' && !cards.shadowRoot.querySelector('mu-card'), cards.dataset.state);
  release();
  await wait(() => table.dataset.state === 'default' && grid.dataset.state === 'default');
  check('table: the rows of the new root show after the fetch', rows(table)[0]?.[0] === 'Other 01', rows(table)[0]);
  check('table, grid and card-grid: a move opens the source again with one new fetch each', awayFetches === 3, awayFetches);
  away.remove();
}

async function removeChecks() {
  const signals = [];
  bindSource(page, 'pending', { columns: COLUMNS, key: 'id', fetch: ({ signal }) => {
    signals.push(signal);
    // A page fetch that stops on the abort, as the guide asks.
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
  } });
  const source = { ...SOURCE, source: 'pending' };
  const table = mount('table', { ...TABLE, source });
  const grid = mount('data-grid', { ...GRID, source });
  const cards = mount('card-grid', { ...CARDS, source });
  await wait(() => signals.length === 3);
  table.remove();
  grid.remove();
  cards.remove();
  check('table, grid and card-grid: a removal aborts the pending fetch', signals.length === 3
    && signals.every((signal) => signal.aborted), signals.map((signal) => signal.aborted));
  const monthly = [];
  bindSource(page, 'monthly_pending', { columns: MONTH_COLUMNS, fetch: ({ signal }) => {
    monthly.push(signal);
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
  } });
  const chart = mount('chart', { ...CHART, source: { ...CHART.source, source: 'monthly_pending' } });
  await wait(() => monthly.length === 1);
  chart.remove();
  check('chart: a removal aborts the pending fetch', monthly[0]?.aborted === true, monthly.length);
  page.append(table);
  await wait(() => signals.length === 4);
  check('table: a connect after a removal opens the source again', signals.length === 4 && !signals[3].aborted
    && table.dataset.state === 'loading', `${signals.length} ${table.dataset.state}`);
  table.remove();
  check('table: a second removal aborts the new fetch', signals[3]?.aborted === true, signals.length);
  // A removal of an element with no source, or with a shown view, does nothing and throws no error.
  const errors = [];
  const caught = (event) => errors.push(String(event.message ?? event.error));
  window.addEventListener('error', caught);
  const plain = mount('table', { label: 'Plain', columns: ['Title'], rows: [] });
  plain.remove();
  page.append(plain);
  const shown = mount('table', TABLE);
  await wait(() => shown.dataset.state === 'default');
  const fetched = fetches;
  shown.remove();
  page.append(shown);
  await wait(() => shown.dataset.state === 'default');
  window.removeEventListener('error', caught);
  check('table: a removal with no source or with a shown view throws no error', errors.length === 0
    && plain.dataset.state === 'empty', `${errors} ${plain.dataset.state}`);
  check('table: a shown view stays after a removal and a connect, with no new fetch', fetches === fetched
    && rows(shown)[0]?.[0] === 'Loan 01', `${fetches - fetched} ${rows(shown)[0]}`);
  plain.remove();
  shown.remove();
}

const column = (key, label, type, more = {}) => ({ component: 'data-grid-column', version: '1.0.0', data: { key, label, type, ...more } });
const GRID = { label: 'Loans', columns: [column('title', 'Title', 'text'), column('due', 'Due', 'date'),
  column('status', 'Status', 'choice', { choices: STATUS })], source: SOURCE };

async function gridChecks() {
  const grid = mount('data-grid', GRID);
  await wait(() => grid.dataset.state === 'default');
  const root = grid.shadowRoot;
  const first = root.querySelector('tbody tr');
  check('grid: the bound rows show with the key as the row header', root.querySelectorAll('tbody tr').length === 25
    && first.querySelector('th').textContent === 'L-01' && first.querySelector('td').textContent === 'Loan 01', first?.textContent);
  check('grid: each cell of a source grid is read-only', [...root.querySelectorAll('td[part="cell"]')].every((td) => td.getAttribute('aria-readonly') === 'true'));
  const cell = root.querySelector('td[part="cell"]');
  cell.focus();
  cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
  check('grid: Enter on a source cell opens no editor', !root.querySelector('[part="editor"]')
    && root.querySelector('[part="status"]').textContent === 'This cell is read-only.');
  const sort = root.querySelector('[part="sort"]');
  const fetched = fetches;
  sort.value = JSON.stringify(['due', 'descending']);
  sort.dispatchEvent(new Event('change'));
  const dates = [...root.querySelectorAll('tbody tr')].map((tr) => tr.cells[2].textContent);
  check('grid: the sort select sorts the source', dates.every((date, index) => index === 0 || dates[index - 1] >= date), dates.slice(0, 3));
  check('grid: a view change of the grid fetches no rows again', fetches === fetched, fetches - fetched);

  const typed = mount('data-grid', { ...GRID, columns: [column('title', 'Title', 'number'), GRID.columns[1], GRID.columns[2]] });
  await wait(() => typed.dataset.state === 'refused');
  check('grid: a column type must agree with the source column', refused(typed, 'the source column title has the type text'), refusals.get(typed));
  const choices = mount('data-grid', { ...GRID, columns: [GRID.columns[0], GRID.columns[1], column('status', 'Status', 'choice', { choices: ['open', 'late'] })] });
  await wait(() => choices.dataset.state === 'refused');
  check('grid: the choices must be the values of the enum column', refused(choices, 'must be the values of the source column status'), refusals.get(choices));
  // A new fill with the same source and a changed column gets the check again: when the view is open, and while
  // the fetch is pending.
  const gridFill = (data) => ({ component: 'data-grid', version: '1.1.0', data, slots: { authorship: AUTHOR } });
  const badTitle = [column('title', 'Title', 'number'), GRID.columns[1], GRID.columns[2]];
  const reused = mount('data-grid', GRID);
  await wait(() => reused.dataset.state === 'default');
  reused.fill = gridFill({ ...GRID, columns: badTitle });
  await wait(() => reused.dataset.state === 'refused');
  check('grid: a new fill with the same source and a wrong column type is refused', refused(reused, 'the source column title has the type text'),
    refusals.get(reused));
  let release;
  const held = new Promise((done) => { release = done; });
  bindSource(page, 'held', { columns: COLUMNS, key: 'id', fetch: async () => { await held; return ROWS; } });
  const heldGrid = { ...GRID, source: { ...SOURCE, source: 'held' } };
  const waiting = mount('data-grid', heldGrid);
  waiting.fill = gridFill({ ...heldGrid, columns: badTitle });
  release();
  await wait(() => waiting.dataset.state === 'refused');
  check('grid: a changed column is refused while the same source opens', refused(waiting, 'the source column title has the type text'),
    refusals.get(waiting));
  const keyless = mount('data-grid', { label: 'Notes', columns: [column('title', 'Title', 'text')], source: { source: 'notes', columns: ['title'] } });
  await wait(() => keyless.dataset.state === 'refused');
  check('grid: a source grid needs a source with a key column', refused(keyless, 'needs a source with a key column'), refusals.get(keyless));
  const order = mount('data-grid', { ...GRID, columns: [GRID.columns[1], GRID.columns[0], GRID.columns[2]] });
  check('grid: the column keys are the source columns in their order', refused(order, 'must be the source column title'), refusals.get(order));
  const edit = mount('data-grid', GRID);
  await wait(() => edit.dataset.state === 'default');
  edit.action = { tool: 'loans.set_cell', arguments: { list_id: 'S-1' }, title: 'Loans', rows: { 'L-01': 'L-01' },
    columns: { title: { label: 'Title', type: 'text' } } };
  check('grid: a source grid with an action binding is refused', refused(edit, 'a grid with a source is read-only'), refusals.get(edit));
}

const CHART = { title: 'Loans each month', type: 'bar', units: 'loans', x_label: 'Month', y_label: 'Loans',
  source: { source: 'monthly', columns: ['month', 'loans', 'late'] }, labels: ['All loans', 'Late loans'] };
const plotted = (node) => [...(node.shadowRoot.querySelector('mu-table')?.shadowRoot.querySelectorAll('tbody tr') ?? [])]
  .map((tr) => tr.cells[0].textContent);

async function chartChecks() {
  const chart = mount('chart', CHART);
  check('chart: a source fill waits in the loading state', chart.dataset.state === 'loading', chart.dataset.state);
  await wait(() => chart.dataset.state === 'default');
  const before = JSON.stringify(chart.fill);
  check('chart: each row of the source is a category', plotted(chart).join() === MONTHS.join()
    && chart.shadowRoot.querySelector('mu-table').fill.data.columns.join() === 'Month,All loans,Late loans', plotted(chart));
  const sort = chart.shadowRoot.querySelector('[part="sort"]');
  sort.value = JSON.stringify(['loans', 'descending']);
  sort.dispatchEvent(new Event('change'));
  const values = chart.shadowRoot.querySelector('mu-table').fill.data.rows.map((row) => Number.parseFloat(row.data.cells[1]));
  check('chart: the sort select orders the categories', values.every((value, index) => index === 0 || values[index - 1] >= value)
    && JSON.stringify(chart.fill) === before, values.slice(0, 3));
  const paged = mount('chart', { ...CHART, source: { ...CHART.source, view: { page: { size: 5, index: 0 } } } });
  await wait(() => paged.dataset.state === 'default');
  paged.shadowRoot.querySelector('[part="page-next"]').click();
  check('chart: the page buttons show the next categories', plotted(paged).join() === 'Jun,Jul,Aug,Sep,Oct'
    && status(paged) === 'Rows 6 to 10 of 12. Page 2 of 3.', status(paged));
  const empty = mount('chart', { ...CHART, source: { ...CHART.source, view: { filter: { column: 'month', equals: 'Never' } } } });
  await wait(() => empty.dataset.state === 'empty');
  check('chart: a view with no rows shows the empty text', !empty.shadowRoot.querySelector('[part="empty"]').hidden
    && !empty.shadowRoot.querySelector('[part="chart"]'), empty.dataset.state);

  const text = mount('chart', { ...CHART, source: { source: 'monthly', columns: ['month', 'loans', 'flag'] } });
  await wait(() => text.dataset.state === 'refused');
  check('chart: a series column must be a number column', refused(text, 'a series needs a number column'), refusals.get(text));
  const gaps = mount('chart', { ...CHART, source: { ...CHART.source, source: 'gaps' } });
  await wait(() => gaps.dataset.state === 'refused');
  check('chart: a series cell with no value is refused', refused(gaps, 'has no value in the series column late'), refusals.get(gaps));
  // The values of a source series obey the limits of a chart-series fill (-1e12 to 1e12).
  const huge = mount('chart', { ...CHART, type: 'stacked_bar', source: { ...CHART.source, source: 'huge' } });
  await wait(() => huge.dataset.state === 'refused');
  check('chart: two stacked series of 1e308 are refused, with no plot', refused(huge, 'the series column loans')
    && refused(huge, 'the series column late') && refused(huge, 'more than the maximum 1000000000000')
    && !huge.shadowRoot.querySelector('[part="chart"]'), refusals.get(huge));
  const largest = mount('chart', { ...CHART, type: 'stacked_bar', source: { ...CHART.source, source: 'largest' } });
  await wait(() => largest.dataset.state === 'refused');
  check('chart: a series value of Number.MAX_VALUE is refused, with no plot', refused(largest, 'the series column late')
    && !largest.shadowRoot.querySelector('[part="chart"]'), refusals.get(largest));
  const bound = mount('chart', { ...CHART, type: 'stacked_bar', source: { ...CHART.source, source: 'bound' } });
  await wait(() => bound.dataset.state === 'default');
  check('chart: series values at the limits plot', bound.dataset.state === 'default'
    && bound.shadowRoot.querySelector('[part="chart"]') !== null && plotted(bound).join() === 'Jan,Feb', bound.dataset.state);
  const large = mount('chart', { ...CHART, source: { ...CHART.source, view: { page: { size: 60, index: 0 } } } });
  check('chart: a page of more than 50 categories is refused', refused(large, 'a chart shows 50 categories at most'), refusals.get(large));
  const categories = mount('chart', { ...CHART, categories: ['Jan'] });
  check('chart: a source chart takes no categories', refused(categories, 'takes its categories from the source'), refusals.get(categories));
  const labels = mount('chart', { ...CHART, labels: ['All loans'] });
  check('chart: the fill check counts the series labels', refused(labels, 'data.labels: must have 2 items'), refusals.get(labels));
}

const CARDS = { label: 'Loans', source: SOURCE, labels: ['Title', 'Due', 'Status'] };
const cards = (node) => [...node.shadowRoot.querySelectorAll('mu-card')].map((card) => card.fill.data);

async function cardGridChecks() {
  const fetched = fetches;
  const grid = mount('card-grid', CARDS);
  check('cards: a source fill waits in the loading state', grid.dataset.state === 'loading', grid.dataset.state);
  await wait(() => grid.dataset.state === 'default');
  const first = cards(grid)[0];
  check('cards: each row is a card with a title and facts', cards(grid).length === 25 && first.title === 'Loan 01'
    && first.facts.map((fact) => `${fact.data.label}=${fact.data.value}`).join() === 'Due=2026-12-01,Status=open', JSON.stringify(first));
  const filter = grid.shadowRoot.querySelector('[part="filter"]');
  filter.value = 'late';
  filter.dispatchEvent(new Event('change'));
  check('cards: the status filter shows only late loans', cards(grid).length === 10
    && cards(grid).every((card) => card.facts[1].data.value === 'late'), cards(grid).length);
  check('cards: a view change fetches no rows again', fetches === fetched + 1, fetches - fetched);
  const controls = mount('card-grid', { ...CARDS, collapse_controls: true });
  check('cards: a source grid has no collapse controls', refused(controls, 'has no collapse controls'), refusals.get(controls));
  const missing = mount('card-grid', { label: 'Loans', source: SOURCE });
  check('cards: the fill check needs a label for each column', refused(missing, 'data.labels: give 3 items'), refusals.get(missing));
}

// A citation for each cell of a column (docs/guides/adaptive.md, "Cite a cell of a source", mohanraj00/mugham#353).
// 25 fees: 22 from the fee schedule, 3 from a later notice. The fee of F-25 has no citation.
const SCHEDULE = { source: 'Synthetic fee schedule', locator: 'https://example.org/fees' };
const NOTICE = { source: 'Synthetic fee notice', locator: 'https://example.org/fees/notice' };
const FEES = Array.from({ length: 25 }, (_, index) => ({ id: `F-${pad(index + 1)}`, item: `Fee ${pad(index + 1)}`, fee: index + 1,
  fee_source: index === 24 ? null : [3, 8, 13].includes(index) ? 'notice' : 'schedule' }));
bindSource(page, 'fees', { columns: [{ name: 'id', type: 'text' }, { name: 'item', type: 'text' },
  { name: 'fee', type: 'number', citation: 'fee_source' }, { name: 'fee_source', type: 'text' }], key: 'id',
citations: { schedule: SCHEDULE, notice: NOTICE }, rows: FEES });

async function citeChecks() {
  const table = mount('table', { label: 'Fees', columns: ['Item', 'Fee'], source: { source: 'fees', columns: ['item', 'fee'], view: { page: { size: 25, index: 0 } } } });
  await wait(() => table.dataset.state === 'default');
  const root = table.shadowRoot;
  const buttons = () => [...root.querySelectorAll('[part="cite"]')];
  const named = (name) => buttons().find((button) => button.getAttribute('aria-label') === name);
  const panel = root.querySelector('[part="cite-panel"]');
  const names = buttons().map((button) => button.getAttribute('aria-label'));
  check('cite: each cited cell of 25 rows has a Source button with the column and the row in its name', names.length === 24
    && names[0] === 'Source of Fee, F-01' && names[23] === 'Source of Fee, F-24' && !names.includes('Source of Fee, F-25')
    && buttons().every((button) => button.localName === 'button' && button.type === 'button' && button.tabIndex === 0 && button.textContent === 'Source'),
  names.slice(0, 2));
  check('cite: a cell with no citation and a column with no citation show no button', !rows(table)[24][1].includes('Source')
    && !rows(table)[0][0].includes('Source') && panel.hidden, rows(table)[24]);
  const fourth = named('Source of Fee, F-04');
  fourth.click();
  const shown = () => [...panel.querySelectorAll('p')].map((node) => node.textContent);
  check('cite: a press opens the citation of the cell below the table, and the focus goes to it', !panel.hidden
    && root.activeElement === panel && fourth.getAttribute('aria-expanded') === 'true' && panel.getAttribute('aria-label') === 'Source of Fee, F-04'
    && JSON.stringify(shown()) === JSON.stringify(['Source of Fee, F-04', 'Source: Synthetic fee notice', 'https://example.org/fees/notice']), shown());
  let opened = null;
  table.addEventListener('mu-open', (event) => { opened = event.detail.locator; event.preventDefault(); }, { once: true });
  panel.querySelector('[part="open"]').click();
  check('cite: Open source sends the locator of the cell', opened === 'https://example.org/fees/notice', opened);
  // A sort by fee, high to low, moves the rows. The citation stays with its cell, and the open citation stays open.
  const header = root.querySelectorAll('th button')[1];
  header.click();
  header.click();
  const after = named('Source of Fee, F-04');
  const row = after?.closest('tr');
  check('cite: a sort keeps the citation with its cell and keeps the citation open', rows(table)[0][0] === 'Fee 25'
    && row?.cells[0].textContent === 'Fee 04' && after.getAttribute('aria-expanded') === 'true' && !panel.hidden, rows(table)[0]);
  panel.querySelector('[part="cite-close"]').click();
  check('cite: Close source closes the citation and gives the focus back to its button', panel.hidden && panel.childElementCount === 0
    && root.activeElement === after && after.getAttribute('aria-expanded') === 'false', root.activeElement?.getAttribute('aria-label'));
  const first = named('Source of Fee, F-01');
  first.click();
  named('Source of Fee, F-02').click();
  check('cite: one citation is open at a time', first.getAttribute('aria-expanded') === 'false' && panel.getAttribute('aria-label') === 'Source of Fee, F-02'
    && shown()[1] === 'Source: Synthetic fee schedule', panel.getAttribute('aria-label'));
  named('Source of Fee, F-02').click();
  check('cite: a second press of the same button closes the citation', panel.hidden, panel.hidden);
  // A page change removes the row of the open citation from the view. Close source then gives the focus to the table.
  const paged = mount('table', { label: 'Fees by page', columns: ['Item', 'Fee'], source: { source: 'fees', columns: ['item', 'fee'], view: { page: { size: 10, index: 0 } } } });
  await wait(() => paged.dataset.state === 'default');
  const pagedRoot = paged.shadowRoot;
  const pagedPanel = pagedRoot.querySelector('[part="cite-panel"]');
  [...pagedRoot.querySelectorAll('[part="cite"]')].find((button) => button.getAttribute('aria-label') === 'Source of Fee, F-01').click();
  pagedRoot.querySelector('[part="page-next"]').click();
  await wait(() => rows(paged)[0]?.[0] === 'Fee 11');
  const stays = !pagedPanel.hidden;
  pagedPanel.querySelector('[part="cite-close"]').click();
  const group = pagedRoot.querySelector('div[part="table"]');
  check('cite: when a view change removes the row of the open citation, Close source gives the focus to the table', stays && pagedPanel.hidden
    && pagedRoot.activeElement === group && group.getAttribute('role') === 'group', pagedRoot.activeElement?.outerHTML?.slice(0, 80));
  paged.remove();
}

try {
  await tableChecks();
  await staleChecks();
  await gridChecks();
  await chartChecks();
  await cardGridChecks();
  await citeChecks();
  await moveChecks();
  await removeChecks();
} catch (error) {
  check('source: the checks ran to the end', false, error?.stack ?? error);
}
// These checks moved the focus. Move the start point of Tab to the top of the page, before the keyboard target.
const top = document.createElement('span');
top.tabIndex = -1;
document.getElementById('keyboard').before(top);
top.focus();
top.blur();
// The runner sends real Tab, Enter and Space keys to this target.
const target = document.createElement('mu-button');
target.fill = { component: 'button', version: '1.0.0', data: { label: 'Keyboard target' } };
let presses = 0;
target.addEventListener('mu-press', () => { presses += 1; });
document.getElementById('keyboard').append(target);
window.muPresses = () => presses;
window.muChecks = { mode: new URLSearchParams(location.search).get('mode') ?? 'light', results };
