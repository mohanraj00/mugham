import './14-loan-desk.js';
import { read, statusFill } from '../../src/offline/source.js';

const saved = { key: 'L-1', title: 'Tide tables', due: '2026-05-06' };
const checked = '2026-05-01T10:00:00Z';
const source = {
  get(key) {
    if (key !== saved.key) return { state: 'empty', records: [] };
    return { state: 'ready', records: [saved], checked };
  },
};

const start = Date.parse(checked);
const minute = 60_000;
const status = document.getElementById('saved-status');
const record = document.getElementById('saved-loan');

export async function showSavedLoan(time, key = 'L-1') {
  const result = await read(source, { get: key }, {
    now: () => time,
    maxAge: 15 * minute,
  });
  status.fill = statusFill('Saved loan', result);
  const [loan] = result.records;
  record.textContent = loan ? `${loan.title}: due ${loan.due}` : '';
}

document.getElementById('check-later').addEventListener('click', () => showSavedLoan(start + 60 * minute));
await showSavedLoan(start);
