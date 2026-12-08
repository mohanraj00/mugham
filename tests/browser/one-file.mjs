// The import map checks each import. The inline page asks for no kit file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, evaluate, newPage, open, sleep, startChrome } from '../../tools/browser_check.mjs';

const IMPORT_MAP = /<script type="importmap">\n([\s\S]*?)\n<\/script>/;
const button = "document.querySelector('mu-action-button')?.shadowRoot.querySelector('button')";
const steps = [];
const step = (name, ok, detail) => steps.push({ name, ok: Boolean(ok), detail });

async function listen(handler, servers) {
  const server = createServer(handler);
  servers.push(server);
  await new Promise((ready, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', ready);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

function htmlOf(block) {
  const match = /^```html\n([\s\S]*?)^```$/m.exec(block);
  assert(match, 'the release block has an HTML example');
  return match[1];
}

async function retryImport(session, id, name) {
  const source = `import(${JSON.stringify(name)}).then(() => finishKitImport(true), () => finishKitImport(false));`;
  return evaluate(session, id, `new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => reject(new Error('the import did not finish')), 5000);
    window.finishKitImport = (loaded) => {
      clearTimeout(timer);
      delete window.finishKitImport;
      script.remove();
      resolve(loaded);
    };
    script.type = 'module';
    script.textContent = ${JSON.stringify(source)};
    document.head.append(script);
  })`);
}

async function showCard(session, id, name) {
  const shown = await evaluate(session, id, `(() => {
    const card = document.querySelector('mu-card');
    return { title: card?.shadowRoot.textContent.includes('Field guide to moss'),
      actor: card?.shadowRoot.textContent.includes('Author: agent, loan-helper'),
      button: (${button})?.textContent.trim(),
      fit: innerWidth === 375 && card?.getBoundingClientRect().right <= 375 &&
        document.documentElement.scrollWidth === 375,
      css: getComputedStyle(document.body).margin === '0px' &&
        !!getComputedStyle(document.body).getPropertyValue('--mu-color-focus').trim() };
  })()`);
  step(name + ' shows the styled card at 375 px', shown.title && shown.actor && shown.button === 'Renew' && shown.fit && shown.css, shown);
  if (shown.button !== 'Renew') return;

  await session.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, id);
  await session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, id);
  const focus = await evaluate(session, id, `(${button}).matches(':focus-visible') && getComputedStyle(${button}).outlineStyle === 'solid'`);
  step(name + ' gives the button a keyboard focus mark', focus);

  const point = await evaluate(session, id, `(() => {
    const { x, y, width, height } = (${button}).getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  })()`);
  await session.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point }, id);
  await sleep(250);
  const hover = await evaluate(session, id, `(${button}).matches(':hover') && getComputedStyle(${button}).boxShadow !== 'none'`);
  step(name + ' gives the button a hover mark', hover);
  await session.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point }, id);
  await session.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point }, id);
  const receipt = "document.querySelector('mu-action-button').shadowRoot.textContent.includes('Done: The service processed the request.')";
  let done;
  for (let tries = 0; tries < 20 && !(done = await evaluate(session, id, receipt)); tries++) await sleep(50);
  step(name + ' shows the receipt of Renew', done);
}

async function main() {
  const work = mkdtempSync(join(tmpdir(), 'mugham-one-file-'));
  const servers = [];
  let chrome;
  try {
    const files = new Map();
    const cdn = await listen((req, res) => {
      if (!files.has(req.url)) return res.writeHead(404).end();
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store',
        'Content-Type': req.url.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(files.get(req.url));
    }, servers);
    const out = join(work, 'out');
    const built = spawnSync(process.env.PYTHON || 'python3', ['-B', '-c', `
import json
from pathlib import Path
import sys
sys.path.insert(0, 'tools')
import bundle

files = bundle.assets(bundle.build.ROOT)
bundle.write_assets(Path(sys.argv[1]), files)
print(json.dumps({mode: bundle.include(sys.argv[2] + '/' + mode, files) for mode in ('checked', 'changed')}))
`, out, cdn], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(built.status, 0, built.error?.message || built.stderr);
    const blocks = JSON.parse(built.stdout);
    const js = readFileSync(join(out, 'mugham.js'));
    const css = readFileSync(join(out, 'mugham.css'));
    assert.equal(js.subarray(0, 3).toString(), '// ');
    // Change one byte in the first comment. The module can still run.
    const changed = Buffer.from(js);
    changed[3] ^= 1;
    files.set('/checked/mugham.js', js);
    files.set('/changed/mugham.js', changed);
    for (const mode of ['checked', 'changed']) files.set(`/${mode}/mugham.css`, css);
    const changedURL = cdn + '/changed/mugham.js';
    const pages = Object.fromEntries(Object.entries(blocks).map(([mode, block]) => ['/' + mode, htmlOf(block)]));
    assert.match(pages['/changed'], IMPORT_MAP);
    pages['/control'] = pages['/changed'].replace(IMPORT_MAP, (_, text) => {
      const map = JSON.parse(text);
      assert.equal(map.imports.mugham, changedURL);
      assert(Object.hasOwn(map.integrity, changedURL));
      delete map.integrity;
      return `<script type="importmap">\n${JSON.stringify(map, null, 2)}\n</script>`;
    });
    pages['/inline'] = pages['/checked']
      .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}\n</style>`)
      .replace(IMPORT_MAP, '')
      .replace(/<script type="module">\nimport (\{[^}]+\}) from 'mugham';\n([\s\S]*?)<\/script>/,
        (_, names, app) => `<script type="module">\n${js}\n{\nconst ${names} = mughamKit;\n${app}}\n</script>`);
    const site = await listen((req, res) => {
      if (!Object.hasOwn(pages, req.url)) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(pages[req.url]);
    }, servers);

    const started = await startChrome(join(work, 'profile'));
    chrome = started.chrome;
    const { session } = started;
    const { sessionId: id } = await newPage(session);
    for (const domain of ['Page', 'Runtime', 'Network', 'Profiler']) await session.send(domain + '.enable', {}, id);
    await session.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 760, deviceScaleFactor: 1, mobile: false }, id);
    const requests = [];
    session.listeners.push(({ method, params, sessionId }) => {
      if (sessionId === id && method === 'Network.requestWillBeSent') requests.push(params.request.url);
    });
    await session.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true }, id);
    const ran = async (url) => {
      const { result } = await session.send('Profiler.takePreciseCoverage', {}, id);
      return result.some((item) => item.url === url &&
        item.functions.some((fn) => fn.ranges.some((range) => range.count > 0)));
    };

    const defined = () => evaluate(session, id, "Boolean(customElements.get('mu-card') || document.querySelector('mu-card'))");
    for (const mode of ['checked', 'changed', 'control', 'inline']) {
      requests.length = 0;
      await open(session, id, site + '/' + mode);
      if (mode !== 'inline') {
        const url = mode === 'checked' ? cdn + '/checked/mugham.js' : changedURL;
        const count = () => requests.filter((request) => request === url).length;
        const loads = count();
        const evaluated = await ran(url);
        const card = await defined();
        if (mode === 'changed') {
          step('the static import refuses the changed bytes', loads > 0 && !evaluated && !card, { loads, evaluated, card });
          for (const name of ['mugham', url]) {
            const before = count();
            const loaded = await retryImport(session, id, name);
            const evaluated = await ran(url);
            const card = await defined();
            step('the retry refuses ' + name, !loaded && !evaluated && !card,
              { loads: count() - before, loaded, evaluated, card });
          }
          continue;
        }
        step(mode === 'checked' ? 'the documented include runs the checked bytes' : 'the control runs the changed bytes',
          loads > 0 && evaluated && card, { loads, evaluated, card });
        if (mode === 'control') {
          for (const name of ['mugham', url]) {
            const before = count();
            const loaded = await retryImport(session, id, name);
            step('the control can import ' + name, loaded, { loads: count() - before });
          }
        }
      } else {
        const files = requests.filter((url) => url !== site + '/inline' && url !== site + '/favicon.ico');
        step('the inline page asks for no kit file', files.length === 0, files);
      }
      await showCard(session, id, mode);
    }
  } catch (error) {
    step('the check runs', false, String(error.stack || error));
  } finally {
    if (chrome) chrome.kill();
    for (const server of servers) {
      server.closeAllConnections();
      server.close();
    }
    await sleep(200);
    rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  }
  const report = { passed: steps.every((item) => item.ok), check: 'the one-file quickstart', steps };
  process.stdout.write(JSON.stringify(report, null, 2) + '\n', () => process.exit(report.passed ? 0 : 1));
}
main();
