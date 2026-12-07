import { define } from '../../src/components/index.js';
import { bindSource, createKit, fill } from '../../src/kit.js';
import { applyTheme, themeLinks } from './screens.js';

await applyTheme();
define();
themeLinks(document.querySelector('.screen-themes'));
document.querySelector('mu-app-shell').fill = fill('app-shell', {
  nav_label: 'Reading room sections', menu_label: 'Menu', close_label: 'Close menu', skip_label: 'Skip to the register',
});

const parent = document.getElementById('loans');
const { mount } = createKit({ actor: { type: 'agent', id: 'loan-reader' } });
const values = ['Active', 'Overdue'];
bindSource(parent, 'loans', {
  key: 'id',
  columns: [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' },
    { name: 'status', type: 'enum', values }, { name: 'due', type: 'date' }],
  rows: [
    { id: 'L-5', title: 'River maps', status: 'Active', due: '2026-12-08' },
    { id: 'L-6', title: 'Clay pots', status: 'Overdue', due: '2026-12-02' },
    { id: 'L-7', title: 'Night birds', status: 'Active', due: '2026-12-10' },
    { id: 'L-8', title: 'Seed guide', status: 'Active', due: '2026-12-12' },
    { id: 'L-9', title: 'Cloud guide', status: 'Overdue', due: '2026-12-04' },
  ],
});
mount('table', { label: 'Loans by state', columns: ['Title', 'State', 'Due'],
  source: { source: 'loans', columns: ['title', 'status', 'due'],
    view: { group: { column: 'status' }, expand: { key: 'L-7' }, page: { size: 4, index: 0 } } },
}, { parent });
