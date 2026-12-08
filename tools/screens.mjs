#!/usr/bin/env node
// The screenshot check of the gallery screens in examples/screens/. The script opens each screen in each theme and
// each color mode in headless Chrome, and saves one image for each. In CI it renders the base commit and the head
// commit of a pull request in the same run, and compares the two sets. The repository stores no image.
// It uses only Node.js and Chrome (decision 0001). All data is synthetic. docs/guides/theme.md gives the rules.
//
//   node tools/screens.mjs --out <folder> [--root <tree>]
//       Render the screens of the tree (default: this checkout) to the folder, with report.json.
//   node tools/screens.mjs --compare <before> <after> [--body <file>]
//       Compare two folders of images. With --body, each changed screen must have its name in the section
//       "Look changes" of the file, for example the body of the pull request.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { ROOT, evaluate, newPage, sleep, startChrome } from './browser_check.mjs';

export const SCREENS = ['library-desk', 'service-status', 'approval-queue', 'grouped-loans', 'composed-loan', 'rtl-desk'];
export const THEMES = ['default', 'slate', 'harbor'];
export const MODES = ['light', 'dark'];
export const VIEWPORT = { width: 1200, height: 800 };
// A pixel differs when one channel differs by more than CHANNEL. An image changes when more than RATIO of its pixels
// differ. The tolerance accepts small changes of the text antialiasing, but not a change of a color, a space or a size.
export const CHANNEL = 24;
export const RATIO = 0.001;

export const imageName = (screen, theme, mode) => `${screen}-${theme}-${mode}.png`;
export const IMAGES = SCREENS.flatMap((screen) => THEMES.flatMap((theme) => MODES.map((mode) => ({
  screen, theme, mode, name: imageName(screen, theme, mode) }))));

// Decode a PNG file of 8-bit RGB or RGBA with no interlace, as Chrome writes it. The result has 4 bytes for each pixel.
export function decodePng(bytes) {
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not a PNG file');
  let offset = 8;
  let header = null;
  const data = [];
  while (offset + 8 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9], interlace: body[12] };
    } else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (!header || header.depth !== 8 || ![2, 6].includes(header.color) || header.interlace !== 0) {
    throw new Error('the PNG file is not 8-bit RGB or RGBA with no interlace');
  }
  const { width, height } = header;
  const channels = header.color === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(data));
  if (raw.length !== height * (stride + 1)) throw new Error('the PNG data has the wrong length');
  const rows = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? rows[y * stride + x - channels] : 0;
      const up = y > 0 ? rows[(y - 1) * stride + x] : 0;
      const corner = x >= channels && y > 0 ? rows[(y - 1) * stride + x - channels] : 0;
      let value = line[x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const guess = left + up - corner;
        const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
        value += a <= b && a <= c ? left : b <= c ? up : corner;
      } else if (filter !== 0) throw new Error('the PNG data has an unknown filter');
      rows[y * stride + x] = value & 0xff;
    }
  }
  const pixels = Buffer.alloc(width * height * 4, 0xff);
  for (let i = 0; i < width * height; i += 1) rows.copy(pixels, i * 4, i * channels, i * channels + channels);
  return { width, height, pixels };
}

// Compare two decoded images. The result gives the number of different pixels and the box that holds them.
export function compareImages(before, after, channel = CHANNEL) {
  if (before.width !== after.width || before.height !== after.height) {
    return { same: false, reason: `the size changed from ${before.width}x${before.height} to ${after.width}x${after.height}` };
  }
  let count = 0;
  const box = { left: Infinity, top: Infinity, right: -1, bottom: -1 };
  for (let i = 0; i < before.width * before.height; i += 1) {
    let differs = false;
    for (let c = 0; c < 4; c += 1) if (Math.abs(before.pixels[i * 4 + c] - after.pixels[i * 4 + c]) > channel) differs = true;
    if (!differs) continue;
    count += 1;
    const x = i % before.width;
    const y = Math.floor(i / before.width);
    box.left = Math.min(box.left, x);
    box.top = Math.min(box.top, y);
    box.right = Math.max(box.right, x);
    box.bottom = Math.max(box.bottom, y);
  }
  const ratio = count / (before.width * before.height);
  return { same: ratio <= RATIO, pixels: count, ratio, box: count ? box : null };
}

// The text of the section "Look changes" of a Markdown text: from its heading to the next heading of the same level
// or higher. The result is null when the text has no such section.
export function lookChanges(text) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  const start = lines.findIndex((line) => /^#{1,6}\s+Look changes\s*$/i.test(line.trim()));
  if (start < 0) return null;
  const level = lines[start].trim().match(/^#+/)[0].length;
  const end = lines.findIndex((line, index) => index > start && /^#{1,6}\s/.test(line.trim())
    && line.trim().match(/^#+/)[0].length <= level);
  return lines.slice(start + 1, end < 0 ? lines.length : end).join('\n');
}

// Compare the image sets of two folders. An image that only the head has is a change. With a body text, each
// changed screen must have its name, for example `library-desk`, in the section "Look changes".
export function compareFolders(before, after, body = null) {
  const report = { passed: false, changed: [], images: {}, errors: [] };
  const read = (folder, name) => (existsSync(join(folder, name)) ? decodePng(readFileSync(join(folder, name))) : null);
  for (const { screen, name } of IMAGES) {
    const [old, next] = [read(before, name), read(after, name)];
    let result;
    if (!next) result = { same: false, reason: 'the head has no image' };
    else if (!old) result = { same: false, reason: 'new image: the base has no image' };
    else result = compareImages(old, next);
    report.images[name] = result;
    if (!next) report.errors.push(`${name}: ${result.reason}`);
    if (!result.same && !report.changed.includes(screen)) report.changed.push(screen);
  }
  if (body !== null && report.changed.length) {
    const section = lookChanges(body);
    if (section === null) report.errors.push(`the look of ${report.changed.join(', ')} changed, and the body has no section "Look changes"`);
    else {
      const missing = report.changed.filter((screen) => !new RegExp(`(^|[^a-z-])${screen}([^a-z-]|$)`).test(section));
      if (missing.length) report.errors.push(`the section "Look changes" does not name ${missing.join(', ')}`);
    }
  }
  report.passed = report.errors.length === 0;
  return report;
}

// A local server for the files of one tree: src/, catalog/ and examples/ only, GET only, known types only.
const SERVED = ['src', 'catalog', 'examples'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.svg': 'image/svg+xml' };
function serveTree(tree) {
  const server = createServer((request, response) => {
    let path;
    try {
      path = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const file = resolve(tree, '.' + path);
    const allowed = SERVED.some((folder) => file.startsWith(join(tree, folder) + sep));
    if (request.method !== 'GET' || !allowed || !TYPES[extname(file)] || !existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] + '; charset=utf-8', 'cache-control': 'no-store' });
    response.end(readFileSync(file));
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => done(server));
  });
}

// The page is ready when the theme is in place, each kit element has rendered, the fonts have loaded and two frames
// have passed. The frame of the examples and the docs panel are not part of a screen, so the script removes them.
const READY = (pack) => `(async () => {
  await document.fonts.ready;
  if ((document.documentElement.dataset.screenPack ?? 'default') !== ${JSON.stringify(pack)}) return false;
  if (!document.querySelector('mu-app-shell')?.shadowRoot) return false;
  if (location.pathname.endsWith('/grouped-loans.html')
    && !document.querySelector('mu-table')?.shadowRoot.querySelector('[part="group-toggle"][aria-expanded="true"]')) return false;
  if (location.pathname.endsWith('/composed-loan.html') && !document.querySelector('mu-table')?.shadowRoot.querySelector('tbody tr')) return false;
  if (location.pathname.endsWith('/rtl-desk.html') && !(document.querySelector('mu-table')?.shadowRoot.querySelector('tbody tr')
    && document.querySelector('mu-chart')?.shadowRoot.querySelector('svg'))) return false;
  document.querySelector('body > header.examples-frame')?.remove();
  document.querySelector('aside.example-docs')?.remove();
  document.body.classList.remove('has-docs');
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  return true;
})()`;

async function capture(session, sessionId, url, pack) {
  const loaded = session.once('Page.loadEventFired', sessionId);
  loaded.catch(() => {});
  await session.send('Page.navigate', { url }, sessionId);
  await loaded;
  let ready = false;
  for (let i = 0; i < 100 && !ready; i += 1) {
    ready = await evaluate(session, sessionId, READY(pack));
    if (!ready) await sleep(50);
  }
  if (!ready) throw new Error(`${url}: the screen did not render with the ${pack} theme`);
  await sleep(300);
  const { cssContentSize } = await session.send('Page.getLayoutMetrics', {}, sessionId);
  const height = Math.ceil(Math.max(cssContentSize.height, VIEWPORT.height));
  const clip = { x: 0, y: 0, width: VIEWPORT.width, height, scale: 1 };
  const { data } = await session.send('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true }, sessionId);
  return Buffer.from(data, 'base64');
}

// Render each screen of a tree in each theme and mode. A tree with no page for a screen, or with no file for a pack,
// gives no image for it. Then the comparison shows the image as new.
export async function render(tree, out) {
  const report = { passed: false, chrome: '', platform: process.platform, written: [], absent: [], errors: [] };
  const server = await serveTree(tree);
  const base = `http://127.0.0.1:${server.address().port}`;
  const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
  let chrome;
  try {
    mkdirSync(out, { recursive: true });
    const started = await startChrome(profile);
    chrome = started.chrome;
    const { session } = started;
    report.chrome = (await session.send('Browser.getVersion')).product;
    const { sessionId } = await newPage(session);
    for (const method of ['Page.enable', 'Runtime.enable']) await session.send(method, {}, sessionId);
    await session.send('Emulation.setDeviceMetricsOverride', { ...VIEWPORT, deviceScaleFactor: 1, mobile: false }, sessionId);
    await session.send('Emulation.setTimezoneOverride', { timezoneId: 'Etc/UTC' }, sessionId);
    await session.send('Emulation.setLocaleOverride', { locale: 'en-US' }, sessionId);
    await session.send('Emulation.setScrollbarsHidden', { hidden: true }, sessionId);
    for (const { screen, theme, mode, name } of IMAGES) {
      const page = join(tree, 'examples', 'screens', screen + '.html');
      const pack = join(tree, 'src', 'styles', `theme-${theme}.css`);
      if (!existsSync(page) || (theme !== 'default' && !existsSync(pack))) {
        report.absent.push(name);
        continue;
      }
      await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: mode },
        { name: 'prefers-reduced-motion', value: 'reduce' }] }, sessionId);
      const query = new URLSearchParams({ mode, ...(theme === 'default' ? {} : { pack: theme }) });
      writeFileSync(join(out, name), await capture(session, sessionId, `${base}/examples/screens/${screen}.html?${query}`, theme));
      report.written.push(name);
    }
    report.passed = true;
  } catch (error) {
    report.errors.push(String(error.message || error));
  } finally {
    if (chrome) chrome.kill();
    server.close();
    await sleep(200);
    rmSync(profile, { recursive: true, force: true });
  }
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1) + '\n');
  return report;
}

async function main(argv) {
  const value = (flag, index = 1) => (argv.includes(flag) ? argv[argv.indexOf(flag) + index] : undefined);
  let report;
  if (argv.includes('--compare')) {
    const [before, after] = [value('--compare'), value('--compare', 2)];
    if (!before || !after) throw new Error('give two folders after --compare');
    const body = value('--body');
    report = compareFolders(resolve(before), resolve(after), body ? readFileSync(resolve(body), 'utf8') : null);
    writeFileSync(join(resolve(after), 'compare.json'), JSON.stringify(report, null, 1) + '\n');
    if (!report.passed) report.help = 'Read docs/guides/theme.md, "The screenshot check".';
    delete report.images;
  } else {
    const out = value('--out');
    if (!out) throw new Error('give --out <folder> or --compare <before> <after>');
    report = await render(resolve(value('--root') ?? ROOT), resolve(out));
  }
  console.log(JSON.stringify(report, null, 2));
  return report.passed ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => process.exit(code), (error) => {
    console.error(String(error.message || error));
    process.exit(1);
  });
}
