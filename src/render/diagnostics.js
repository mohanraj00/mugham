import HINTS from './error-codes.json' with { type: 'json' };

// Keep correction text separate from the readable error. The readable error can contain input.
const guidance = new WeakMap();

// The page causes these errors, so a model cannot correct them.
const PAGE_CODES = new Set(['late-result', 'page-state']);

export function diagnostic(path, code, detail, { hint, correctionPath = path, message = `${path}: ${detail}` } = {}) {
  if (!Object.hasOwn(HINTS, code)) throw new Error('unknown validation error code ' + code);
  const error = { path, code, message };
  guidance.set(error, { path: correctionPath, code, hint: hint ?? HINTS[code] });
  return error;
}

export const errorTexts = (errors) => errors.map(({ message }) => message);

export function correctionText(errors, { maxErrors = 10 } = {}) {
  if (!Number.isInteger(maxErrors) || maxErrors < 0) throw new RangeError('maxErrors must be a nonnegative integer');
  const lines = [];
  for (const error of errors) {
    if (lines.length >= maxErrors) break;
    const entry = guidance.get(error);
    if (entry && !PAGE_CODES.has(entry.code)) lines.push(`${entry.path} (${entry.code}): ${entry.hint}`);
  }
  return lines.join('\n');
}

// A range of lengths of text, lists or objects. The bounds come from the contract.
export function countHint(min, max, unit, lead = 'Give') {
  if (min && max !== undefined) return `${lead} ${min} to ${max} ${unit}.`;
  if (min) return `${lead} at least ${min} ${unit}.`;
  return `${lead} at most ${max} ${unit}.`;
}

export function textHint(min, max) {
  return countHint(min, max, 'characters', 'Give text of');
}
