import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

test('the public bundle includes the kit helpers and the export snapshots', async (t) => {
  const out = work(t);
  run(python, ['-B', 'tools/bundle.py', '--out', out]);
  const inline = join(out, 'inline.mjs');
  writeFileSync(inline, readFileSync(join(out, 'mugham.js'), 'utf8') + '\nexport { mughamKit as inlineKit };\n');
  // The exported classes load in Node.js with the same two stand-ins as the conformance driver.
  globalThis.HTMLElement ??= class HTMLElement {};
  globalThis.CSSStyleSheet ??= class CSSStyleSheet { replaceSync() {} };
  const { inlineKit, ...publicKit } = await import(pathToFileURL(inline));
  const sourceKit = await import('../../src/kit.js');
  const snapshot = JSON.parse(readFileSync(join(ROOT, 'conformance/v1/surface/exports.json'), 'utf8'));
  const aliases = { define: ['defineComponents', 'defineThread'], read: ['readOfflineSource'] };
  const expected = new Set(['define', ...Object.keys(sourceKit), ...Object.values(snapshot.functions).flat()]
    .flatMap((name) => Object.hasOwn(aliases, name) ? aliases[name] : [name]));
  assert.deepEqual([...expected].filter((name) => !Object.hasOwn(publicKit, name)), [], 'missing one-file exports');
  assert.deepEqual(inlineKit, publicKit);
  for (const name of ['arrangeDiagnostics', 'arrangeErrors', 'composeDiagnostics', 'contractDiagnostics',
    'contractErrors', 'digestOf', 'fillDiagnostics', 'resolveContract', 'resolveContractDiagnostics']) {
    assert(!Object.hasOwn(publicKit, name), name + ' is private to the conformance check');
  }
});

test('the bundle code passes the v1 conformance set', (t) => {
  const out = join(work(t), 'conformance.mjs');
  // Give the runner access to its validators through a test entry with the same imports as the public entry.
  run(python, ['-B', '-c', `
import sys
from pathlib import Path
sys.path.insert(0, 'tools')
import bundle

class TestEntry(bundle.Tracked):
    def text(self, path):
        source = super().text(path)
        return source + sys.argv[2] if path == bundle.ENTRY else source

files = TestEntry(bundle.build.ROOT, ['src', 'catalog'])
Path(sys.argv[1]).write_text(bundle.javascript(files), encoding='utf-8')
`, out, `
export { arrangeDiagnostics, arrangeErrors } from './render/arrange.js';
export { ActionState } from './actions/action.js';
export { typedEditsError } from './offline/queue.js';
export { composeDiagnostics } from './render/compose.js';
export { digestOf } from './render/digest.js';
export { contractDiagnostics, contractErrors, fillDiagnostics } from './render/validate.js';
export { resolveContract, resolveContractDiagnostics } from './render/resolve.js';
`]);
  const result = JSON.parse(run(python, ['-B', 'conformance/run.py', '--kit', '.', '--bundle', out, '--codes', '--full-text']));
  assert.equal(result.passed, true);
  assert.deepEqual(Object.keys(result.skipped), ['action']);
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
