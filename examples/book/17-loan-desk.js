import './15-loan-desk.js';
import { bindSource, brief, correction, surface } from '../../src/kit.js';
import { loans } from './13-loan-data.js';
import { policy } from './17-loan-policy.js';
import accepted from './17-accepted.json' with { type: 'json' };
import refused from './17-refused.json' with { type: 'json' };

const root = document.getElementById('adaptive-screen');
const { errors: sourceErrors } = bindSource(root, 'loans', {
  columns: [{ name: 'title', type: 'text' }, { name: 'due', type: 'date' }],
  rows: loans.map(({ title, due }) => ({ title, due })),
});
if (sourceErrors.length) throw new Error(sourceErrors.join('; '));

const desk = surface(root, policy);
export const modelBrief = brief(policy.compose[0].allow, { values: policy.values, bound: policy.compose[0].bound });

const source = document.getElementById('adaptive-source');
root.addEventListener('mu-open', (event) => {
  event.preventDefault();
  if (event.detail.locator === policy.values.open_count.citation.locator) {
    source.textContent = 'Source: Loan register fixture. Open loans: L-1 and L-3.';
  }
});

const result = document.getElementById('adaptive-result');
function show(tree) {
  const errors = desk.compose(tree);
  const details = errors.map(({ code, message }) => `${code}: ${message}`);
  result.textContent = [...details, correction(errors)].filter(Boolean).join('\n');
}

document.getElementById('show-answer').addEventListener('click', () => show(accepted));
document.getElementById('try-refused').addEventListener('click', () => show(refused));
