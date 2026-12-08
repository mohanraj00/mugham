import './17-loan-desk.js';
import scores from './18-case-scores.json' with { type: 'json' };

const results = document.getElementById('case-results');
for (const [variant, { case_score, check_score }] of Object.entries(scores)) {
  const item = document.createElement('li');
  item.textContent = `Fixed ${variant} tree. Case score ${case_score}. Check score ${check_score}.`;
  results.append(item);
}
