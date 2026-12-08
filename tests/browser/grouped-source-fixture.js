import { define } from '../../src/components/index.js';
import { bindSource, createKit, fill } from '../../src/kit.js';

define();
const stage = document.getElementById('stage');
const { mount } = createKit({ actor: { type: 'agent', id: 'reader' } });
const choices = ['open', 'late'];
const columns = [{ name: 'id', type: 'text' }, { name: 'title', type: 'text' }, { name: 'status', type: 'enum', values: choices },
  { name: 'note', type: 'text' }];
const rows = [
  { id: 'L-1', title: 'River maps', status: 'open', note: 'Hidden shelf' },
  { id: 'L-2', title: 'Seed guide', status: 'late', note: 'Hidden shelf' },
  { id: 'L-3', title: '<mark>Night birds</mark>', status: 'open', note: 'Hidden shelf' },
];
window.muGroupedFetches = 0;
bindSource(stage, 'loans', { columns, key: 'id', fetch: async () => {
  window.muGroupedFetches += 1;
  return rows;
} });
const source = { source: 'loans', columns: ['title', 'status'], view: {
  group: { column: 'status' }, expand: { key: 'L-1' }, page: { size: 1, index: 0 },
} };
mount('table', { label: 'Loan table', columns: ['Title', 'Status'], source }, { parent: stage });
mount('data-grid', { label: 'Loan grid', columns: [
  fill('data-grid-column', { key: 'title', label: 'Title', type: 'text' }),
  fill('data-grid-column', { key: 'status', label: 'Status', type: 'choice', choices }),
], source }, { parent: stage });
const keyless = { ...source, source: 'notes' };
bindSource(stage, 'notes', { columns, rows });
const refused = mount('table', { label: 'Keyless table', columns: ['Title', 'Status'], source: keyless }, { parent: stage });
window.muKeylessRefusal = refused.dataset.state === 'refused' && refused.shadowRoot.textContent.includes('declares no key column');
refused.remove();
