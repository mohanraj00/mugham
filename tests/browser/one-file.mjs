// The checked module loads once. A changed byte refuses both scripts. The inline page asks for no kit file.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, evaluate, newPage, open, sleep, startChrome } from '../../tools/browser_check.mjs';

const integrity = (bytes) => 'sha256-' + createHash('sha256').update(bytes).digest('base64');
const pageCode = `
defineComponents();
const card = mount('card', { title: 'Field guide to moss' }, { actor: { type: 'agent', id: 'loan-helper' }, parent: document.querySelector('main') });
onAction(card, (tool) => ({ ok: tool === 'loan.renew', message: 'The service processed the request.' }));
mount('action-button', { label: 'Renew' }, { parent: card, slot: 'actions', action: { tool: 'loan.renew', label: 'Renew' } });
`;
const page = (style, script) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Library loan</title>
${style}<main></main>${script}</html>`;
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
    const out = join(work, 'out');
    const built = spawnSync(process.env.PYTHON || 'python3', ['-B', 'tools/bundle.py', '--out', out], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(built.status, 0, built.error?.message || built.stderr);
    const js = readFileSync(join(out, 'mugham.js'));
    const css = readFileSync(join(out, 'mugham.css'));
    const changed = Buffer.from(js);
    changed[3] ^= 1;
    const cdn = await listen((req, res) => {
      const files = { '/mugham.js': js, '/changed.js': changed, '/mugham.css': css };
      if (!Object.hasOwn(files, req.url)) return res.writeHead(404).end();
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*',
        'Content-Type': req.url.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(files[req.url]);
    }, servers);
    const site = await listen((req, res) => {
      let html;
      if (req.url === '/inline') {
        html = page(`<style>${css}</style>`, `<script type="module">\n${js}\n{ const { defineComponents, mount, onAction } = mughamKit; ${pageCode} }\n</script>`);
      } else if (req.url === '/checked' || req.url === '/changed') {
        const url = cdn + (req.url === '/changed' ? '/changed.js' : '/mugham.js');
        html = page(`<link rel="stylesheet" href="${cdn}/mugham.css" integrity="${integrity(css)}" crossorigin="anonymous">`,
          `<script id="kit" type="module" src="${url}" integrity="${integrity(js)}" crossorigin="anonymous"></script>
<script type="module">
try {
  const { defineComponents, mount, onAction } = await import(document.getElementById('kit').src);
  ${pageCode}
  window.result = 'loaded';
} catch (error) { window.result = 'refused'; }
</script>`);
      } else return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    }, servers);

    const started = await startChrome(join(work, 'profile'));
    chrome = started.chrome;
    const { session } = started;
    const { sessionId: id } = await newPage(session);
    for (const domain of ['Page', 'Runtime', 'Network', 'Profiler']) await session.send(domain + '.enable', {}, id);
    await session.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      for (const event of ['load', 'error']) {
        document.addEventListener(event, ({ target }) => {
          if (target.id === 'kit') window.kitEvent = event;
        }, true);
      }
    ` }, id);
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

    for (const mode of ['checked', 'changed', 'inline']) {
      requests.length = 0;
      await open(session, id, site + '/' + mode);
      if (mode !== 'inline') {
        for (let tries = 0; tries < 100 && !await evaluate(session, id, 'window.result'); tries++) await sleep(50);
        const { result, kitEvent } = await evaluate(session, id, '({ result: window.result, kitEvent: window.kitEvent })');
        const url = cdn + (mode === 'changed' ? '/changed.js' : '/mugham.js');
        const loads = requests.filter((request) => request === url).length;
        const evaluated = await ran(url);
        if (mode === 'changed') {
          const defined = await evaluate(session, id, "Boolean(customElements.get('mu-card') || document.querySelector('mu-card'))");
          step('a changed byte refuses both scripts before the kit runs',
            kitEvent === 'error' && loads === 1 && result === 'refused' && !evaluated && !defined,
            { kitEvent, loads, result, evaluated, defined });
          continue;
        }
        step('the second script uses the same checked module',
          kitEvent === 'load' && loads === 1 && evaluated && result === 'loaded', { kitEvent, loads, result, evaluated });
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
