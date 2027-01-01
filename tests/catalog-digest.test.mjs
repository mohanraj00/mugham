// The digest of the running kit (docs/contracts/catalog-manifest.md, "The digest of a running kit").
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { catalogDigest } from '../src/kit.js';
import { KIT_VERSION } from '../src/version.js';
import { BINDING_KEYS } from '../src/actions/action.js';
import { valuesOf } from '../src/render/bind.js';
import { BRAND, register } from '../src/render/registry.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MANIFEST = JSON.parse(readFileSync(ROOT + 'catalog/release/manifest.json', 'utf8'));

test('the kit and the Python tool calculate the digest of the manifest', async () => {
  const code = 'import sys; sys.path.insert(0, "tools"); import catalog, manifest; print(manifest.digest(catalog.load_catalog("catalog")[0]))';
  const python = execFileSync('python3', ['-B', '-c', code], { cwd: ROOT, encoding: 'utf8' }).trim();
  assert.deepEqual(await catalogDigest(), { catalog: python, registered: python });
  assert.equal(MANIFEST.digest.value, python);
});

test('the manifest has the release, the binding keys and the text limit of the kit', () => {
  assert.equal(MANIFEST.kit, KIT_VERSION);
  assert.deepEqual(Object.fromEntries(Object.entries(MANIFEST.actions).map(([name, { binding }]) => [name, binding])), { ...BINDING_KEYS });
  const binding = (length) => ({ value: { value: 'a'.repeat(length), label: 'Title', meaning: 'title' } });
  const { min_length: least, max_length: most } = MANIFEST.bound_value;
  for (const length of [least, most]) assert.doesNotThrow(() => valuesOf(binding(length), 'values'));
  for (const length of [least - 1, most + 1]) assert.throws(() => valuesOf(binding(length), 'values'), TypeError);
});

test('a registered contract changes only the second digest', async () => {
  const before = await catalogDigest();
  class Base { static [BRAND] = true; get actor() { return null; } get fill() { return null; } }
  class Tray extends Base { static component = 'seed-tray'; }
  const elements = new Map();
  elements.define = elements.set;
  register({ name: 'seed-tray', description: 'A tray label.', version: '1.2.0', data: { label: { type: 'text', size: 'line', required: true } } }, Tray, elements);
  const after = await catalogDigest();
  assert.equal(after.catalog, before.catalog);
  assert.notEqual(after.registered, before.registered);
  assert.match(after.registered, /^[0-9a-f]{64}$/);
});

test('a page with no secure context gets an error and no digest', async () => {
  const { crypto } = globalThis;
  Object.defineProperty(globalThis, 'crypto', { value: { randomUUID: crypto.randomUUID }, configurable: true });
  try {
    await assert.rejects(catalogDigest(), { name: 'Error', message: 'catalogDigest: the page needs a secure context, which is HTTPS or localhost' });
  } finally {
    Object.defineProperty(globalThis, 'crypto', { value: crypto, configurable: true });
  }
});
