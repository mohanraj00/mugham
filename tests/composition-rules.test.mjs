// The composition rules of the kit, with the shared cases that tests/test_composition_rules.py also reads.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fillRuleErrors, groupErrors } from '../src/render/rules.js';

const { cases } = JSON.parse(readFileSync(new URL('./composition-rules.json', import.meta.url), 'utf8'));

for (const each of cases) {
  test(`composition rules: ${each.name}`, () => {
    const errors = each.kind === 'fill' ? fillRuleErrors(each.fill, '', each.width)
      : [...each.items.flatMap((item, index) => fillRuleErrors(item, `items[${index}]`, each.width)),
        ...groupErrors(each.items, 'items')];
    assert.deepEqual(errors, each.errors);
  });
}

// A valid fill of release 1.1 stays valid: the fill check does not apply the rules. Each fill case of the
// conformance set up to release 1.1.0 gives the same errors as before.
test('each fill case of release 1.1 gives its expected errors', async () => {
  const { fillErrors } = await import('../src/render/validate.js');
  const set = JSON.parse(readFileSync(new URL('../conformance/v1/catalog/fills.json', import.meta.url), 'utf8'));
  const older = set.cases.filter(({ since }) => ['1.0.0', '1.1.0'].includes(since));
  // Release 1.1 has 125 fill cases. A later release adds cases with a later since value.
  assert.equal(older.length, 125);
  for (const each of older) {
    const errors = fillErrors(each.fill, set.catalog);
    assert.deepEqual(errors, each.errors, each.name);
  }
});
