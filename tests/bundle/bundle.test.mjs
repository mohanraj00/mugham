import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const python = process.env.PYTHON || 'python3';

function run(command, args, cwd = ROOT) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8' });
  assert.equal(result.status, 0, result.error?.message || result.stderr || result.stdout);
  return result.stdout;
}

function work(t) {
  const dir = mkdtempSync(join(tmpdir(), 'mugham-bundle-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the bundle passes the v1 conformance set', (t) => {
  const out = work(t);
  run(python, ['-B', 'tools/bundle.py', '--out', out]);
  const result = JSON.parse(run(python, ['-B', 'conformance/run.py', '--kit', '.', '--bundle', join(out, 'mugham.js'), '--codes', '--full-text']));
  assert.equal(result.passed, true);
  assert.deepEqual(result.skipped, {});
});

test('module scopes and inline-safe literals keep their values', async (t) => {
  const root = work(t);
  const files = {
    'conformance/v1/manifest.json': '{"kit":"1.3.0"}',
    'src/tokens/tokens.css': '',
    'src/styles/page.css': '',
    'catalog/example.json': '{"__proto__": 1, "text": "</SCRIPT><!--"}',
    'src/part.js': "const local = 2; export { local as two };",
    'src/mugham.js': [
      "import { two } from './part.js';",
      "import data from '../catalog/example.json' with { type: 'json' };",
      "const local = 3;",
      "export const values = [local, two, data.text, data.__proto__, '</sCrIpT', '\\<!--',",
      "  `<!--${`</SCRIPT`}`, /<!--/u.source, /[</script]/.source];",
      "export const keywords = /import.*export.*from/;",
      "export const tagged = String.raw`import ${'export'} from\\n`;",
      "if (local) /import.*export.*from/.test('');",
      "const amount = local / two;",
      "export { amount };",
    ].join('\n'),
  };
  for (const [name, contents] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, contents);
  }
  run('git', ['init', '-q'], root);
  run('git', ['add', '.'], root);
  const out = join(root, 'out');
  run(python, ['-B', '-c',
    'import sys; from pathlib import Path; sys.path.insert(0, sys.argv[1]); import bundle; bundle.write_assets(Path(sys.argv[3]), bundle.assets(Path(sys.argv[2])))',
    join(ROOT, 'tools'), root, out]);
  const kit = await import(pathToFileURL(join(out, 'mugham.js')));
  assert.deepEqual(kit.values, [3, 2, '</SCRIPT><!--', 1, '</sCrIpT', '<!--', '<!--</SCRIPT', '<!--', /[</script]/.source]);
  assert(kit.keywords.test('import x export y from'));
  assert.equal(kit.tagged, 'import export from\\n');
  assert.equal(kit.amount, 1.5);
});
