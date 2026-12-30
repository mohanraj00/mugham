// A synthetic toy shop with the row layout of catalog/table.json, for the checks of tests/browser/table-rows.js.
import { define } from '../../src/components/index.js';
import { bindFollowUp, bindSource } from '../../src/kit.js';

define();
const AUTHOR = { type: 'agent', id: 'agent-row-check' };
const stage = document.getElementById('stage');
const COLUMNS = ['Product', 'Shelf', 'Count', 'Supplier', 'Next delivery'];
const row = (cells, status) => ({ component: 'table-row', version: '1.0.0', data: { cells, ...(status ? { status } : {}) } });
const ROWS = [
  row(['Wooden train', 'B2', '12', 'North Toys', '2027-01-12'], 'In stock'),
  row(['Kite', 'A1', '3', '', '2027-02-01'], 'Low'),
  row(['Puzzle', 'C4', '7', 'x'.repeat(500), '2027-01-20']),
];
function mount(id, data) {
  const node = document.createElement('mu-table');
  node.id = id;
  node.actor = AUTHOR;
  stage.append(node);
  node.fill = { component: 'table', version: '1.3.0', slots: { authorship: AUTHOR }, data };
}
const stock = { label: 'Stock', columns: COLUMNS, rows: ROWS, status_values: ['In stock', 'Low'] };
mount('rows', { ...stock, narrow: 'rows' });
mount('plain', stock);
mount('scroll', { ...stock, narrow: 'scroll' });

const PRODUCTS = Array.from({ length: 30 }, (_, index) => ({ name: `Toy ${String(index + 1).padStart(2, '0')}`,
  shelf: index % 2 ? 'A1' : 'B2', count: index, entry: index === 0 ? 'E1' : null }));
bindSource(stage, 'products', { key: 'name', citations: { E1: { source: 'Stock list', locator: 'https://shop.example/stock' } },
  columns: [{ name: 'name', type: 'text' }, { name: 'shelf', type: 'enum', values: ['A1', 'B2'] },
    { name: 'count', type: 'number', citation: 'entry' }, { name: 'entry', type: 'text' }], rows: PRODUCTS });
bindFollowUp(stage, 'explain', { label: 'Explain', template: 'Explain the stock of {name}.' });
mount('source', { label: 'Products', columns: ['Name', 'Shelf', 'Count'], source: { source: 'products', columns: ['name', 'shelf', 'count'] },
  follow_up: { followUp: 'explain', label: 'Explain' }, narrow: 'rows' });
