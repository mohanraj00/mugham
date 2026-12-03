// A synthetic circulation desk of a library branch: figures, a data grid of holds, two actions and an empty state.
import { define } from '../../src/components/index.js';
import { createKit, fill, onAction } from '../../src/kit.js';
import { applyTheme, themeLinks } from './screens.js';

await applyTheme();
define();
themeLinks(document.querySelector('.screen-themes'));

const ACTOR = { type: 'system', id: 'branch-desk', name: 'Branch desk' };
const { mount } = createKit({ actor: ACTOR });
const fact = (label, value) => fill('fact', { label, value });

document.getElementById('desk').fill = fill('app-shell', {
  nav_label: 'Branch sections', menu_label: 'Menu', close_label: 'Close menu', skip_label: 'Skip to the desk',
});

mount('card-grid', { label: 'Figures of today', cards: [
  fill('card', { title: 'Loans', facts: [fact('Today', '142'), fact('Last week, same day', '128')] }),
  fill('card', { title: 'Returns', facts: [fact('Today', '97'), fact('Late', '6')] }),
  fill('card', { title: 'Holds', facts: [fact('Ready', '18'), fact('Expire today', '3')] }),
] }, { parent: document.getElementById('kpis') });

const columns = [
  fill('data-grid-column', { key: 'card', label: 'Card', type: 'text', read_only: true }),
  fill('data-grid-column', { key: 'shelf', label: 'Shelf', type: 'text', read_only: true }),
  fill('data-grid-column', { key: 'expires', label: 'Expires', type: 'date', read_only: true }),
  fill('data-grid-column', { key: 'state', label: 'State', type: 'choice', choices: ['Ready', 'Called', 'Late'], read_only: true }),
];
const HOLDS = [
  ['h-101', 'A field guide to river birds', 'C-2041', 'H-04', '2031-05-14', 'Ready'],
  ['h-102', 'Tide tables of the north coast', 'C-1187', 'H-04', '2031-05-14', 'Called'],
  ['h-103', 'Bread at home', 'C-3310', 'H-07', '2031-05-15', 'Ready'],
  ['h-104', 'The quiet orchard', 'C-0952', 'H-07', '2031-05-12', 'Late'],
  ['h-105', 'Maps of the old town', 'C-2763', 'H-09', '2031-05-16', 'Ready'],
  ['h-106', 'Small engines, second edition', 'C-4408', 'H-11', '2031-05-17', 'Called'],
];
mount('data-grid', { label: 'Holds ready for pickup', columns, rows: HOLDS.map(([key, title, card, shelf, expires, state]) =>
  fill('data-grid-row', { key, label: title, cells: [
    fill('text-cell', { value: card }), fill('text-cell', { value: shelf }),
    fill('date-cell', { value: expires }), fill('choice-cell', { value: state }),
  ] })) }, { parent: document.getElementById('holds') });

const desk = document.getElementById('loans');
const actions = mount('stack', { label: 'Desk actions', direction: 'row', gap: 'small' }, { parent: desk });
mount('action-button', { label: 'Send pickup reminders' }, { parent: actions, action: {
  tool: 'desk.send_reminders', label: 'Send pickup reminders', arguments: { shelf: 'H-04' } } });
mount('action-button', { label: 'Print the hold slips' }, { parent: actions, action: {
  tool: 'desk.print_slips', label: 'Print the hold slips', arguments: { day: '2031-05-12' } } });
mount('badge', { text: '3 holds expire today', tone: 'warning' }, { parent: desk });

mount('empty-state', { title: 'No damage reports', text: 'Each returned item today passed the desk check.' },
  { parent: document.getElementById('reports') });

onAction(document.body, async (tool) => ({ ok: true, message: tool === 'desk.print_slips' ? 'The slips are printed.' : 'The reminders are sent.' }));
