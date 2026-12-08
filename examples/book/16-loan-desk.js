import './15-loan-desk.js';
import { fill, mount, surface } from '../../src/kit.js';
import { helper } from './13-loan-data.js';

const root = document.getElementById('adaptive-screen');
const parent = document.getElementById('adaptive-area');
mount('card', { title: 'Return date', date: '2026-05-06', date_label: 'Due' }, { parent, actor: helper });

const desk = surface(root, {
  regions: [{ name: 'loan-answer', allow: ['card'], max: 2 }],
  actor: helper,
});
const items = [
  fill('card', { title: 'Return dates', summary: 'Use the Due column in the loan register.' }),
  fill('card', { title: 'Renewal', summary: 'Use Renew next to the original answer.' }),
];

const result = document.getElementById('adaptive-result');
function show(items) {
  const errors = desk.arrange({ arrange: 'loan-answer', items });
  result.textContent = errors.join('\n');
}

document.getElementById('show-answer').addEventListener('click', () => show(items));
document.getElementById('try-refused').addEventListener('click', () =>
  show([...items, fill('card', { title: 'Extra card' })]));
