// The flow of the two producer example: the producer line under each answer, and the status message with no
// remote answer when the device is offline and the local producer declines (decision 0013).
import { waitFor } from './wait.js';

export const PRODUCERS_PAGE = 'examples/thread/producers.html';
const LOCAL_LINE = 'Producer: local, small-local 1.2, catalog 2026-11-30, lock 7f3a';
const REMOTE_LINE = 'Producer: remote (fallback: local declined), large-remote 4.0, catalog 2026-11-30, lock 7f3a';
const OFFLINE = 'The device data has no answer, and the device is offline. Ask again when the device is online.';

function readThread() {
  const root = document.querySelector('mu-thread')?.shadowRoot;
  const articles = [...(root?.querySelectorAll('li.message article') ?? [])];
  return {
    labels: articles.map((article) => article.getAttribute('aria-label')),
    lines: articles.map((article) => article.querySelector('[part="producer"]')?.textContent ?? null),
    last: articles.at(-1)?.textContent ?? '',
    pressed: document.querySelector('[aria-pressed]')?.getAttribute('aria-pressed'),
  };
}

export async function producersExampleChecks(session, sessionId, base, { evaluate, open, key, pageRules, axErrors }, problems) {
  const steps = [];
  const page = (code) => evaluate(session, sessionId, code);
  const read = () => page(`(${readThread})()`);
  await open(session, sessionId, `${base}/${PRODUCERS_PAGE}`, problems);
  const first = await waitFor(read, (value) => value.labels.length === 4);
  steps.push({ page: PRODUCERS_PAGE, step: 'show a producer line under each answer and no line under the question',
    ok: JSON.stringify(first.lines) === JSON.stringify([null, LOCAL_LINE, null, REMOTE_LINE]), detail: JSON.stringify(first) });
  for (const name of await axErrors(session, sessionId, [['StaticText', LOCAL_LINE], ['StaticText', REMOTE_LINE]], PRODUCERS_PAGE)) {
    steps.push({ page: PRODUCERS_PAGE, step: `a screen reader reads ${name.name}`, ok: name.ok });
  }
  // Go offline with the keyboard, then ask the question that the local producer declines.
  await page(`document.querySelector('[aria-pressed]').focus()`);
  await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  await page(`[...document.querySelectorAll('button')].find((node) => node.textContent.includes('study room')).focus()`);
  await key(session, sessionId, 'Enter', 'Enter', 13, '\r');
  const offline = await waitFor(read, (value) => value.labels.length === 6);
  steps.push({ page: PRODUCERS_PAGE, step: 'offline with a declined local answer: a status message and no remote answer',
    ok: offline.pressed === 'false' && offline.labels.at(-1) === 'Message from Library app, System' && offline.last.includes(OFFLINE)
      && offline.lines.filter((line) => line === REMOTE_LINE).length === 1 && offline.lines.at(-1) === null,
    detail: JSON.stringify(offline) });
  steps.push(...await pageRules(session, sessionId, PRODUCERS_PAGE));
  return steps;
}
