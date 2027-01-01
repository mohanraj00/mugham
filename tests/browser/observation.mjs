#!/usr/bin/env node
// The paired comparison of the UI observer (docs/contracts/observation.md, mohanraj00/mugham#399). It opens
// tests/browser/observation.html one time and runs each pair of observation-workload.json in that page, with and without
// an observer. It prints the summary and writes each attempt to the file of --raw. The time depends on the computer, so
// CI does not run this file. CI runs the cases of the workload with tools/browser_check.mjs.
// Use: CHROME=<path> node tests/browser/observation.mjs [--raw <file>] [--smoke]
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release, tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, evaluate, newPage, open, serve, startChrome } from '../../tools/browser_check.mjs';

const TARGET = 5;
const VIEWPORT = { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false };
const at = process.argv.indexOf('--raw');
// A smoke run has three pairs. It checks this file and gives no result for the target.
const smoke = process.argv.includes('--smoke');
const raw = at > 0 ? process.argv[at + 1] : null;
const profile = mkdtempSync(join(tmpdir(), 'mugham-chrome-'));
const git = (...args) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8' }).trim();
let chrome;
let server;
let code = 1;
try {
  server = await serve();
  const base = `http://127.0.0.1:${server.address().port}`;
  const started = await startChrome(profile);
  chrome = started.chrome;
  const { session } = started;
  // One call runs all pairs. The workload has its own limit of 180 s.
  session.callLimit = 240000;
  session.pageLimit = 240000;
  const { sessionId } = await newPage(session);
  const problems = [];
  session.listeners.push((message) => {
    if (message.sessionId === sessionId && message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.text);
  });
  for (const method of ['Page.enable', 'Runtime.enable']) await session.send(method, {}, sessionId);
  await session.send('Emulation.setDeviceMetricsOverride', VIEWPORT, sessionId);
  await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId);
  const start = new Date().toISOString();
  await open(session, sessionId, `${base}/tests/browser/observation.html`, problems);
  await evaluate(session, sessionId, 'new Promise((done) => { const wait = () => (window.muChecks ? done(true) : setTimeout(wait, 20)); wait(); })');
  const { complete, attempts, summary } = await evaluate(session, sessionId, `window.muMeasure(${smoke})`);
  const { product } = await session.send('Browser.getVersion');
  const rows = JSON.stringify({ attempts });
  if (raw) writeFileSync(raw, rows + '\n');
  const passed = !smoke && complete && problems.length === 0 && summary.workload.change_percent.p95 <= TARGET;
  const counts = {};
  for (const { outcome } of attempts) counts[outcome] = (counts[outcome] ?? 0) + 1;
  process.stdout.write(JSON.stringify({ passed, smoke, target_p95_overhead_percent: TARGET, complete, attempts: counts, problems,
    environment: { head: git('rev-parse', 'HEAD'), changed: git('status', '--porcelain') !== '', browser: product, node: process.version,
      os: `${platform()} ${release()}`, arch: arch(), cpu: cpus()[0]?.model, viewport: VIEWPORT, media: 'light', order: 'off/on, then on/off, by pair',
      start, end: new Date().toISOString() }, raw_sha256: createHash('sha256').update(rows + '\n').digest('hex'), ...summary }, null, 2) + '\n');
  code = passed || (smoke && complete && problems.length === 0) ? 0 : 1;
} finally {
  server?.close();
  if (chrome && chrome.exitCode === null) {
    const ended = new Promise((done) => { chrome.once('exit', done); });
    chrome.kill();
    await ended;
  }
  // Chrome can write to its profile for a short time after its end. A file that stays does not change the result.
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* A temporary folder. */ }
}
process.exit(code);
