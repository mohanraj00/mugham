import { define } from '../../src/components/index.js';
import { checkFill, correction } from '../../src/kit.js';
import refused from './03-refused.json' with { type: 'json' };
import corrected from './03-corrected.json' with { type: 'json' };

define();

const card = document.getElementById('loan-card');
card.actor = { type: 'agent', id: 'loan-helper', name: 'Loan helper' };
const codes = document.getElementById('codes');
const hint = document.getElementById('correction');

function showAnswer(value) {
  const errors = checkFill(value);
  codes.textContent = errors.map(({ code }) => code).join(', ');
  hint.textContent = correction(errors);
  card.fill = value;
}

showAnswer(refused);
document.getElementById('repair').addEventListener('click', () => showAnswer(corrected));
