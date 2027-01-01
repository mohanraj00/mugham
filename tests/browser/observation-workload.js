// The fixed cases of observation-workload.json on real elements (docs/contracts/observation.md, mohanraj00/mugham#399).
// Each case checks what a person sees, with and without an observer. The records are checked after the measured time.
import { define, MuElement, register } from '../../src/components/index.js';
import { mount, observeUI } from '../../src/kit.js';
import WORKLOAD from './observation-workload.json' with { type: 'json' };

const { fixture, measurement } = WORKLOAD;
export const CASES = WORKLOAD.cases.filter((item) => !item.needs);
export const WAITING = WORKLOAD.cases.filter((item) => item.needs);
const AUTHOR = { type: 'agent', id: 'agent-shelf', name: 'Shelf helper' };
const node = (component, data) => ({ component, version: '1.0.0', data });
const MARKERS = [fixture.note.split(' ')[0], ...Object.entries(fixture).filter(([, value]) => typeof value === 'string'
  && value.includes('marker-')).map(([, value]) => value)];
// The closed codes of docs/contracts/observation.md.
const CODES = {
  render: ['rendered', 'refused', 'failed'], validation: ['valid', 'invalid', 'failed'],
  action: ['pending', 'stalled', 'blocked', 'canceled', 'failed'], receipt: ['done', 'refused', 'stale', 'ignored', 'absent'],
  update: ['applied', 'deferred', 'stale', 'refused', 'failed'],
  interaction: ['base', 'proposed', 'changed', 'invalid', 'pending', 'stalled', 'refused', 'stale', 'base-changed', 'canceled', 'blocked'],
};

class BrokenSample extends MuElement {
  static component = 'broken-sample';
  render() { throw new Error(fixture.refusal_message); }
}
let ready = false;
function prepare() {
  if (ready) return;
  ready = true;
  define();
  register({ format: 2, name: 'broken-sample', version: '1.0.0', kind: 'component', description: 'A synthetic sample that cannot render.',
    ai_content: false, states: ['default'], tokens: ['color.text'],
    accessibility: { role: 'group', name: { field: 'label' }, keyboard: [], forced_colors: true, reduced_motion: true }, data: { label: { type: 'text', label: 'Label', required: true, max_length: 40 } } }, BrokenSample);
}

const fail = (text) => { throw new Error(text); };
const need = (ok, text) => { if (!ok) fail(text); };
const later = (ms) => new Promise((done) => setTimeout(done, ms));
const settle = () => new Promise((done) => queueMicrotask(() => queueMicrotask(done)));

function form(host, data) {
  const element = mount('editable-form', data ?? { title: fixture.title, submit_label: 'Save', fields: [
    node('number-field', { name: fixture.field, label: 'Count', value: fixture.initial }),
    node('long-text-field', { name: fixture.note_field, label: 'Note', value: fixture.note })] },
  { parent: host, actor: AUTHOR, action: { tool: 'shelf.count', label: 'Save', title: fixture.title,
    editable: { [fixture.field]: 'Count', [fixture.note_field]: 'Note' } } });
  const requests = [];
  element.addEventListener('mu-action', (event) => requests.push(event.detail));
  const field = () => element.shadowRoot.querySelector('mu-number-field');
  const input = () => field().shadowRoot.querySelector('input');
  return { element, requests, field, state: () => field().dataset.fieldState,
    marker: () => [...element.shadowRoot.querySelectorAll('[part="field-state"]')].find((item) => !item.hidden)?.textContent ?? '',
    value: () => input().value,
    enter(text) { input().value = String(text); input().dispatchEvent(new InputEvent('input', { bubbles: true, composed: true })); },
    submit() { element.shadowRoot.querySelector('form').requestSubmit(); },
    exits: () => [...element.shadowRoot.querySelectorAll('.step button')].map((button) => button.textContent) };
}

// A sent edit: 12 shows as Pending before a receipt.
async function sent(host, patience) {
  const at = form(host);
  if (patience) at.element.patience = patience;
  at.enter(fixture.edited);
  need(at.state() === 'changed', 'the field shows Changed');
  at.submit();
  await settle();
  need(at.requests.length === 1 && at.element.dataset.state === 'pending' && at.state() === 'pending', 'the request waits');
  return at;
}

async function stalled(host) {
  const at = await sent(host, fixture.receipt_wait_ms);
  while (at.element.dataset.wait !== 'stalled') await later(1);
  need(at.element.dataset.state === 'pending' && at.state() === 'stalled' && at.exits().length === 2, 'no receipt shows with its exits');
  return at;
}

async function updated(host) {
  const at = form(host);
  need(at.element.update({ [fixture.field]: { value: fixture.next } }, 2).length === 0, 'the form accepts the update');
  need(at.value() === String(fixture.next) && at.state() === 'base', '16 shows with no marker');
  return at;
}

function result(host, freshness) {
  const card = mount('card', { title: fixture.title }, { parent: host, actor: AUTHOR });
  const button = mount('action-button', { label: 'Send the count' }, { parent: card, slot: 'actions', actor: AUTHOR,
    action: { tool: 'shelf.send', label: 'Send the count' } });
  const requests = [];
  button.addEventListener('mu-action', (event) => requests.push(event.detail));
  card.freshness = freshness;
  return { card, button, requests, press: () => button.shadowRoot.querySelector('button').click(),
    line: () => card.shadowRoot.querySelector('[part="freshness"]')?.textContent ?? '' };
}

// Each function runs the steps of its case and gives the number of requests.
const RUN = {
  'valid-render': async (host) => {
    const at = form(host);
    need(at.value() === String(fixture.initial) && at.state() === 'base' && at.marker() === '', 'the form shows 14 with no marker');
    return 0;
  },
  'malformed-fill': async (host) => {
    const element = mount('editable-form', { title: fixture.title, submit_label: 'Save',
      fields: [node('number-field', { name: fixture.field, label: 'Count', [fixture.path_marker]: fixture.invalid })] }, { parent: host, actor: AUTHOR });
    need(element.dataset.state === 'refused' && element.shadowRoot.querySelector('[role="status"], [role="alert"]'), 'the refusal shows');
    return 0;
  },
  'render-failure': async (host) => {
    let message = '';
    try { mount('broken-sample', { label: 'Sample' }, { parent: host }); } catch (error) { message = error.message; }
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'Cannot show the sample.';
    host.append(status);
    need(message === fixture.refusal_message, 'the page gets the error of the render');
    return 0;
  },
  'valid-edit': async (host) => {
    const at = await sent(host);
    need(at.element.receipt({ id: at.requests[0].id, ok: true, reference: fixture.reference }) === true, 'the receipt matches');
    need(at.element.dataset.state === 'done' && at.state() === 'base' && at.value() === String(fixture.edited), 'the receipt confirms 12');
    return at.requests.length;
  },
  'refused-edit': async (host) => {
    const at = await sent(host);
    at.element.receipt({ id: at.requests[0].id, ok: false, message: fixture.refusal_message });
    need(at.element.dataset.state === 'error' && at.state() === 'refused' && at.marker() === 'Not done: ' + fixture.refusal_message
      && at.value() === String(fixture.edited), 'the field shows Not done and the reason');
    return at.requests.length;
  },
  'locally-invalid-edit': async (host) => {
    const at = form(host);
    at.enter(fixture.invalid);
    at.submit();
    await settle();
    need(at.state() === 'invalid' && at.marker().startsWith('Invalid: ') && at.element.dataset.state === 'default', 'the field shows Invalid');
    return at.requests.length;
  },
  'absent-receipt': async (host) => (await stalled(host)).requests.length,
  'late-receipt': async (host) => {
    const at = await stalled(host);
    at.element.receipt({ id: at.requests[0].id, ok: true });
    need(at.element.dataset.state === 'done' && at.exits().length === 0 && at.state() === 'base', 'the late receipt confirms 12');
    return at.requests.length;
  },
  'cancel-then-late-receipt': async (host) => {
    const at = await stalled(host);
    at.element.shadowRoot.querySelectorAll('.step button')[1].click();
    need(at.element.dataset.state === 'default' && at.state() === 'changed', 'the canceled draft stays Changed');
    need(at.element.receipt({ id: at.requests[0].id, ok: true }) === false && at.element.dataset.state === 'default'
      && at.state() === 'changed', 'the receipt of a canceled request changes nothing');
    return at.requests.length;
  },
  'wrong-receipt-key': async (host) => {
    const at = await sent(host);
    need(at.element.receipt({ key: fixture.request_key_marker, ok: true }) === false && at.element.dataset.state === 'pending'
      && at.state() === 'pending', 'a wrong key changes nothing');
    return at.requests.length;
  },
  'fresh-update': async (host) => (await updated(host)).requests.length,
  'stale-update': async (host) => {
    const at = await updated(host);
    need(at.element.update({ [fixture.field]: { value: fixture.initial } }, 1).length === 0 && at.value() === String(fixture.next), '16 stays visible');
    return at.requests.length;
  },
  'current-result': async (host) => {
    const at = result(host, { state: 'current', stated: '2026-12-30' });
    at.press();
    await settle();
    need(at.line().startsWith('Current') && at.button.dataset.state === 'pending', 'Current shows and the action waits');
    at.button.receipt({ id: at.requests[0].id, ok: true });
    need(at.button.dataset.state === 'done', 'Done shows after the receipt');
    return at.requests.length;
  },
  'stale-result': async (host) => {
    const at = result(host, { state: 'needs_check', stated: '2026-12-30', reason: 'The shelf changed', blocked: ['shelf.send'] });
    at.press();
    await settle();
    need(at.line().startsWith('Needs a check') && at.button.dataset.state === 'default'
      && at.button.shadowRoot.textContent.includes('Not permitted: The shelf changed'), 'the hold and its reason show');
    return at.requests.length;
  },
};

// Runs each case one time. With observe, each case has an observer on its own root. Gives one row for each case.
export async function runWorkload(stage, observe) {
  prepare();
  const rows = [];
  const start = performance.now();
  for (const { id } of CASES) {
    const host = document.createElement('div');
    const records = [];
    let outcome = 'passed';
    let requests = null;
    let timer;
    const from = performance.now();
    stage.append(host);
    const stop = observe ? observeUI(host, (batch) => { records.push(...batch); }) : null;
    try {
      requests = await Promise.race([RUN[id](host), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), measurement.case_timeout_ms);
      })]);
      host.getBoundingClientRect();
      await settle();
    } catch (error) {
      outcome = error.message === 'timeout' ? 'timeout' : 'failed: ' + error.message;
    }
    clearTimeout(timer);
    host.remove();
    stop?.();
    rows.push({ id, outcome, requests, ms: performance.now() - from, records });
  }
  return { rows, ms: performance.now() - start };
}

// The errors of one observed or not observed run against the fixed expected results.
export function workloadErrors({ rows }, observe) {
  const errors = [];
  for (const { id, outcome, requests, records } of rows) {
    const item = CASES.find((entry) => entry.id === id);
    const has = ([phase, code]) => records.some((record) => record.phase === phase && record.code === code);
    if (outcome !== 'passed') errors.push(`${id}: ${outcome}`);
    if (requests !== item.requests) errors.push(`${id}: ${requests} requests, expected ${item.requests}`);
    if (!observe) {
      if (records.length) errors.push(`${id}: a record with no observer`);
      continue;
    }
    for (const pair of item.must_emit) if (!has(pair)) errors.push(`${id}: no record ${pair.join('/')}`);
    for (const pair of item.must_not_emit) if (has(pair)) errors.push(`${id}: a record ${pair.join('/')}`);
    if (records.length >= 64) errors.push(`${id}: the buffer was full`);
    if (!records.every((record) => Object.keys(record).sort().join() === 'code,duration_ms,phase'
      && CODES[record.phase]?.includes(record.code) && Number.isInteger(record.duration_ms))) errors.push(`${id}: a record has other content`);
    const text = JSON.stringify(records);
    for (const marker of MARKERS) if (text.includes(marker)) errors.push(`${id}: a marker is in a record`);
  }
  return errors;
}

const rank = (values, share) => [...values].sort((one, other) => one - other)[Math.max(0, Math.ceil(values.length * share) - 1)];
const stats = (values) => ({ count: values.length, p50: rank(values, 0.5), p95: rank(values, 0.95) });
const change = (on, off) => Object.fromEntries(['p50', 'p95'].map((key) => [key, (on[key] / off[key] - 1) * 100]));

// The paired comparison. It keeps each attempt, also a warm-up and a failed one.
export async function measureWorkload(stage, smoke = false) {
  const { total_timeout_ms: limit } = measurement;
  const [warm, measured] = smoke ? [1, 2] : [measurement.warmup_pairs, measurement.measured_pairs];
  const attempts = [];
  const begin = performance.now();
  for (let pair = 0; pair < warm + measured; pair += 1) {
    for (const observe of pair % 2 ? [true, false] : [false, true]) {
      if (performance.now() - begin > limit) {
        attempts.push({ pair, observe, warmup: pair < warm, outcome: 'not run' });
        continue;
      }
      const run = await runWorkload(stage, observe);
      const errors = workloadErrors(run, observe);
      attempts.push({ pair, observe, warmup: pair < warm, outcome: errors.length ? 'failed' : 'passed', errors, ms: run.ms,
        cases: run.rows.map(({ id, outcome, ms, records }) => ({ id, outcome, ms, records: records.length })) });
    }
  }
  const of = (observe) => attempts.filter((item) => !item.warmup && item.observe === observe && item.outcome === 'passed');
  const times = (observe, read) => stats(of(observe).map(read));
  const compare = (read) => { const off = times(false, read); const on = times(true, read); return { off, on, change_percent: change(on, off) }; };
  const waits = ['absent-receipt', 'late-receipt', 'cancel-then-late-receipt'];
  const complete = of(true).length === measured && of(false).length === measured;
  return { complete, attempts, summary: { measured_pairs: measured, passed_pairs: { off: of(false).length, on: of(true).length },
    workload: compare((item) => item.ms),
    // These cases wait for a timer, so the time of the other cases shows the cost of the observer more clearly.
    without_waits: compare((item) => item.cases.filter(({ id }) => !waits.includes(id)).reduce((sum, { ms }) => sum + ms, 0)),
    cases: Object.fromEntries(CASES.map(({ id }, index) => [id, compare((item) => item.cases[index].ms)])) } };
}
