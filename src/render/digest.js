// The digest of the contracts in the running kit (docs/contracts/catalog-manifest.md, "The digest").
// tools/manifest.py calculates the same digest for the manifest of the release.
import { CATALOG } from './catalog.js';
import { CONTRACTS } from './registry.js';

// JSON.stringify writes a text and a number as RFC 8785 does. The default sort compares UTF-16 code units.
function serialized(value) {
  if (Array.isArray(value)) return `[${value.map(serialized).join()}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${serialized(value[key])}`).join()}}`;
}

// The SHA-256 of contracts in the full form, by name, in 64 hexadecimal digits.
export async function digestOf(contracts) {
  const { subtle } = globalThis.crypto ?? {};
  if (!subtle) throw new Error('catalogDigest: the page needs a secure context, which is HTTPS or localhost');
  const bytes = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(serialized(contracts))));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

// catalog is the digest of the contracts of the release. registered also has the contracts of the application.
export async function catalogDigest() {
  const [catalog, registered] = await Promise.all([digestOf(CATALOG), digestOf(CONTRACTS)]);
  return { catalog, registered };
}
