// The kit passes the conformance set of conformance/v1/, as a consumer runs it against a pinned release.
// The expected results come from docs/decisions/0008-stable-contract.md, section 3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const run = (...args) => {
  const result = spawnSync(process.env.PYTHON || 'python3', ['-I', '-B', 'conformance/run.py', ...args],
    { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  return { code: result.status, report: JSON.parse(result.stdout) };
};
const KINDS = ['fill', 'contract', 'short', 'resolve', 'envelope', 'stream', 'record', 'arrange', 'compose', 'catalog', 'action'];
// tests/browser/action-cases.html runs these cases.
const SKIPPED = { action: 'the 61 cases of action/elements.json need --browser' };

for (const [name, mode] of [
  ['paths', []], ['texts', ['--full-text']], ['paths and codes', ['--codes']], ['texts and codes', ['--full-text', '--codes']],
]) {
  test(`the kit passes each case of the set with ${name}`, () => {
    const { code, report } = run('--kit', '.', ...mode);
    assert.deepEqual(report.failed, []);
    assert.equal(report.passed, true);
    assert.equal(code, 0);
    assert.deepEqual(Object.keys(report.cases), KINDS);
    for (const kind of KINDS) assert.ok(report.cases[kind] > 0, kind);
    assert.deepEqual(report.skipped, SKIPPED);
  });
}

test('a kit folder with no kit stops the run', () => {
  const { code, report } = run('--kit', 'docs', '--kind', 'fill');
  assert.equal(code, 2);
  assert.equal(report.passed, false);
  assert.match(report.error, /the command stopped with the code 1/);
  const all = run('--kit', 'docs');
  assert.equal(all.code, 2);
  assert.match(all.report.error, /the kit has no catalog folder/);
});

test('the action cases find a planted fault in the receipt check and in the edit check', (t) => {
  const kit = mkdtempSync(join(tmpdir(), 'mugham-fault-'));
  t.after(() => rmSync(kit, { recursive: true, force: true }));
  for (const folder of ['src', 'catalog']) cpSync(join(ROOT, folder), join(kit, folder), { recursive: true });
  const file = join(kit, 'src/offline/queue.js');
  const source = readFileSync(file, 'utf8');
  const names = (from, to) => {
    assert.equal(source.split(from).length, 2, from);
    writeFileSync(file, source.replace(from, to));
    const { code, report } = run('--kit', kit, '--kind', 'action');
    assert.equal(code, report.failed.length ? 1 : 0);
    return report.failed.map((item) => item.name);
  };
  assert.deepEqual(names("typeof key !== 'string' || key !== request.key", "typeof key !== 'string'"), [
    'a receipt with a different key leaves the action pending',
    'a receipt with the id of the try and a different key leaves the action pending',
    'a receipt of a canceled action does not complete the next action',
  ]);
  assert.deepEqual(names('if (seen.has(field)) return `${at}.field: a field can have one edit only`;\n    seen.add(field);', ''), ['two edits of one argument']);
  assert.deepEqual(names('const MAX_MESSAGE = 200;', 'const MAX_MESSAGE = 201;'), [
    'a receipt with a message of 201 characters leaves the action pending',
    'a receipt with a negative result and a message of 201 characters leaves the action pending',
  ]);
});

test('the option --browser needs a kit folder and a browser that starts', () => {
  const validator = run('--kit', '.', '--validator', 'true', '--browser', 'chrome');
  assert.deepEqual([validator.code, validator.report.error], [2, 'give --browser with --kit, without --bundle and --validator']);
  const missing = run('--kit', '.', '--kind', 'action', '--browser', join(ROOT, 'no-browser'));
  assert.equal(missing.code, 2);
  assert.match(missing.report.error, /the browser stopped before the page gave its answers/);
});

test('a run of one kind has the same cases as that kind in a run of all kinds', () => {
  const all = run('--kit', '.').report.cases;
  for (const kind of KINDS) {
    const { code, report } = run('--kit', '.', '--kind', kind);
    assert.equal(code, 0, kind);
    assert.deepEqual(report.cases, { [kind]: all[kind] });
  }
});
