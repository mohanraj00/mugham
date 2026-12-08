// The tests of tools/screens.mjs: the PNG decoder, the comparison with its tolerance and the section "Look changes".
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { CHANNEL, IMAGES, compareFolders, compareImages, decodePng, lookChanges } from '../tools/screens.mjs';

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, 'latin1');
  // The decoder does not read the CRC, so a zero CRC is sufficient for the test.
  return Buffer.concat([head, body, Buffer.alloc(4)]);
}

function png(width, height, color, lines) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = color;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from(lines.flat()))), chunk('IEND', Buffer.alloc(0))]);
}

test('the decoder reads RGBA rows with the sub and up filters', () => {
  // Row 1 uses the sub filter: the second pixel adds the first. Row 2 uses the up filter.
  const image = decodePng(png(2, 2, 6, [[1, 10, 20, 30, 255, 5, 5, 5, 0], [2, 1, 1, 1, 0, 0, 0, 0, 0]]));
  assert.deepEqual([...image.pixels], [10, 20, 30, 255, 15, 25, 35, 255, 11, 21, 31, 255, 15, 25, 35, 255]);
});

test('the decoder reads RGB rows and gives an opaque alpha', () => {
  const image = decodePng(png(1, 1, 2, [[0, 7, 8, 9]]));
  assert.deepEqual([...image.pixels], [7, 8, 9, 255]);
});

test('the decoder refuses a file that is not a PNG file, and a PNG file with a palette', () => {
  assert.throws(() => decodePng(Buffer.from('not an image')), /not a PNG file/);
  assert.throws(() => decodePng(png(1, 1, 3, [[0, 0]])), /8-bit RGB or RGBA/);
});

test('the comparison accepts a small channel change and refuses a changed pixel or size', () => {
  const base = { width: 2, height: 1, pixels: Buffer.from([10, 10, 10, 255, 200, 200, 200, 255]) };
  const near = { ...base, pixels: Buffer.from([10 + CHANNEL, 10, 10, 255, 200, 200, 200, 255]) };
  const far = { ...base, pixels: Buffer.from([10 + CHANNEL + 1, 10, 10, 255, 200, 200, 200, 255]) };
  assert.equal(compareImages(base, near).same, true);
  const changed = compareImages(base, far);
  assert.equal(changed.same, false);
  assert.equal(changed.pixels, 1);
  assert.deepEqual(changed.box, { left: 0, top: 0, right: 0, bottom: 0 });
  assert.match(compareImages(base, { width: 1, height: 2, pixels: base.pixels }).reason, /size changed/);
});

test('the check has one image for each screen, theme and mode', () => {
  assert.equal(IMAGES.length, 36);
  for (const name of ['grouped-loans', 'composed-loan', 'rtl-desk']) assert.equal(IMAGES.filter(({ screen }) => screen === name).length, 6);
  assert.equal(new Set(IMAGES.map(({ name }) => name)).size, IMAGES.length);
});

test('the section "Look changes" ends at the next heading of the same level or higher', () => {
  const body = '## Summary\nlibrary-desk\n\n## Look changes\n\n- `service-status`: new screen.\n### Detail\napproval-queue\n## Tests\nlibrary-desk';
  assert.equal(lookChanges(body), '\n- `service-status`: new screen.\n### Detail\napproval-queue');
  assert.equal(lookChanges('## Summary\nNo section.'), null);
});

test('a changed screen fails until the section "Look changes" names it', (t) => {
  const [before, after] = [mkdtempSync(join(tmpdir(), 'screens-a-')), mkdtempSync(join(tmpdir(), 'screens-b-'))];
  t.after(() => [before, after].forEach((folder) => rmSync(folder, { recursive: true, force: true })));
  const white = png(1, 1, 2, [[0, 255, 255, 255]]);
  const black = png(1, 1, 2, [[0, 0, 0, 0]]);
  for (const { screen, name } of IMAGES) {
    writeFileSync(join(after, name), screen === 'library-desk' && name.includes('slate-dark') ? black : white);
    // The base has no image of the status page: a new screen is a change too.
    if (screen !== 'service-status') writeFileSync(join(before, name), white);
  }
  assert.deepEqual(compareFolders(before, after).changed, ['library-desk', 'service-status']);
  assert.equal(compareFolders(before, after).passed, true, 'with no body, the comparison only reports');
  assert.match(compareFolders(before, after, '## Summary\nText.').errors[0], /no section "Look changes"/);
  const partial = compareFolders(before, after, '## Look changes\n- library-desk-old: a word that only starts with the name.\n- library-desk: new corners.');
  assert.deepEqual(partial.errors, ['the section "Look changes" does not name service-status']);
  assert.equal(compareFolders(before, after, '## Look changes\n- library-desk: new corners.\n- service-status: new screen.').passed, true);
});

test('an image that the head does not have is an error', (t) => {
  const [before, after] = [mkdtempSync(join(tmpdir(), 'screens-a-')), mkdtempSync(join(tmpdir(), 'screens-b-'))];
  t.after(() => [before, after].forEach((folder) => rmSync(folder, { recursive: true, force: true })));
  const report = compareFolders(before, after, '## Look changes\nlibrary-desk service-status approval-queue grouped-loans composed-loan rtl-desk');
  assert.equal(report.passed, false);
  assert.equal(report.errors.length, IMAGES.length);
});
