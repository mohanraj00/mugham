import { readFileSync } from 'node:fs';
import accepted from './17-accepted.json' with { type: 'json' };
import refused from './17-refused.json' with { type: 'json' };

const request = JSON.parse(readFileSync(0, 'utf8'));
const variant = process.argv[2];
if (request.case !== 'loan-answer' || request.output !== 'compose' || !['accepted', 'refused'].includes(variant)) {
  throw new Error('Expected the loan-answer case and an accepted or refused fixture.');
}
process.stdout.write(JSON.stringify(variant === 'accepted' ? accepted : refused));
