// A table and a read-only data grid that show a source that the page binds in code (mohanraj00/mugham#278).
// The fixture rows are synthetic. A real page checks the access of the person before its fetch gives the rows.
import { define } from '../../src/components/index.js';
import { bindSource, createKit } from '../../src/kit.js';

define();

const STATUS = ['open', 'overdue', 'returned'];
const TITLES = ['Field guide to moss', 'Tide tables', 'Bread at home', 'Night birds', 'River maps', 'Clay pots',
  'Stars in winter', 'Garden soil', 'Old bridges', 'Paper boats', 'Wild bees', 'Rain gauges'];
const pad = (value) => String(value).padStart(2, '0');
const ROWS = Array.from({ length: 36 }, (_, index) => ({
  id: `L-${pad(index + 1)}`,
  title: `${TITLES[index % TITLES.length]}, copy ${Math.floor(index / TITLES.length) + 1}`,
  due: `2026-05-${pad(((index * 5) % 28) + 1)}`,
  status: STATUS[(index * 7) % 3],
  fee: ((index * 3) % 4) * 0.5,
}));

let fetches = 0;
const shown = document.querySelector('#fetches');
const root = document.querySelector('#loans');
const { errors } = bindSource(root, 'loans', {
  columns: [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'due', type: 'date' },
    { name: 'status', type: 'enum', values: STATUS }, { name: 'fee', type: 'number' }],
  key: 'id',
  fetch: async () => {
    fetches += 1;
    shown.textContent = `The page fetched the rows ${fetches === 1 ? 'one time' : `${fetches} times`}: one time for each component.`;
    return ROWS;
  },
});
if (errors.length) throw new Error(errors.join('; '));

const actor = { type: 'agent', id: 'loans-agent' };
const { outer, fill } = createKit({ actor });
const table = document.querySelector('mu-table');
table.actor = actor;
table.fill = outer('table', {
  label: 'Loans',
  columns: ['Title', 'Due', 'Status', 'Fee'],
  source: { source: 'loans', columns: ['title', 'due', 'status', 'fee'], view: { sort: { column: 'due', order: 'ascending' } } },
});
const grid = document.querySelector('mu-data-grid');
grid.actor = actor;
const column = (key, label, type, more = {}) => fill('data-grid-column', { key, label, type, ...more });
grid.fill = outer('data-grid', {
  label: 'Overdue loans',
  columns: [column('title', 'Title', 'text'), column('due', 'Due', 'date'), column('status', 'Status', 'choice', { choices: STATUS })],
  source: { source: 'loans', columns: ['title', 'due', 'status'], view: { filter: { column: 'status', equals: 'overdue' }, page: { size: 10, index: 0 } } },
});
