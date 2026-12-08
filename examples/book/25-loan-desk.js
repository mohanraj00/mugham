import './24-loan-desk.js';
import { createKit } from '../../src/kit.js';
import { helper } from './13-loan-data.js';

const kit = createKit({ actor: helper });
const version = document.getElementById('fill-version');
const card = document.getElementById('version-card');
card.actor = helper;

function showSavedFill() {
  card.fill = kit.outer('card', { title: 'Saved return date', date: '2026-05-06', date_label: 'Due' }, {
    version: version.value,
  });
}
version.addEventListener('change', showSavedFill);
showSavedFill();
